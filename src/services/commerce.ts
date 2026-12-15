import { supabase } from './supabase'

export type CheckoutMode = 'guest' | 'magic'

export type OrderSubmission = {
  flow: CheckoutMode
  sessionId: string
  sessionToken: string
  email: string
  phone: string
  fullName: string
  address: string
  addressLine2: string
  city: string
  state: string
  pinCode: string
  savedAddressId: string | null
  items: { productId: string; quantity: number; color: string; size: string }[]
}

export type OrderResult = {
  orderNumber: string
  subtotalPaise: number | string
  paymentStatus: 'not_collected'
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
  state: string
  postalCode: string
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
    sessionId: order.sessionId,
    sessionToken: order.sessionToken,
    customer: {
      email: order.email,
      phone: order.phone,
      fullName: order.fullName,
    },
    address: {
      line1: order.address,
      line2: order.addressLine2,
      city: order.city,
      state: order.state,
      postalCode: order.pinCode,
    },
    savedAddressId: order.savedAddressId,
    items: order.items,
  })
  if (!result.orderNumber || !result.subtotalPaise) {
    throw new Error('The order service returned an invalid confirmation.')
  }
  return result
}
