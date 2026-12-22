import {
  ApiError,
  createServiceClient,
  errorResponse,
  getOptionalUser,
  jsonResponse,
  preflightResponse,
  rejectDisallowedOrigin,
  requireRecord,
  requireText,
} from '../_shared/http.ts'
import { getRazorpayCredentials, razorpayRequest } from '../_shared/razorpay.ts'

type RazorpayRefund = {
  id: string
  amount: number
  status: string
  payment_id: string
}

Deno.serve(async (request) => {
  const originError = rejectDisallowedOrigin(request)
  if (originError) return originError
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed.' }, 405)

  try {
    const user = await getOptionalUser(request)
    if (
      !user
      || user.email?.toLowerCase() !== 'khanshakib0000@gmail.com'
      || !user.email_confirmed_at
    ) {
      throw new ApiError(403, 'Only the verified store administrator can issue refunds.')
    }

    let body: Record<string, unknown>
    try {
      body = requireRecord(await request.json(), 'Invalid refund request.')
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(400, 'Invalid refund request.')
    }

    const orderNumber = requireText(body.orderNumber, 'order number', 5, 40)
    const requestId = requireText(body.requestId, 'refund request id', 36, 36)
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
      throw new ApiError(400, 'The refund request id is invalid.')
    }
    const amountMinor = body.amountMinor
    if (!Number.isSafeInteger(amountMinor) || (amountMinor as number) < 1) {
      throw new ApiError(400, 'Enter a valid refund amount in the currency’s minor units.')
    }
    const notes = body.notes === undefined
      ? null
      : requireText(body.notes, 'refund note', 1, 200)

    const serviceClient = createServiceClient()
    const { data: previousRefund, error: previousRefundError } = await serviceClient
      .from('razorpay_refunds')
      .select('razorpay_refund_id,amount_minor,status,order_id')
      .eq('request_id', requestId)
      .maybeSingle()
    if (previousRefundError) {
      console.error('Refund idempotency lookup failed.', previousRefundError)
      throw new ApiError(500, 'The refund request could not be checked.')
    }
    if (previousRefund) {
      const { data: previousOrder, error: previousOrderError } = await serviceClient
        .from('orders')
        .select('order_number')
        .eq('id', previousRefund.order_id)
        .maybeSingle()
      if (previousOrderError) {
        console.error('Refund order lookup failed.', previousOrderError)
        throw new ApiError(500, 'The refund order could not be checked.')
      }
      if (previousOrder?.order_number !== orderNumber || Number(previousRefund.amount_minor) !== amountMinor) {
        throw new ApiError(409, 'This refund request id is already in use.')
      }
      return jsonResponse(request, {
        requestId,
        refundId: previousRefund.razorpay_refund_id,
        status: previousRefund.status,
        duplicate: true,
      })
    }

    const { data: order, error: orderError } = await serviceClient
      .from('orders')
      .select('id,order_number,payment_status,payment_method,total_amount_minor,subtotal_paise,razorpay_payment_id')
      .eq('order_number', orderNumber)
      .maybeSingle()
    if (orderError) {
      console.error('Refund order lookup failed.', orderError)
      throw new ApiError(500, 'The order could not be checked.')
    }
    if (
      !order
      || order.payment_method !== 'razorpay'
      || !order.razorpay_payment_id
      || !['paid', 'partially_refunded'].includes(order.payment_status)
    ) {
      throw new ApiError(409, 'Only captured Razorpay payments can be refunded.')
    }
    const refundableTotal = Number(order.total_amount_minor ?? order.subtotal_paise)
    if ((amountMinor as number) > refundableTotal) {
      throw new ApiError(400, 'The refund cannot exceed the order total.')
    }

    const lockId = crypto.randomUUID()
    const { data: claimed, error: claimError } = await serviceClient.rpc('claim_razorpay_refund', {
      p_order_id: order.id,
      p_lock_id: lockId,
      p_amount_minor: amountMinor,
    })
    if (claimError) {
      console.error('Refund capacity could not be reserved.', claimError)
      throw new ApiError(500, 'The refund could not be prepared.')
    }
    if (claimed !== true) throw new ApiError(409, 'Another refund is being processed or the remaining balance is too low.')

    const { error: insertError } = await serviceClient.from('razorpay_refunds').insert({
      order_id: order.id,
      request_id: requestId,
      amount_minor: amountMinor,
      notes,
      created_by: user.id,
      status: 'requested',
    })
    if (insertError) {
      const { error: releaseError } = await serviceClient.rpc('release_razorpay_refund', {
        p_order_id: order.id,
        p_lock_id: lockId,
      })
      if (releaseError) console.error('Refund lock release failed.', releaseError)
      console.error('Refund request could not be recorded.', insertError)
      throw new ApiError(500, 'The refund request could not be recorded.')
    }

    try {
      const credentials = getRazorpayCredentials()
      const refund = await razorpayRequest<RazorpayRefund>(
        `/payments/${encodeURIComponent(order.razorpay_payment_id)}/refund`,
        credentials,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: amountMinor,
            notes: { store_order_number: orderNumber, store_refund_request_id: requestId },
          }),
        },
      )
      if (
        typeof refund.id !== 'string'
        || refund.payment_id !== order.razorpay_payment_id
        || refund.amount !== amountMinor
      ) {
        throw new ApiError(502, 'The payment provider returned an invalid refund response.')
      }

      const refundStatus = refund.status === 'processed' ? 'processed' : 'pending'
      const { error: updateError } = await serviceClient.from('razorpay_refunds')
        .update({
          razorpay_refund_id: refund.id,
          status: refundStatus,
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq('request_id', requestId)
      if (updateError) {
        console.error('Razorpay refund response could not be saved.', updateError)
        throw new ApiError(500, 'The refund was submitted but its status could not be saved. Check the Razorpay Dashboard.')
      }

      if (refundStatus === 'processed') {
        const { data: processedRefunds, error: processedRefundsError } = await serviceClient
          .from('razorpay_refunds')
          .select('amount_minor')
          .eq('order_id', order.id)
          .eq('status', 'processed')
        if (processedRefundsError) {
          console.error('Processed refund total lookup failed.', processedRefundsError)
          throw new ApiError(500, 'The refund was submitted but its final total could not be saved.')
        }
        const refundedAmount = (processedRefunds || []).reduce((total, item) => total + Number(item.amount_minor), 0)
        const fullyRefunded = refundedAmount >= refundableTotal
        const { error: orderUpdateError } = await serviceClient.from('orders')
          .update({
            refunded_amount_minor: refundedAmount,
            refund_status: fullyRefunded ? 'refunded' : 'partially_refunded',
            payment_status: fullyRefunded ? 'refunded' : 'partially_refunded',
          })
          .eq('id', order.id)
        if (orderUpdateError) {
          console.error('Processed refund total could not be saved.', orderUpdateError)
          throw new ApiError(500, 'The refund was submitted but its final total could not be saved.')
        }
      }

      return jsonResponse(request, { requestId, refundId: refund.id, status: refundStatus })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Refund request failed.'
      const { error: statusError } = await serviceClient.from('razorpay_refunds')
        .update({ status: 'pending', last_error: message.slice(0, 1000) })
        .eq('request_id', requestId)
        .is('razorpay_refund_id', null)
      if (statusError) console.error('Unconfirmed refund request could not be saved.', statusError)
      throw error
    } finally {
      const { error: releaseError } = await serviceClient.rpc('release_razorpay_refund', {
        p_order_id: order.id,
        p_lock_id: lockId,
      })
      if (releaseError) console.error('Refund lock release failed.', releaseError)
    }
  } catch (error) {
    return errorResponse(request, error, 'Razorpay refund request failed.')
  }
})
