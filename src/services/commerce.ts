import { supabase } from './supabase'

export type CheckoutMode = 'guest' | 'magic'
export type PaymentMethod = 'razorpay' | 'cod'

export type OrderSubmission = {
  flow: CheckoutMode
  paymentMethod: PaymentMethod
  whatsappOptIn: boolean
  sessionId: string
  sessionToken: string
  email: string
  phone: string
  fullName: string
  countryCode: string
  currency: string
  address: string
  addressLine2: string
  city: string
  state: string
  pinCode: string
  shippingQuoteId: string
  savedAddressId: string | null
  items: { productId: string; quantity: number; color: string; size: string }[]
}

export type OrderResult = {
  orderNumber: string
  subtotalPaise: number | string
  totalAmountMinor: number | string
  currency: string
  paymentMethod: PaymentMethod
  paymentStatus: 'not_collected' | 'pending' | 'failed' | 'paid'
  razorpay?: {
    keyId: string
    orderId: string
    amount: number
    currency: string
  }
}

export type RazorpayCheckoutResponse = {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

type RazorpayCheckoutOptions = {
  key: string
  amount: number
  currency: string
  name: string
  description: string
  order_id: string
  prefill: { name: string; email: string; contact: string }
  handler: (response: RazorpayCheckoutResponse) => void
  modal: { ondismiss: () => void }
}

type RazorpayInstance = {
  open: () => void
  on: (event: 'payment.failed', callback: (response: { error?: { description?: string } }) => void) => void
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayInstance
  }
}

export type CheckoutSession = {
  sessionId: string
  token: string
  expiresInSeconds: number
}

export type SavedAddress = {
  id: string
  recipientName: string
  line1: string
  line2: string | null
  city: string
  state: string | null
  postalCode: string
  countryCode: string
  isDefault: boolean
}

export type SavedCustomer = {
  fullName: string
  email: string | null
  phone: string
}

export type MagicCheckoutDetails = {
  customer: SavedCustomer | null
  addresses: SavedAddress[]
}

export class CheckoutUnavailableError extends Error {
  constructor() {
    super('Checkout is unavailable until Supabase is configured for this deployment.')
    this.name = 'CheckoutUnavailableError'
  }
}

function requireSupabase() {
  if (!supabase) throw new CheckoutUnavailableError()
  return supabase
}

async function invokeFunction<T>(name: string, body?: Record<string, unknown>): Promise<T> {
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke<T>(name, { body })

  if (error) {
    if (error.context instanceof Response) {
      const responseBody = await error.context.clone().text()
      let parsed: unknown
      try {
        parsed = JSON.parse(responseBody)
      } catch {
        throw new Error(`The ${name} request failed (${error.context.status}).`)
      }
      if (parsed && typeof parsed === 'object' && 'error' in parsed
        && typeof parsed.error === 'string') throw new Error(parsed.error)
      throw new Error(`The ${name} request failed (${error.context.status}).`)
    }
    throw new Error(error.message || `The ${name} request failed.`)
  }

  if (data === null) throw new Error(`The ${name} service returned no response.`)
  return data
}

export function normalizePhoneNumber(value: string, defaultCallingCode = '91'): string {
  const compact = value.trim().replace(/[()\s-]/g, '')
  if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact

  const digits = compact.replace(/\D/g, '')
  if (digits.startsWith(defaultCallingCode) && digits.length >= defaultCallingCode.length + 7 && digits.length <= 15) {
    return `+${digits}`
  }
  const nationalNumber = digits.startsWith('0') ? digits.slice(1) : digits
  if (/^\d{7,11}$/.test(nationalNumber) && /^\d{1,3}$/.test(defaultCallingCode)) {
    return `+${defaultCallingCode}${nationalNumber}`
  }

  throw new Error('Enter a valid mobile number with its country code.')
}

export async function startCheckoutSession(flow: CheckoutMode): Promise<CheckoutSession> {
  const result = await invokeFunction<CheckoutSession>('checkout-session', { flow })
  if (!result.sessionId || !result.token || !Number.isInteger(result.expiresInSeconds)) {
    throw new Error('Checkout could not be started. Please try again.')
  }
  return result
}

export async function requestMagicCode(phone: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.auth.signInWithOtp({
    phone: normalizePhoneNumber(phone),
    options: { shouldCreateUser: true },
  })
  if (error) throw new Error(`A verification code could not be sent: ${error.message}`)
}

export async function verifyMagicCode(phone: string, code: string): Promise<MagicCheckoutDetails> {
  const client = requireSupabase()
  const normalizedPhone = normalizePhoneNumber(phone)
  const { data, error } = await client.auth.verifyOtp({
    phone: normalizedPhone,
    token: code.trim(),
    type: 'sms',
  })
  if (error) throw new Error(`Mobile verification failed: ${error.message}`)
  if (!data.user || !data.session) throw new Error('Mobile verification did not create a secure session.')

  return invokeFunction<MagicCheckoutDetails>(
    'customer-lookup',
    {},
  )
}

