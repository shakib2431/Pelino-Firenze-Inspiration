import { createServiceClient } from './http.ts'

type OutboxItem = {
  id: string
  order_id: string
  channel: 'email' | 'whatsapp'
  event_type: 'order_confirmation' | 'payment_confirmation' | 'order_status' | 'shipping_status'
  recipient: string
  payload: Record<string, unknown>
  attempts: number
}

type NotificationOrder = {
  order_number: string
  subtotal_paise: number | string
  currency: string
  status: string
  payment_status: string
  shipping_status: string
  tracking_number: string | null
  tracking_url: string | null
  customer_snapshot: { fullName?: string; email?: string; phoneE164?: string }
  shipping_address: {
    line1?: string
    line2?: string | null
    city?: string
    state?: string
    postalCode?: string
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] || character)
}

function displayStatus(value: string): string {
  return value.replaceAll('_', ' ')
}

function formatOrderAmount(order: NotificationOrder): string {
  const amountMinor = Number(order.subtotal_paise)
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) return `${order.currency} total`
  const fractionDigits = new Intl.NumberFormat('en', {
    style: 'currency',
    currency: order.currency,
  }).resolvedOptions().maximumFractionDigits
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency: order.currency,
  }).format(amountMinor / (10 ** fractionDigits))
}

function emailContent(item: OutboxItem, order: NotificationOrder) {
  const name = escapeHtml(order.customer_snapshot.fullName || 'there')
  const orderNumber = escapeHtml(order.order_number)
  const amount = escapeHtml(formatOrderAmount(order))
  const status = escapeHtml(displayStatus(String(
    item.payload.status
      || item.payload.shippingStatus
      || item.payload.paymentStatus
      || order.shipping_status,
  )))
  const tracking = order.tracking_url
    ? `<p>Track your delivery: <a href="${escapeHtml(order.tracking_url)}">${escapeHtml(order.tracking_number || 'View tracking')}</a></p>`
    : ''
  const content = {
    order_confirmation: {
      subject: `Order ${orderNumber} received`,
      intro: `Thank you for your order. We have received it and will keep you updated.`,
    },
    payment_confirmation: {
      subject: `Payment confirmed for order ${orderNumber}`,
      intro: `Your payment for order ${orderNumber} has been confirmed.`,
    },
    order_status: {
      subject: `Order ${orderNumber} update`,
      intro: `The status of order ${orderNumber} is now ${status}.`,
    },
    shipping_status: {
      subject: `Delivery update for order ${orderNumber}`,
      intro: `Your shipment status is now ${status}.`,
    },
  }[item.event_type]

  return {
    subject: content.subject,
    html: `<p>Hello ${name},</p><p>${content.intro}</p><p>Order: <strong>${orderNumber}</strong></p><p>Order total: ${amount}</p>${tracking}<p>PELEINO FIRENZE</p>`,
  }
}

async function sendEmail(item: OutboxItem, order: NotificationOrder): Promise<void> {
  const apiKey = Deno.env.get('RESEND_API_KEY')
  const from = Deno.env.get('RESEND_FROM_EMAIL')
  if (!apiKey || !from) throw new Error('Resend transactional email is not configured.')

  const content = emailContent(item, order)
  let response: Response
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': item.id,
      },
      body: JSON.stringify({
        from,
        to: [item.recipient],
        subject: content.subject,
        html: content.html,
      }),
      signal: AbortSignal.timeout(12000),
    })
  } catch (error) {
    console.error('Resend request failed.', { outboxId: item.id, error })
    throw new Error('Resend could not be reached.')
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: unknown; name?: unknown } | null
    console.error('Resend rejected a transactional email.', {
      outboxId: item.id,
      status: response.status,
      code: typeof body?.name === 'string' ? body.name : undefined,
    })
    throw new Error('Resend rejected the transactional email.')
  }
}

function whatsappVariables(item: OutboxItem, order: NotificationOrder): string {
  return JSON.stringify({
    1: order.customer_snapshot.fullName || 'Customer',
    2: order.order_number,
    3: String(
      item.payload.status
        || item.payload.shippingStatus
        || item.payload.paymentStatus
        || order.shipping_status,
    ),
    4: order.tracking_number || '',
    5: order.tracking_url || '',
  })
}

