import {
  ApiError,
  createServiceClient,
  errorResponse,
  getOptionalUser,
  jsonResponse,
  normalizePhone,
  preflightResponse,
  rejectDisallowedOrigin,
  requireRecord,
  requireText,
  sha256,
} from '../_shared/http.ts'

const knownOrderErrors: Record<string, { status: number; message: string }> = {
  CHECKOUT_SESSION_EXPIRED: { status: 409, message: 'Your checkout session expired. Please start checkout again.' },
  CHECKOUT_SESSION_INVALID: { status: 409, message: 'Your checkout session is invalid. Please start checkout again.' },
  PRODUCT_PRICE_NOT_CONFIGURED: { status: 409, message: 'A verified price has not been configured for one of the selected products.' },
  INSUFFICIENT_STOCK: { status: 409, message: 'There is not enough stock for one of the selected products.' },
  ITEM_UNAVAILABLE: { status: 409, message: 'One of the selected products or variants is no longer available.' },
  CUSTOMER_PHONE_CONFLICT: { status: 409, message: 'This mobile number is already linked to another account.' },
  CUSTOMER_PHONE_MISMATCH: { status: 409, message: 'Your verified mobile number does not match the saved account.' },
  SAVED_ADDRESS_NOT_FOUND: { status: 404, message: 'The selected saved address could not be found.' },
  SAVED_ADDRESS_REQUIRES_VERIFICATION: { status: 401, message: 'Verify your mobile number before using a saved address.' },
  PHONE_VERIFICATION_REQUIRED: { status: 401, message: 'Verify your mobile number before using Magic Checkout.' },
  CHECKOUT_RATE_LIMITED: { status: 429, message: 'Too many checkout attempts. Please wait and try again.' },
}

function mapDatabaseError(message: string): ApiError | null {
  for (const [code, result] of Object.entries(knownOrderErrors)) {
    if (message.includes(code)) return new ApiError(result.status, result.message)
  }
  return null
}

Deno.serve(async (request) => {
  const originError = rejectDisallowedOrigin(request)
  if (originError) return originError
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') {
    return jsonResponse(request, { error: 'Method not allowed.' }, 405)
  }

  try {
    let body: Record<string, unknown>
    try {
      body = requireRecord(await request.json(), 'Invalid order request.')
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(400, 'Invalid order request.')
    }

    const flow = body.flow
    if (flow !== 'guest' && flow !== 'magic') {
      throw new ApiError(400, 'Choose guest checkout or Magic Checkout.')
    }

    const sessionId = requireText(body.sessionId, 'checkout session', 36, 36)
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
      throw new ApiError(400, 'Your checkout session is invalid. Please start checkout again.')
    }

    const sessionToken = requireText(body.sessionToken, 'checkout session', 64, 64)
    if (!/^[a-f0-9]{64}$/.test(sessionToken)) {
      throw new ApiError(400, 'Your checkout session is invalid. Please start checkout again.')
    }

    const customer = requireRecord(body.customer, 'Enter your contact details.')
    const fullName = requireText(customer.fullName, 'full name', 2, 120)
    const email = requireText(customer.email, 'email address', 3, 254).toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ApiError(400, 'Enter a valid email address.')
    }
    const phoneE164 = normalizePhone(customer.phone)

    const savedAddressId = body.savedAddressId === null || body.savedAddressId === undefined
      ? null
      : requireText(body.savedAddressId, 'saved address', 36, 36)
    if (savedAddressId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(savedAddressId)) {
      throw new ApiError(400, 'Select a valid saved address.')
    }

    const address = savedAddressId
      ? { line1: '', line2: '', city: '', state: '', postalCode: '' }
      : requireRecord(body.address, 'Enter your delivery address.')
    if (!savedAddressId) {
      requireText(address.line1, 'street address', 4, 200)
      if (address.line2 !== undefined && address.line2 !== null && address.line2 !== '') {
        requireText(address.line2, 'address line', 1, 200)
      }
      requireText(address.city, 'city', 2, 80)
      requireText(address.state, 'state', 2, 80)
      if (typeof address.postalCode !== 'string' || !/^\d{6}$/.test(address.postalCode.trim())) {
        throw new ApiError(400, 'Enter a valid 6-digit PIN code.')
      }
    }

    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 20) {
      throw new ApiError(400, 'Your bag must contain between 1 and 20 different items.')
    }

    const seenItems = new Set<string>()
    let totalQuantity = 0
    const items = body.items.map((item) => {
      const line = requireRecord(item, 'One of the shopping bag items is invalid.')
      const productSlug = requireText(line.productId, 'product', 1, 100)
      const color = requireText(line.color, 'colour', 1, 60)
      const size = requireText(line.size, 'size', 1, 60)
      const quantity = line.quantity

      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(productSlug)) {
        throw new ApiError(400, 'One of the selected products is invalid.')
      }
      if (!Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > 20) {
        throw new ApiError(400, 'Choose a valid quantity for each item.')
      }

      totalQuantity += quantity as number
      const itemKey = `${productSlug}\u0000${color}\u0000${size}`
      if (seenItems.has(itemKey)) throw new ApiError(400, 'Remove duplicate items from your bag before ordering.')
      seenItems.add(itemKey)

      return { productSlug, color, size, quantity }
    })

    if (totalQuantity > 50) {
      throw new ApiError(400, 'Your bag exceeds the maximum quantity allowed for one order.')
    }

    let authUserId: string | null = null
    if (flow === 'magic') {
      const user = await getOptionalUser(request)
      if (!user || !user.phone || !user.phone_confirmed_at) {
        throw new ApiError(401, 'Verify your mobile number before placing this order.')
      }
      if (normalizePhone(user.phone) !== phoneE164) {
        throw new ApiError(403, 'The verified mobile number must match your checkout number.')
      }
      authUserId = user.id
    }

    const { data, error } = await createServiceClient().rpc('place_checkout_order', {
      p_session_id: sessionId,
      p_token_hash: await sha256(sessionToken),
      p_flow: flow,
      p_customer: { fullName, email, phoneE164 },
      p_address: {
        line1: typeof address.line1 === 'string' ? address.line1.trim() : '',
        line2: typeof address.line2 === 'string' ? address.line2.trim() : '',
        city: typeof address.city === 'string' ? address.city.trim() : '',
        state: typeof address.state === 'string' ? address.state.trim() : '',
        postalCode: typeof address.postalCode === 'string' ? address.postalCode.trim() : '',
      },
      p_items: items,
      p_auth_user_id: authUserId,
      p_saved_address_id: savedAddressId,
    })

    if (error) {
      const mappedError = mapDatabaseError(error.message)
      if (mappedError) throw mappedError
      console.error('Order transaction failed.', { code: error.code, message: error.message })
      throw new ApiError(500, 'Your order could not be placed. Please try again.')
    }

    const result = Array.isArray(data) ? data[0] : data
    if (!result || typeof result.order_number !== 'string') {
      throw new ApiError(500, 'Your order could not be confirmed. Please contact customer care.')
    }

    return jsonResponse(request, {
      orderNumber: result.order_number,
      subtotalPaise: result.subtotal_paise,
      paymentStatus: 'not_collected',
    })
  } catch (error) {
    return errorResponse(request, error, 'Create order request failed.')
  }
})
