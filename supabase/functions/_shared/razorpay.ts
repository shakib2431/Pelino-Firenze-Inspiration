import { ApiError } from './http.ts'

const apiBaseUrl = 'https://api.razorpay.com/v1'

export type RazorpayCredentials = {
  keyId: string
  keySecret: string
}

export type RazorpayOrder = {
  id: string
  amount: number
  currency: string
  status: string
}

export type RazorpayPayment = {
  id: string
  order_id: string
  amount: number
  currency: string
  status: string
  captured: boolean
}

export function getRazorpayCredentials(): RazorpayCredentials {
  const keyId = Deno.env.get('RAZORPAY_KEY_ID')?.trim()
  const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET')
  const mode = Deno.env.get('RAZORPAY_MODE')?.trim() || 'test'
  const expectedPrefix = mode === 'test' ? 'rzp_test_' : mode === 'live' ? 'rzp_live_' : ''
  if (!keyId || !keySecret || !expectedPrefix || !keyId.startsWith(expectedPrefix)) {
    throw new ApiError(503, 'Razorpay is not configured for this deployment.')
  }
  return { keyId, keySecret }
}

export function getRazorpayWebhookSecret(): string {
  const secret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET')
  const mode = Deno.env.get('RAZORPAY_MODE')?.trim() || 'test'
  if (!secret || (mode !== 'test' && mode !== 'live')) {
    throw new ApiError(503, 'Razorpay webhook verification is not configured.')
  }
  return secret
}

export async function razorpayRequest<T>(
  path: string,
  credentials: RazorpayCredentials,
  init: RequestInit = {},
): Promise<T> {
  let response: Response
  try {
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Basic ${btoa(`${credentials.keyId}:${credentials.keySecret}`)}`)
    headers.set('Content-Type', 'application/json')
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers,
      signal: AbortSignal.timeout(15000),
    })
  } catch (error) {
    console.error('Razorpay request could not be completed.', error)
    throw new ApiError(502, 'The payment provider could not be reached. Please retry.')
  }

  const body = await response.json().catch(() => null) as T | { error?: { description?: string } } | null
  if (!response.ok || body === null) {
    console.error('Razorpay returned an unsuccessful response.', {
      status: response.status,
      description: body && 'error' in body ? body.error?.description : undefined,
    })
    throw new ApiError(502, 'The payment provider could not complete the request. Please retry.')
  }
  return body as T
}

export async function hmacSha256Hex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value))
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function timingSafeHexEqual(left: string, right: string): boolean {
  if (!/^[a-f0-9]+$/i.test(left) || !/^[a-f0-9]+$/i.test(right) || left.length !== right.length) {
    return false
  }
  let difference = 0
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }
  return difference === 0
}