export async function submitOrder(order: OrderSubmission): Promise<OrderResult> {
  const result = await invokeFunction<OrderResult>('create-order', {
    flow: order.flow,
    paymentMethod: order.paymentMethod,
    whatsappOptIn: order.whatsappOptIn,
    sessionId: order.sessionId,
    sessionToken: order.sessionToken,
    customer: {
      email: order.email,
      phone: order.phone,
      fullName: order.fullName,
      currency: order.currency,
    },
    address: {
      line1: order.address,
      line2: order.addressLine2,
      city: order.city,
      state: order.state,
      postalCode: order.pinCode,
      countryCode: order.countryCode,
      shippingQuoteId: order.shippingQuoteId,
    },
    savedAddressId: order.savedAddressId,
    items: order.items,
  })
  if (!result.orderNumber || !result.subtotalPaise) {
    throw new Error('The order service returned an invalid confirmation.')
  }
  if (!result.totalAmountMinor || !result.currency) {
    throw new Error('The order service returned an invalid total.')
  }
  if (result.paymentMethod === 'razorpay' && result.paymentStatus !== 'paid' && !result.razorpay) {
    throw new Error('The payment service returned an incomplete Razorpay order.')
  }
  return result
}

export async function requestShippingQuote(input: {
  sessionId: string
  sessionToken: string
  countryCode: string
  currency: string
  address: {
    line1: string
    line2: string
    city: string
    state: string
    postalCode: string
  }
  savedAddressId: string | null
  items: OrderSubmission['items']
}): Promise<{ id: string; currency: string; shippingAmountMinor: number; taxAmountMinor: number }> {
  const result = await invokeFunction<{
    id: string
    currency: string
    shippingAmountMinor: number
    taxAmountMinor: number
  }>('shipping-rates', input)
  if (!result.id || result.currency !== input.currency
    || !Number.isSafeInteger(result.shippingAmountMinor) || result.shippingAmountMinor < 0
    || !Number.isSafeInteger(result.taxAmountMinor) || result.taxAmountMinor < 0) {
    throw new Error('The shipping service returned an invalid quote.')
  }
  return result
}

let razorpayScriptPromise: Promise<void> | null = null

function loadRazorpayCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve()
  if (razorpayScriptPromise) return razorpayScriptPromise

  const scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => window.Razorpay
      ? resolve()
      : reject(new Error('Razorpay Checkout did not initialize.'))
    script.onerror = () => reject(new Error('Razorpay Checkout could not be loaded. Please try again.'))
    document.head.appendChild(script)
  }).catch((error: unknown) => {
    razorpayScriptPromise = null
    throw error
  })

  razorpayScriptPromise = scriptPromise
  return scriptPromise
}

export async function collectRazorpayPayment(
  order: NonNullable<OrderResult['razorpay']>,
  customer: Pick<OrderSubmission, 'email' | 'phone' | 'fullName'>,
): Promise<
  | { type: 'success'; response: RazorpayCheckoutResponse }
  | { type: 'failed'; message: string }
  | { type: 'dismissed' }
> {
  await loadRazorpayCheckout()
  const Razorpay = window.Razorpay
  if (!Razorpay) throw new Error('Razorpay Checkout is unavailable.')

  return new Promise((resolve) => {
    let settled = false
    const finish = (
      result:
        | { type: 'success'; response: RazorpayCheckoutResponse }
        | { type: 'failed'; message: string }
        | { type: 'dismissed' },
    ) => {
      if (settled) return
      settled = true
      resolve(result)
    }

    const checkout = new Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      name: 'PELEINO FIRENZE',
      description: 'Store order payment',
      order_id: order.orderId,
      prefill: {
        name: customer.fullName,
        email: customer.email,
        contact: customer.phone,
      },
      handler: (response) => finish({ type: 'success', response }),
      modal: { ondismiss: () => finish({ type: 'dismissed' }) },
    })
    checkout.on('payment.failed', (response) => finish({
      type: 'failed',
      message: response.error?.description || 'Payment was not completed.',
    }))
    checkout.open()
  })
}

export async function verifyRazorpayPayment(input: {
  orderNumber: string
  sessionId: string
  sessionToken: string
  response: RazorpayCheckoutResponse
}): Promise<'pending' | 'failed' | 'paid'> {
  const result = await invokeFunction<{ orderNumber: string; paymentStatus: string }>('verify-payment', {
    orderNumber: input.orderNumber,
    sessionId: input.sessionId,
    sessionToken: input.sessionToken,
    razorpayOrderId: input.response.razorpay_order_id,
    razorpayPaymentId: input.response.razorpay_payment_id,
    signature: input.response.razorpay_signature,
  })
  if (result.orderNumber !== input.orderNumber) throw new Error('The payment verification returned a different order.')
  if (result.paymentStatus !== 'pending' && result.paymentStatus !== 'failed' && result.paymentStatus !== 'paid') {
    throw new Error('The payment verification returned an unknown status.')
  }
  return result.paymentStatus
}
