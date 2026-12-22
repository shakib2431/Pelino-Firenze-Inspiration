import {
  ApiError,
  errorResponse,
  getOptionalUser,
  jsonResponse,
  preflightResponse,
  rejectDisallowedOrigin,
} from '../_shared/http.ts'

Deno.serve(async (request) => {
  const originError = rejectDisallowedOrigin(request)
  if (originError) return originError
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed.' }, 405)

  try {
    const user = await getOptionalUser(request)
    if (!user || user.email?.toLowerCase() !== 'khanshakib0000@gmail.com' || !user.email_confirmed_at) {
      throw new ApiError(403, 'Only the verified store administrator can view integration health.')
    }

    const env = (name: string) => Boolean(Deno.env.get(name)?.trim())
    return jsonResponse(request, {
      checkedAt: new Date().toISOString(),
      supabase: {
        url: env('SUPABASE_URL'),
        anonKey: env('SUPABASE_ANON_KEY'),
        serviceRoleKey: env('SUPABASE_SERVICE_ROLE_KEY'),
      },
      razorpay: {
        mode: Deno.env.get('RAZORPAY_MODE')?.trim() === 'live'
          ? 'live'
          : Deno.env.get('RAZORPAY_MODE')?.trim() === 'test'
            ? 'test'
            : 'missing',
        keyId: env('RAZORPAY_KEY_ID'),
        keySecret: env('RAZORPAY_KEY_SECRET'),
        webhookSecret: env('RAZORPAY_WEBHOOK_SECRET'),
      },
      resend: {
        apiKey: env('RESEND_API_KEY'),
        fromEmail: env('RESEND_FROM_EMAIL'),
      },
      twilio: {
        accountSid: env('TWILIO_ACCOUNT_SID'),
        authToken: env('TWILIO_AUTH_TOKEN'),
        whatsappFrom: env('TWILIO_WHATSAPP_FROM'),
        templateSid: env('TWILIO_WHATSAPP_TEMPLATE_SID'),
      },
      notifications: {
        workerSecret: env('NOTIFICATION_WORKER_SECRET'),
      },
    })
  } catch (error) {
    return errorResponse(request, error, 'Integration health check failed.')
  }
})
