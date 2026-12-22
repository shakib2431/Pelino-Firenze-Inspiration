import {
  ApiError,
  createServiceClient,
  errorResponse,
  jsonResponse,
  preflightResponse,
  rejectDisallowedOrigin,
  requireRecord,
  requireText,
  sha256,
} from '../_shared/http.ts'
import {
  getRazorpayCredentials,
  hmacSha256Hex,
  razorpayRequest,
  timingSafeHexEqual,
  type RazorpayPayment,
} from '../_shared/razorpay.ts'
import { processNotificationOutbox } from '../_shared/notifications.ts'

Deno.serve(async (request) => {
  const originError = rejectDisallowedOrigin(request)
  if (originError) return originError
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed.' }, 405)

  try {
    let body: Record<string, unknown>
    try {
      body = requireRecord(await request.json(), 'Invalid payment verification request.')
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(400, 'Invalid payment verification request.')
    }

    const orderNumber = requireText(body.orderNumber, 'order number', 5, 40)
    const sessionId = requireText(body.sessionId, 'checkout session', 36, 36)
    const sessionToken = requireText(body.sessionToken, 'checkout session', 64, 64)
    const razorpayOrderId = requireText(body.razorpayOrderId, 'Razorpay order', 10, 64)
    const razorpayPaymentId = requireText(body.razorpayPaymentId, 'Razorpay payment', 10, 64)
    const signature = requireText(body.signature, 'payment signature', 64, 64)
    if (!/^[a-f0-9]{64}$/i.test(signature)) throw new ApiError(400, 'The payment signature is invalid.')
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
      throw new ApiError(400, 'Your checkout session is invalid.')
    }
    if (!/^[a-f0-9]{64}$/.test(sessionToken)) throw new ApiError(400, 'Your checkout session is invalid.')

    const serviceClient = createServiceClient()
    const { data: session, error: sessionError } = await serviceClient
      .from('checkout_sessions')
      .select('id,status,order_id')
      .eq('id', sessionId)
      .eq('token_hash', await sha256(sessionToken))
      .maybeSingle()
    if (sessionError) {
      console.error('Payment checkout session lookup failed.', sessionError)
      throw new ApiError(500, 'The checkout session could not be verified.')
    }
    if (!session || session.status !== 'completed' || !session.order_id) {
      throw new ApiError(403, 'This payment does not match a completed checkout.')
    }

    const { data: order, error: orderError } = await serviceClient
      .from('orders')
      .select('id,order_number,total_amount_minor,currency,payment_method,payment_status,razorpay_order_id,razorpay_payment_id')
      .eq('id', session.order_id)
      .maybeSingle()
    if (orderError) {
      console.error('Payment order lookup failed.', orderError)
      throw new ApiError(500, 'The order could not be verified.')
    }
    if (!order || order.order_number !== orderNumber || order.payment_method !== 'razorpay') {
      throw new ApiError(403, 'This payment does not match the checkout order.')
    }
    if (order.razorpay_order_id !== razorpayOrderId) {
      throw new ApiError(409, 'The payment provider order does not match this order.')
    }

    const credentials = getRazorpayCredentials()
    const expectedSignature = await hmacSha256Hex(
      credentials.keySecret,
      `${razorpayOrderId}|${razorpayPaymentId}`,
    )
    if (!timingSafeHexEqual(signature, expectedSignature)) {
      throw new ApiError(400, 'The payment signature could not be verified.')
    }

    const payment = await razorpayRequest<RazorpayPayment>(
      `/payments/${encodeURIComponent(razorpayPaymentId)}`,
      credentials,
    )
    if (
      payment.id !== razorpayPaymentId
      || payment.order_id !== razorpayOrderId
      || order.total_amount_minor === null
      || payment.amount !== Number(order.total_amount_minor)
      || payment.currency !== order.currency
    ) {
      throw new ApiError(409, 'The payment details do not match the order total.')
    }

    const nextStatus = payment.captured || payment.status === 'captured'
      ? 'paid'
      : payment.status === 'failed'
        ? 'failed'
        : 'pending'

    if (
      order.payment_status === 'paid'
      && order.razorpay_payment_id
      && order.razorpay_payment_id !== razorpayPaymentId
    ) {
      throw new ApiError(409, 'A different payment is already recorded for this order.')
    }
    if (order.payment_status === 'paid' && nextStatus !== 'paid') {
      return jsonResponse(request, { orderNumber, paymentStatus: 'paid' })
    }

    const { error: updateError } = await serviceClient
      .from('orders')
      .update({
        payment_status: nextStatus,
        razorpay_payment_id: razorpayPaymentId,
      })
      .eq('id', order.id)
      .neq('payment_status', 'paid')
    if (updateError) {
      console.error('Verified payment status could not be saved.', updateError)
      throw new ApiError(500, 'The verified payment status could not be saved.')
    }

    const { data: currentOrder, error: currentOrderError } = await serviceClient
      .from('orders')
      .select('payment_status')
      .eq('id', order.id)
      .single()
    if (currentOrderError) {
      console.error('Final payment status could not be read.', currentOrderError)
      throw new ApiError(500, 'The payment status could not be confirmed.')
    }
    if (currentOrder.payment_status === 'paid') {
      try {
        const notificationResult = await processNotificationOutbox(10)
        if (notificationResult.failed) {
          console.error('Some payment notifications need retry.', notificationResult)
        }
      } catch (error) {
        console.error('Payment notifications could not be processed immediately.', error)
      }
    }

    return jsonResponse(request, { orderNumber, paymentStatus: currentOrder.payment_status })
  } catch (error) {
    return errorResponse(request, error, 'Razorpay payment verification failed.')
  }
})
