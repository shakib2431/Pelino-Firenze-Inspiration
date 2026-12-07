import {
  ApiError,
  createServiceClient,
  errorResponse,
  jsonResponse,
  preflightResponse,
  rejectDisallowedOrigin,
  requireRecord,
  sha256,
} from '../_shared/http.ts'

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
      body = requireRecord(await request.json(), 'Invalid checkout request.')
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(400, 'Invalid checkout request.')
    }

    const flow = body.flow
    if (flow !== 'guest' && flow !== 'magic') {
      throw new ApiError(400, 'Choose guest checkout or Magic Checkout.')
    }

    const randomBytes = crypto.getRandomValues(new Uint8Array(32))
    const token = Array.from(randomBytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
    const tokenHash = await sha256(token)
    const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    const fingerprintHash = await sha256(forwardedFor || 'unknown-client')

    const { data: sessionId, error } = await createServiceClient()
      .rpc('start_checkout_session', {
        p_flow: flow,
        p_token_hash: tokenHash,
        p_request_fingerprint_hash: fingerprintHash,
      })

    if (error) {
      if (error.message.includes('CHECKOUT_RATE_LIMITED')) {
        throw new ApiError(429, 'Too many checkout attempts. Please wait and try again.')
      }
      console.error('Could not create checkout session.', error)
      throw new ApiError(500, 'Checkout could not be started. Please try again.')
    }

    if (typeof sessionId !== 'string') {
      throw new ApiError(500, 'Checkout could not be started. Please try again.')
    }

    return jsonResponse(request, {
      sessionId,
      token,
      expiresInSeconds: 1800,
    })
  } catch (error) {
    return errorResponse(request, error, 'Checkout session request failed.')
  }
})
