import { createClient } from 'npm:@supabase/supabase-js@2'

const allowedOrigins = new Set([
  'https://pelino-firenze-shop.vercel.app',
  'https://pelino-firenze-inspiration.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'capacitor://localhost',
  'http://localhost',
])

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

function responseHeaders(request: Request): HeadersInit {
  const origin = request.headers.get('origin')
  return {
    'Access-Control-Allow-Origin': origin && allowedOrigins.has(origin)
      ? origin
      : 'https://pelino-firenze-shop.vercel.app',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Content-Type': 'application/json',
    Vary: 'Origin',
  }
}

export function rejectDisallowedOrigin(request: Request): Response | null {
  const origin = request.headers.get('origin')
  if (origin && !allowedOrigins.has(origin)) {
    return jsonResponse(request, { error: 'This origin is not allowed.' }, 403)
  }
  return null
}

export function jsonResponse(
  request: Request,
  payload: Record<string, unknown>,
  status = 200,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: responseHeaders(request),
  })
}

export function preflightResponse(request: Request): Response {
  return new Response('ok', { headers: responseHeaders(request) })
}

export function errorResponse(
  request: Request,
  error: unknown,
  operation: string,
): Response {
  if (error instanceof ApiError) {
    return jsonResponse(request, { error: error.message }, error.status)
  }

  console.error(operation, error)
  return jsonResponse(request, { error: 'The request could not be completed.' }, 500)
}

export function createServiceClient() {
  const url = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceRoleKey) {
    throw new ApiError(500, 'Supabase server configuration is incomplete.')
  }

  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

export async function getOptionalUser(request: Request) {
  const authorization = request.headers.get('authorization')
  if (!authorization) return null

  const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i)
  if (!tokenMatch) throw new ApiError(401, 'A valid authentication token is required.')

  const token = tokenMatch[1]
  const publicKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!publicKey) throw new ApiError(500, 'Supabase Auth is not configured.')
  if (token === publicKey || token.startsWith('sb_publishable_')) return null

  const url = Deno.env.get('SUPABASE_URL')
  if (!url) throw new ApiError(500, 'Supabase Auth is not configured.')

  const authClient = createClient(url, publicKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } },
  })
  const { data, error } = await authClient.auth.getUser(token)
  if (error || !data.user) throw new ApiError(401, 'Your session is invalid or expired.')
  return data.user
}

export function normalizePhone(value: unknown): string {
  if (typeof value !== 'string') throw new ApiError(400, 'Enter a valid mobile number.')

  const compact = value.trim().replace(/[()\s-]/g, '')
  if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact

  const digits = compact.replace(/\D/g, '')
  if (/^\d{10}$/.test(digits)) return `+91${digits}`
  if (/^0\d{10}$/.test(digits)) return `+91${digits.slice(1)}`
  if (/^91\d{10}$/.test(digits)) return `+${digits}`

  throw new ApiError(400, 'Enter a valid mobile number with its country code.')
}

export async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function requireRecord(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, message)
  }
  return value as Record<string, unknown>
}

export function requireText(
  value: unknown,
  field: string,
  minimum: number,
  maximum: number,
): string {
  if (typeof value !== 'string') throw new ApiError(400, `Enter a valid ${field}.`)
  const result = value.trim()
  if (result.length < minimum || result.length > maximum) {
    throw new ApiError(400, `Enter a valid ${field}.`)
  }
  return result
}
