import {
  ApiError,
  errorResponse,
  getOptionalUser,
  jsonResponse,
  preflightResponse,
  rejectDisallowedOrigin,
  requireRecord,
  sha256,
} from '../_shared/http.ts'
import { timingSafeHexEqual } from '../_shared/razorpay.ts'
import { processNotificationOutbox } from '../_shared/notifications.ts'

Deno.serve(async (request) => {
  const originError = rejectDisallowedOrigin(request)
  if (originError) return originError
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed.' }, 405)

  try {
    const user = await getOptionalUser(request)
    const workerSecret = Deno.env.get('NOTIFICATION_WORKER_SECRET')
    const suppliedWorkerSecret = request.headers.get('x-notification-worker-secret')
    const isAdmin = Boolean(
      user
      && user.email?.toLowerCase() === 'khanshakib0000@gmail.com'
      && user.email_confirmed_at,
    )
    const isWorker = Boolean(
      workerSecret
      && suppliedWorkerSecret
      && timingSafeHexEqual(await sha256(workerSecret), await sha256(suppliedWorkerSecret)),
    )
    if (!isAdmin && !isWorker) {
      throw new ApiError(403, 'Only the store administrator or notification worker can process notifications.')
    }

    let body: Record<string, unknown>
    try {
      body = requireRecord(await request.json(), 'Invalid notification processing request.')
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(400, 'Invalid notification processing request.')
    }

    const limit = body.limit === undefined ? 25 : body.limit
    if (!Number.isInteger(limit) || (limit as number) < 1 || (limit as number) > 50) {
      throw new ApiError(400, 'Notification batch size must be from 1 to 50.')
    }

    return jsonResponse(request, await processNotificationOutbox(limit as number))
  } catch (error) {
    return errorResponse(request, error, 'Notification delivery failed.')
  }
})
