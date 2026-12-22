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
import {
  getRazorpayCredentials,
  razorpayRequest,
  type RazorpayOrder,
} from '../_shared/razorpay.ts'
import { processNotificationOutbox } from '../_shared/notifications.ts'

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
  COUNTRY_CHECKOUT_NOT_ENABLED: { status: 503, message: 'Checkout is not enabled for this country and currency yet.' },
  SHIPPING_QUOTE_REQUIRED: { status: 409, message: 'Request a current shipping quote before placing your order.' },
  SHIPPING_QUOTE_EXPIRED: { status: 409, message: 'Your shipping quote expired. Request a new quote before placing your order.' },
  INVALID_DELIVERY_ADDRESS: { status: 400, message: 'Enter a valid delivery address for the selected country.' },
}

function mapDatabaseError(message: string): ApiError | null {
  for (const [code, result] of Object.entries(knownOrderErrors)) {
    if (message.includes(code)) return new ApiError(result.status, result.message)
  }
  return null
}

type StoredOrder = {
  id: string
  order_number: string
  subtotal_paise: number | string
  total_amount_minor: number | string | null
  currency: string
  payment_method: string
  payment_status: string
  razorpay_order_id: string | null
  whatsapp_opt_in: boolean
}

async function findCompletedOrder(
  serviceClient: ReturnType<typeof createServiceClient>,
  sessionId: string,
  tokenHash: string,
  flow: 'guest' | 'magic',
): Promise<StoredOrder | null> {
  const { data: session, error: sessionError } = await serviceClient
    .from('checkout_sessions')
    .select('flow,status,expires_at,order_id')
    .eq('id', sessionId)
    .eq('token_hash', tokenHash)
    .maybeSingle()

  if (sessionError) {
    console.error('Checkout session lookup failed.', sessionError)
    throw new ApiError(500, 'Your checkout session could not be verified. Please retry.')
  }
  if (!session || session.flow !== flow) {
    throw new ApiError(409, 'Your checkout session is invalid. Please start checkout again.')
  }
  if (session.status === 'active' && Date.parse(session.expires_at) > Date.now()) return null
  if (session.status !== 'completed' || !session.order_id) {
    throw new ApiError(409, 'Your checkout session expired. Please start checkout again.')
  }

  const { data: order, error: orderError } = await serviceClient
    .from('orders')
    .select('id,order_number,subtotal_paise,total_amount_minor,currency,payment_method,payment_status,razorpay_order_id,whatsapp_opt_in')
    .eq('id', session.order_id)
    .maybeSingle()

  if (orderError) {
    console.error('Completed checkout order lookup failed.', orderError)
    throw new ApiError(500, 'Your order could not be retrieved. Please retry.')
  }
  if (!order) throw new ApiError(409, 'The order for this checkout session could not be found.')
  return order as StoredOrder
}

