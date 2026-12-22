import {
  ApiError,
  createServiceClient,
  errorResponse,
  jsonResponse,
  preflightResponse,
  requireRecord,
  sha256,
} from '../_shared/http.ts'
import {
  getRazorpayWebhookSecret,
  hmacSha256Hex,
  timingSafeHexEqual,
} from '../_shared/razorpay.ts'
import { processNotificationOutbox } from '../_shared/notifications.ts'

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function entityAt(payload: Record<string, unknown>, key: string): Record<string, unknown> | null {
  return record(record(payload[key])?.entity)
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed.' }, 405)

  let eventId: string | null = null
  try {
    const serviceClient = createServiceClient()
    const rawBody = await request.text()
    const signature = request.headers.get('x-razorpay-signature') || ''
    const webhookSecret = getRazorpayWebhookSecret()
    const expectedSignature = await hmacSha256Hex(webhookSecret, rawBody)
    if (!timingSafeHexEqual(signature, expectedSignature)) {
      throw new ApiError(400, 'The Razorpay webhook signature is invalid.')
    }

    let parsed: Record<string, unknown>
    try {
      parsed = requireRecord(JSON.parse(rawBody), 'Invalid Razorpay webhook payload.')
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(400, 'Invalid Razorpay webhook payload.')
    }

    const eventType = typeof parsed.event === 'string' ? parsed.event : ''
    if (!eventType) throw new ApiError(400, 'The Razorpay webhook event is missing.')
    const suppliedEventId = request.headers.get('x-razorpay-event-id')?.trim()
    eventId = suppliedEventId && /^[a-zA-Z0-9:_-]{1,200}$/.test(suppliedEventId)
      ? suppliedEventId
      : await sha256(`${signature}:${rawBody}`)
    const payloadHash = await sha256(rawBody)
    const { error: insertError } = await serviceClient
      .from('payment_webhook_events')
      .upsert(
        { event_id: eventId, event_type: eventType, payload_sha256: payloadHash },
        { onConflict: 'event_id', ignoreDuplicates: true },
      )
    if (insertError) {
      console.error('Razorpay webhook event could not be recorded.', insertError)
      throw new ApiError(500, 'The payment event could not be recorded.')
    }

    const { data: previousEvent, error: previousEventError } = await serviceClient
      .from('payment_webhook_events')
      .select('processed_at')
      .eq('event_id', eventId)
      .single()
    if (previousEventError) {
      console.error('Razorpay webhook event state could not be read.', previousEventError)
      throw new ApiError(500, 'The payment event could not be checked.')
    }
    if (previousEvent.processed_at) {
      return jsonResponse(request, { received: true, duplicate: true })
    }

    try {
      const payload = requireRecord(parsed.payload, 'Invalid Razorpay webhook payload.')
      if (eventType.startsWith('payment.')) {
        const payment = entityAt(payload, 'payment')
        if (!payment || typeof payment.order_id !== 'string' || typeof payment.id !== 'string') {
          throw new ApiError(400, 'The Razorpay payment event is incomplete.')
        }

        const { data: order, error: orderError } = await serviceClient
          .from('orders')
          .select('id,total_amount_minor,currency,payment_status,razorpay_payment_id')
          .eq('razorpay_order_id', payment.order_id)
          .maybeSingle()
        if (orderError) {
          console.error('Razorpay webhook order lookup failed.', orderError)
          throw new ApiError(500, 'The payment order could not be found.')
        }
        if (!order) throw new ApiError(404, 'The order referenced by Razorpay was not found.')
        if (order.total_amount_minor === null
          || payment.amount !== Number(order.total_amount_minor)
          || payment.currency !== order.currency) {
          throw new ApiError(409, 'The Razorpay payment amount does not match the order.')
        }

        const newStatus = eventType === 'payment.captured'
          ? 'paid'
          : eventType === 'payment.failed'
            ? 'failed'
            : 'pending'
        if (order.payment_status === 'paid' && newStatus !== 'paid') {
          // A delayed failed/authorized event must not undo a captured payment.
        } else if (
          order.razorpay_payment_id
          && order.razorpay_payment_id !== payment.id
          && newStatus === 'paid'
        ) {
          throw new ApiError(409, 'A different payment is already recorded for this order.')
        } else {
          const { error: updateError } = await serviceClient
            .from('orders')
            .update({
              payment_status: newStatus,
              razorpay_payment_id: payment.id,
            })
            .eq('id', order.id)
            .neq('payment_status', 'paid')
          if (updateError) {
            console.error('Razorpay webhook payment update failed.', updateError)
            throw new ApiError(500, 'The payment status could not be saved.')
          }
        }
      } else if (eventType.startsWith('refund.')) {
        const refund = entityAt(payload, 'refund')
        if (!refund || typeof refund.id !== 'string' || typeof refund.payment_id !== 'string') {
          throw new ApiError(400, 'The Razorpay refund event is incomplete.')
        }

        const nextRefundStatus = eventType === 'refund.processed'
          ? 'processed'
          : eventType === 'refund.failed'
            ? 'failed'
            : 'pending'
        let { data: refundRecord, error: refundLookupError } = await serviceClient
          .from('razorpay_refunds')
          .select('id,order_id,amount_minor')
          .eq('razorpay_refund_id', refund.id)
          .maybeSingle()
        const refundNotes = record(refund.notes)
        const refundRequestId = typeof refundNotes?.store_refund_request_id === 'string'
          ? refundNotes.store_refund_request_id
          : null
        if (!refundRecord && !refundLookupError && refundRequestId) {
          const retryLookup = await serviceClient.from('razorpay_refunds')
            .select('id,order_id,amount_minor')
            .eq('request_id', refundRequestId)
            .maybeSingle()
          refundRecord = retryLookup.data
          refundLookupError = retryLookup.error
          if (refundRecord) {
            const { error: linkError } = await serviceClient.from('razorpay_refunds')
              .update({ razorpay_refund_id: refund.id })
              .eq('id', refundRecord.id)
            if (linkError) {
              console.error('Refund webhook id could not be linked.', linkError)
              throw new ApiError(500, 'The refund event could not be linked.')
            }
          }
        }
        if (refundLookupError) {
          console.error('Razorpay refund lookup failed.', refundLookupError)
          throw new ApiError(500, 'The refund request could not be found.')
        }
        if (!refundRecord) throw new ApiError(404, 'The refund request referenced by Razorpay was not found.')
        if (refund.amount !== Number(refundRecord.amount_minor)) {
          throw new ApiError(409, 'The Razorpay refund amount does not match the refund request.')
        }

        const { error: refundUpdateError } = await serviceClient
          .from('razorpay_refunds')
          .update({ status: nextRefundStatus, last_error: null, updated_at: new Date().toISOString() })
          .eq('id', refundRecord.id)
        if (refundUpdateError) {
          console.error('Razorpay refund status update failed.', refundUpdateError)
          throw new ApiError(500, 'The refund status could not be saved.')
        }

        const { data: refunds, error: refundsError } = await serviceClient
          .from('razorpay_refunds')
          .select('amount_minor')
          .eq('order_id', refundRecord.order_id)
          .eq('status', 'processed')
        if (refundsError) {
          console.error('Processed refund total lookup failed.', refundsError)
          throw new ApiError(500, 'The refund total could not be updated.')
        }
        const refundedAmount = (refunds || []).reduce((total, item) => total + Number(item.amount_minor), 0)
        const { data: refundOrder, error: refundOrderError } = await serviceClient
          .from('orders')
          .select('total_amount_minor,subtotal_paise')
          .eq('id', refundRecord.order_id)
          .single()
        if (refundOrderError) {
          console.error('Refund order total lookup failed.', refundOrderError)
          throw new ApiError(500, 'The refund order total could not be read.')
        }
        const orderFullyRefunded = refundedAmount >= Number(refundOrder.total_amount_minor ?? refundOrder.subtotal_paise)
        const { error: orderUpdateError } = await serviceClient
          .from('orders')
          .update({
            refunded_amount_minor: refundedAmount,
            refund_status: orderFullyRefunded
              ? 'refunded'
              : refundedAmount > 0
                ? 'partially_refunded'
              : nextRefundStatus === 'failed'
                ? 'failed'
                : 'pending',
            ...(refundedAmount > 0
              ? { payment_status: orderFullyRefunded ? 'refunded' : 'partially_refunded' }
              : {}),
          })
          .eq('id', refundRecord.order_id)
        if (orderUpdateError) {
          console.error('Refund totals could not be saved.', orderUpdateError)
          throw new ApiError(500, 'The refund total could not be saved.')
        }
      }

      const { error: processedError } = await serviceClient
        .from('payment_webhook_events')
        .update({ processed_at: new Date().toISOString(), processing_error: null })
        .eq('event_id', eventId)
      if (processedError) {
        console.error('Razorpay webhook completion could not be saved.', processedError)
        throw new ApiError(500, 'The payment event could not be completed.')
      }
      if (eventType.startsWith('payment.') || eventType.startsWith('refund.')) {
        try {
          const notificationResult = await processNotificationOutbox(10)
          if (notificationResult.failed) {
            console.error('Some payment or refund notifications need retry.', notificationResult)
          }
        } catch (error) {
          console.error('Payment notifications could not be processed immediately.', error)
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Webhook processing failed.'
      const { error: saveError } = await serviceClient
        .from('payment_webhook_events')
        .update({ processing_error: message })
        .eq('event_id', eventId)
      if (saveError) console.error('Razorpay webhook processing error could not be saved.', saveError)
      throw error
    }

    return jsonResponse(request, { received: true })
  } catch (error) {
    return errorResponse(request, error, 'Razorpay webhook failed.')
  }
})