async function sendWhatsApp(item: OutboxItem, order: NotificationOrder): Promise<void> {
  const accountSid = Deno.env.get('TWILIO_ACCOUNT_SID')
  const authToken = Deno.env.get('TWILIO_AUTH_TOKEN')
  const from = Deno.env.get('TWILIO_WHATSAPP_FROM')
  const contentSid = Deno.env.get('TWILIO_WHATSAPP_TEMPLATE_SID')
  if (!accountSid || !authToken || !from || !contentSid) {
    throw new Error('Twilio WhatsApp is not configured.')
  }
  if (!/^AC[a-f0-9]{32}$/i.test(accountSid) || !/^whatsapp:\+[1-9]\d{7,14}$/.test(from)) {
    throw new Error('Twilio WhatsApp sender configuration is invalid.')
  }
  if (!/^(HX|H)[a-f0-9]{32}$/i.test(contentSid)) {
    throw new Error('The approved Twilio Content Template SID is invalid.')
  }
  if (!/^\+[1-9]\d{7,14}$/.test(item.recipient)) {
    throw new Error('The opted-in WhatsApp number is invalid.')
  }

  const form = new URLSearchParams({
    To: `whatsapp:${item.recipient}`,
    From: from,
    ContentSid: contentSid,
    ContentVariables: whatsappVariables(item, order),
  })
  let response: Response
  try {
    response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form,
        signal: AbortSignal.timeout(12000),
      },
    )
  } catch (error) {
    console.error('Twilio WhatsApp request failed.', { outboxId: item.id, error })
    throw new Error('Twilio WhatsApp could not be reached.')
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null) as { code?: unknown } | null
    console.error('Twilio rejected a WhatsApp message.', {
      outboxId: item.id,
      status: response.status,
      code: typeof body?.code === 'number' ? body.code : undefined,
    })
    throw new Error('Twilio rejected the WhatsApp message.')
  }
}

export async function processNotificationOutbox(limit = 25) {
  const serviceClient = createServiceClient()
  const { data: dueItems, error: dueError } = await serviceClient
    .from('notification_outbox')
    .select('id,order_id,channel,event_type,recipient,payload,attempts')
    .in('status', ['pending', 'failed'])
    .lte('next_attempt_at', new Date().toISOString())
    .order('created_at', { ascending: true })
    .limit(limit)

  if (dueError) {
    console.error('Notification outbox could not be read.', dueError)
    throw new Error('Notification queue could not be read.')
  }

  let sent = 0
  let failed = 0
  for (const rawItem of dueItems || []) {
    const item = rawItem as OutboxItem
    const { data: claimed, error: claimError } = await serviceClient
      .from('notification_outbox')
      .update({ status: 'sending', attempts: item.attempts + 1 })
      .eq('id', item.id)
      .in('status', ['pending', 'failed'])
      .select('id')
      .maybeSingle()
    if (claimError) {
      console.error('Notification could not be claimed.', { outboxId: item.id, error: claimError })
      failed += 1
      continue
    }
    if (!claimed) continue

    try {
      const { data: order, error: orderError } = await serviceClient
        .from('orders')
        .select('order_number,subtotal_paise,currency,status,payment_status,shipping_status,tracking_number,tracking_url,customer_snapshot,shipping_address')
        .eq('id', item.order_id)
        .single()
      if (orderError) throw new Error('The order details could not be loaded for notification.')

      if (item.channel === 'email') await sendEmail(item, order as NotificationOrder)
      else await sendWhatsApp(item, order as NotificationOrder)

      const { error: sentError } = await serviceClient
        .from('notification_outbox')
        .update({
          status: 'sent',
          sent_at: new Date().toISOString(),
          last_error: null,
        })
        .eq('id', item.id)
      if (sentError) {
        console.error('Delivered notification state could not be saved.', { outboxId: item.id, error: sentError })
        throw new Error('The notification delivery state could not be saved.')
      }
      sent += 1
    } catch (error) {
      const attempt = item.attempts + 1
      const retrySeconds = Math.min(60 * 60, 30 * (2 ** Math.min(attempt - 1, 7)))
      const message = error instanceof Error ? error.message : 'Notification delivery failed.'
      const { error: failureError } = await serviceClient
        .from('notification_outbox')
        .update({
          status: attempt >= 5 ? 'failed' : 'pending',
          next_attempt_at: new Date(Date.now() + retrySeconds * 1000).toISOString(),
          last_error: message.slice(0, 1000),
        })
        .eq('id', item.id)
      if (failureError) console.error('Notification retry state could not be saved.', { outboxId: item.id, error: failureError })
      console.error('Notification delivery failed.', { outboxId: item.id, attempt, error })
      failed += 1
    }
  }

  return { processed: sent + failed, sent, failed }
}