async function createRazorpayOrder(
  serviceClient: ReturnType<typeof createServiceClient>,
  order: StoredOrder,
  credentials: ReturnType<typeof getRazorpayCredentials>,
): Promise<string> {
  if (order.razorpay_order_id) return order.razorpay_order_id
  if (order.payment_status === 'paid') {
    throw new ApiError(409, 'This order has already been paid.')
  }

  const lockId = crypto.randomUUID()
  const { data: claimed, error: claimError } = await serviceClient.rpc('claim_razorpay_order_creation', {
    p_order_id: order.id,
    p_lock_id: lockId,
  })
  if (claimError) {
    console.error('Could not claim Razorpay order creation.', claimError)
    throw new ApiError(500, 'Payment could not be initialized. Please retry.')
  }
  if (claimed !== true) {
    throw new ApiError(409, 'Payment is already being initialized. Please retry in a moment.')
  }

  try {
    if (order.total_amount_minor === null) {
      throw new ApiError(409, 'A verified shipping-inclusive total is required before payment can be initialized.')
    }
    const amount = Number(order.total_amount_minor)
    if (!Number.isSafeInteger(amount) || amount < 1) {
      throw new ApiError(409, 'The order total is invalid for payment.')
    }

    const remoteOrder = await razorpayRequest<RazorpayOrder>('/orders', credentials, {
      method: 'POST',
      body: JSON.stringify({
        amount,
        currency: order.currency,
        receipt: order.order_number,
        notes: { store_order_id: order.id },
      }),
    })
    if (
      typeof remoteOrder.id !== 'string'
      || remoteOrder.amount !== amount
      || remoteOrder.currency !== order.currency
      || remoteOrder.status !== 'created'
    ) {
      throw new ApiError(502, 'The payment provider returned an invalid order.')
    }

    const { error: attachError } = await serviceClient.rpc('attach_razorpay_order', {
      p_order_id: order.id,
      p_lock_id: lockId,
      p_razorpay_order_id: remoteOrder.id,
    })
    if (attachError) {
      console.error('Could not persist Razorpay order.', attachError)
      throw new ApiError(500, 'The payment order could not be saved. Please retry.')
    }
    return remoteOrder.id
  } catch (error) {
    const { error: releaseError } = await serviceClient.rpc('release_razorpay_order_creation', {
      p_order_id: order.id,
      p_lock_id: lockId,
    })
    if (releaseError) console.error('Could not release Razorpay order lock.', releaseError)
    throw error
  }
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
    const paymentMethod = body.paymentMethod
    if (paymentMethod !== 'razorpay' && paymentMethod !== 'cod') {
      throw new ApiError(400, 'Choose Razorpay or cash on delivery.')
    }
    const razorpayCredentials = paymentMethod === 'razorpay' ? getRazorpayCredentials() : null
    const whatsappOptIn = body.whatsappOptIn === undefined ? false : body.whatsappOptIn
    if (typeof whatsappOptIn !== 'boolean') {
      throw new ApiError(400, 'WhatsApp update consent must be selected explicitly.')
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
    const currency = requireText(customer.currency, 'currency', 3, 3).toUpperCase()
    if (!/^[A-Z]{3}$/.test(currency)) throw new ApiError(400, 'Choose a valid checkout currency.')

    const savedAddressId = body.savedAddressId === null || body.savedAddressId === undefined
      ? null
      : requireText(body.savedAddressId, 'saved address', 36, 36)
    if (savedAddressId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(savedAddressId)) {
      throw new ApiError(400, 'Select a valid saved address.')
    }

    const address: Record<string, unknown> = savedAddressId
      ? {}
      : requireRecord(body.address, 'Enter your delivery address.')
    const quoteAddress = requireRecord(body.address, 'Shipping quote details are required.')
    const shippingQuoteId = requireText(quoteAddress.shippingQuoteId, 'shipping quote', 36, 36)
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(shippingQuoteId)) {
      throw new ApiError(400, 'Request a valid shipping quote before placing your order.')
    }
    if (!savedAddressId) {
      requireText(address.line1, 'street address', 4, 200)
      if (address.line2 !== undefined && address.line2 !== null && address.line2 !== '') {
        requireText(address.line2, 'address line', 1, 200)
      }
      requireText(address.city, 'city', 2, 80)
      const countryCode = requireText(address.countryCode, 'country', 2, 2).toUpperCase()
      if (!/^[A-Z]{2}$/.test(countryCode)) throw new ApiError(400, 'Choose a valid destination country.')
      if (countryCode !== 'AE') requireText(address.state, 'state or region', 1, 80)
      if (typeof address.postalCode !== 'string' || address.postalCode.trim().length > 32
        || (countryCode !== 'AE' && address.postalCode.trim().length === 0)
        || (countryCode === 'IN' && !/^\d{6}$/.test(address.postalCode.trim()))) {
        throw new ApiError(400, 'Enter a valid postal code for the selected country.')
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

    const serviceClient = createServiceClient()
    const tokenHash = await sha256(sessionToken)
    let order = await findCompletedOrder(serviceClient, sessionId, tokenHash, flow)

    if (order) {
      if (order.total_amount_minor === null) {
        throw new ApiError(409, 'A verified shipping-inclusive total is required before this order can be resumed.')
      }
      if (order.payment_method !== paymentMethod && order.payment_method !== 'legacy') {
        throw new ApiError(409, 'The payment method for this order cannot be changed.')
      }
      if (order.payment_method === 'legacy') {
        const { data: updatedOrder, error: upgradeError } = await serviceClient.from('orders')
          .update({
            payment_method: paymentMethod,
            payment_status: paymentMethod === 'razorpay' ? 'pending' : 'not_collected',
            whatsapp_opt_in: whatsappOptIn,
          })
          .eq('id', order.id)
          .select('id,order_number,subtotal_paise,total_amount_minor,currency,payment_method,payment_status,razorpay_order_id,whatsapp_opt_in')
          .single()
        if (upgradeError) {
          console.error('Existing checkout order could not be resumed.', upgradeError)
          throw new ApiError(500, 'Your existing order could not be resumed. Please retry.')
        }
        order = updatedOrder as StoredOrder
      }
    } else {
      const { data, error } = await serviceClient.rpc('place_checkout_order', {
        p_session_id: sessionId,
        p_token_hash: tokenHash,
        p_flow: flow,
        p_customer: { fullName, email, phoneE164, currency },
        p_address: {
          line1: typeof address.line1 === 'string' ? address.line1.trim() : '',
          line2: typeof address.line2 === 'string' ? address.line2.trim() : '',
          city: typeof address.city === 'string' ? address.city.trim() : '',
          state: typeof address.state === 'string' ? address.state.trim() : '',
          postalCode: typeof address.postalCode === 'string' ? address.postalCode.trim() : '',
          countryCode: typeof address.countryCode === 'string' ? address.countryCode.trim().toUpperCase() : '',
          shippingQuoteId,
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

      const { data: createdOrder, error: createdOrderError } = await serviceClient
        .from('orders')
        .update({
          payment_method: paymentMethod,
          payment_status: paymentMethod === 'razorpay' ? 'pending' : 'not_collected',
          whatsapp_opt_in: whatsappOptIn,
        })
        .eq('order_number', result.order_number)
        .select('id,order_number,subtotal_paise,total_amount_minor,currency,payment_method,payment_status,razorpay_order_id,whatsapp_opt_in')
        .single()

      if (createdOrderError) {
        console.error('Order payment method could not be saved.', createdOrderError)
        throw new ApiError(500, 'Your order was created but payment setup could not be saved. Please retry.')
      }
      order = createdOrder as StoredOrder
    }

    if (paymentMethod === 'cod') {
      try {
        const notificationResult = await processNotificationOutbox(10)
        if (notificationResult.failed) {
          console.error('Some order notifications need retry.', notificationResult)
        }
      } catch (error) {
        console.error('Order notifications could not be processed immediately.', error)
      }
      return jsonResponse(request, {
        orderNumber: order.order_number,
        subtotalPaise: order.subtotal_paise,
        totalAmountMinor: order.total_amount_minor,
        currency: order.currency,
        paymentMethod,
        paymentStatus: order.payment_status,
      })
    }

    if (!razorpayCredentials) throw new ApiError(503, 'Razorpay is not configured for this deployment.')
    if (['refunded', 'partially_refunded'].includes(order.payment_status)) {
      throw new ApiError(409, 'This order cannot be paid because its payment was refunded.')
    }
    if (order.payment_status === 'paid') {
      return jsonResponse(request, {
        orderNumber: order.order_number,
        subtotalPaise: order.subtotal_paise,
        totalAmountMinor: order.total_amount_minor,
        currency: order.currency,
        paymentMethod,
        paymentStatus: 'paid',
      })
    }
    const razorpayOrderId = await createRazorpayOrder(serviceClient, order, razorpayCredentials)
    if (order.payment_status === 'failed') {
      const { error: resetError } = await serviceClient.from('orders')
        .update({ payment_status: 'pending' })
        .eq('id', order.id)
        .eq('payment_status', 'failed')
      if (resetError) {
        console.error('Could not reset failed payment to pending.', resetError)
        throw new ApiError(500, 'Payment was initialized but its status could not be updated.')
      }
    }

    try {
      const notificationResult = await processNotificationOutbox(10)
      if (notificationResult.failed) {
        console.error('Some order notifications need retry.', notificationResult)
      }
    } catch (error) {
      console.error('Order notifications could not be processed immediately.', error)
    }

    return jsonResponse(request, {
      orderNumber: order.order_number,
      subtotalPaise: order.subtotal_paise,
      totalAmountMinor: order.total_amount_minor,
      currency: order.currency,
      paymentMethod,
      paymentStatus: order.payment_status === 'failed' ? 'pending' : order.payment_status,
      razorpay: {
        keyId: razorpayCredentials.keyId,
        orderId: razorpayOrderId,
        amount: Number(order.total_amount_minor),
        currency: order.currency,
      },
    })
  } catch (error) {
    return errorResponse(request, error, 'Create order request failed.')
  }
})
