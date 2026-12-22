import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../services/supabase'
import { Bell, CreditCard, KeyRound, ShieldCheck } from 'lucide-react'

type Props = {
  section: 'payments' | 'shipping' | 'notifications' | 'integrations' | 'customers' | 'permissions' | 'audit'
  notify: (text: string, isError?: boolean) => void
}

type IntegrationHealth = {
  checkedAt: string
  supabase: Record<string, boolean>
  razorpay: Record<string, boolean | string>
  resend: Record<string, boolean>
  twilio: Record<string, boolean>
  notifications: Record<string, boolean>
}

export default function AdminOperations({ section, notify }: Props) {
  const [busy, setBusy] = useState(false)
  const [health, setHealth] = useState<IntegrationHealth | null>(null)
  const [outbox, setOutbox] = useState<any[]>([])
  const [customers, setCustomers] = useState<any[]>([])
  const [roles, setRoles] = useState<any[]>([])
  const [audit, setAudit] = useState<any[]>([])
  const [refundOrderNumber, setRefundOrderNumber] = useState('')
  const [refundAmount, setRefundAmount] = useState('')
  const [refundRequestId, setRefundRequestId] = useState('')
  const [refundNotes, setRefundNotes] = useState('')
  const [shipmentOrderNumber, setShipmentOrderNumber] = useState('')

  const refresh = useCallback(async () => {
    if (!supabase) return
    setBusy(true)
    try {
      if (section === 'notifications') {
        const { data, error } = await supabase
          .from('notification_outbox')
          .select('id,order_id,channel,event_type,recipient,status,attempts,next_attempt_at,last_error,sent_at,created_at')
          .order('created_at', { ascending: false })
          .limit(250)
        if (error) throw error
        setOutbox(data ?? [])
      }
      if (section === 'customers') {
        const [customerResult, addressResult] = await Promise.all([
          supabase.from('customers').select('id,full_name,email,phone_e164,auth_user_id,created_at').order('created_at', { ascending: false }).limit(250),
          supabase.from('addresses').select('id,customer_id,recipient_name,phone_e164,line1,line2,city,state,postal_code,country_code,is_default').order('created_at', { ascending: false }).limit(500),
        ])
        if (customerResult.error) throw customerResult.error
        if (addressResult.error) throw addressResult.error
        setCustomers((customerResult.data ?? []).map((customer) => ({
          ...customer,
          addresses: (addressResult.data ?? []).filter((address) => address.customer_id === customer.id),
        })))
      }
      if (section === 'integrations') {
        const { data, error } = await supabase.functions.invoke<IntegrationHealth>('admin-health', { body: {} })
        if (error) throw error
        setHealth(data)
      }
      if (section === 'permissions') {
        const { data, error } = await supabase
          .from('admin_roles')
          .select('user_id,role,created_at,updated_at')
          .order('created_at', { ascending: true })
        if (error) throw error
        setRoles(data ?? [])
      }
      if (section === 'audit') {
        const { data, error } = await supabase
          .from('admin_audit_log')
          .select('id,actor_user_id,action,entity_type,entity_id,metadata,created_at')
          .order('created_at', { ascending: false })
          .limit(250)
        if (error) throw error
        setAudit(data ?? [])
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'The admin operation could not be loaded.', true)
    } finally {
      setBusy(false)
    }
  }, [section, notify])

  useEffect(() => { void refresh() }, [refresh])

  const recordAudit = async (action: string, entityType: string, entityId: string, metadata: Record<string, unknown>) => {
    if (!supabase) return
    const { data } = await supabase.auth.getUser()
    if (!data.user) return
    await supabase.from('admin_audit_log').insert({
      actor_user_id: data.user.id,
      action,
      entity_type: entityType,
      entity_id: entityId,
      metadata,
    })
  }

  const submitRefund = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    const amountMinor = Number(refundAmount)
    if (!refundOrderNumber.trim() || !Number.isSafeInteger(amountMinor) || amountMinor < 1) {
      notify('Enter an order number and a valid refund amount in minor units.', true)
      return
    }
    if (!refundRequestId) setRefundRequestId(crypto.randomUUID())
    const requestId = refundRequestId || crypto.randomUUID()
    setBusy(true)
    try {
      const { data, error } = await supabase.functions.invoke('refund-payment', {
        body: {
          orderNumber: refundOrderNumber.trim(),
          requestId,
          amountMinor,
          notes: refundNotes.trim() || null,
        },
      })
      if (error) throw new Error(error.message)
      await recordAudit('refund.submitted', 'order', refundOrderNumber.trim(), {
        amountMinor,
        response: data,
      })
      notify('Refund submitted or matched to an existing idempotent request.')
      setRefundAmount('')
      setRefundNotes('')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'The refund could not be submitted.', true)
    } finally {
      setBusy(false)
    }
  }

  const processNotifications = async () => {
    if (!supabase) return
    setBusy(true)
    try {
      const { data, error } = await supabase.functions.invoke('process-notifications', { body: { limit: 50 } })
      if (error) throw new Error(error.message)
      await recordAudit('notifications.processed', 'notification_outbox', 'batch', { response: data })
      notify('Notification queue processed.')
      await refresh()
    } catch (error) {
      notify(error instanceof Error ? error.message : 'The notification queue could not be processed.', true)
    } finally {
      setBusy(false)
    }
  }

  const shipmentAction = async (action: 'book' | 'track') => {
    if (!supabase) return
    if (!shipmentOrderNumber.trim()) {
      notify('Enter an order number.', true)
      return
    }
    setBusy(true)
    try {
      const { data, error } = await supabase.functions.invoke('shipping-operation', {
        body: { action, orderNumber: shipmentOrderNumber.trim() },
      })
      if (error) throw new Error(error.message)
      await recordAudit(`shipment.${action}`, 'order', shipmentOrderNumber.trim(), { response: data })
      notify(action === 'book' ? 'Shipment booking requested.' : 'Shipment tracking refreshed.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'The shipment operation could not be completed.', true)
    } finally {
      setBusy(false)
    }
  }

  if (section === 'integrations') {
    const groups = health ? [
      { title: 'Supabase', icon: ShieldCheck, values: health.supabase },
      { title: 'Razorpay', icon: CreditCard, values: health.razorpay },
      { title: 'Resend', icon: Bell, values: health.resend },
      { title: 'Twilio WhatsApp', icon: Bell, values: health.twilio },
      { title: 'Notification worker', icon: KeyRound, values: health.notifications },
    ] : []
    return <section className="admin-section">
      <div className="admin-panel-heading">
        <div><p className="admin-eyebrow">SERVER CONFIGURATION</p><h2>Integration health</h2><p className="admin-subtitle">Only presence and mode are shown. Secret values are never returned.</p></div>
        <button className="admin-outline-button" disabled={busy} onClick={refresh}>Refresh</button>
      </div>
      {groups.map(({ title, icon: Icon, values }) => <div className="admin-panel" key={title}>
        <div className="admin-panel-heading"><div className="admin-inline-heading"><Icon size={18} /><h3>{title}</h3></div></div>
        <div className="admin-health-grid">
          {Object.entries(values).map(([name, value]) => <div key={name}><strong>{name}</strong><span className={value === false || value === 'missing' ? 'health-off' : 'health-on'}>{typeof value === 'boolean' ? value ? 'Configured' : 'Missing' : value}</span></div>)}
        </div>
      </div>)}
      {health && <p className="admin-subtitle">Last checked {new Date(health.checkedAt).toLocaleString()}</p>}
    </section>
  }

  if (section === 'payments') {
    return <section className="admin-section">
      <div className="admin-panel-heading">
        <div><p className="admin-eyebrow">PAYMENTS</p><h2>Razorpay refunds</h2><p className="admin-subtitle">Refunds use server-side verification and idempotency. Enter currency minor units.</p></div>
      </div>
      <form className="admin-editor" onSubmit={submitRefund}>
        <div className="admin-form-grid">
          <label>Order number<input required value={refundOrderNumber} onChange={(event) => setRefundOrderNumber(event.target.value)} placeholder="PF-..." /></label>
          <label>Refund amount (minor units)<input required type="number" min="1" step="1" value={refundAmount} onChange={(event) => setRefundAmount(event.target.value)} /></label>
          <label>Refund request ID<input value={refundRequestId} onChange={(event) => setRefundRequestId(event.target.value)} placeholder="Optional; saved for idempotency" /></label>
          <label>Internal note<input value={refundNotes} onChange={(event) => setRefundNotes(event.target.value)} maxLength={200} /></label>
        </div>
        <div className="admin-editor-actions"><button type="button" className="admin-outline-button" onClick={() => setRefundRequestId(crypto.randomUUID())}>Generate request ID</button><button className="admin-primary-button" disabled={busy}>Submit refund</button></div>
      </form>
    </section>
  }

  if (section === 'shipping') {
    return <section className="admin-section">
      <div className="admin-panel-heading">
        <div><p className="admin-eyebrow">FULFILMENT</p><h2>Shipment operations</h2><p className="admin-subtitle">Official provider access is required. The interface does not create dummy bookings.</p></div>
      </div>
      <form className="admin-editor" onSubmit={(event) => { event.preventDefault(); void shipmentAction('book') }}>
        <label>Order number<input required value={shipmentOrderNumber} onChange={(event) => setShipmentOrderNumber(event.target.value)} placeholder="PF-..." /></label>
        <div className="admin-editor-actions">
          <button type="button" className="admin-outline-button" disabled={busy} onClick={() => shipmentAction('track')}>Refresh tracking</button>
          <button className="admin-primary-button" disabled={busy}>Book with provider</button>
        </div>
      </form>
    </section>
  }

  if (section === 'notifications') {
    return <section className="admin-section">
      <div className="admin-panel-heading">
        <div><p className="admin-eyebrow">MESSAGE QUEUE</p><h2>Notifications</h2><p className="admin-subtitle">Email and WhatsApp deliveries with retries and delivery status.</p></div>
        <button className="admin-primary-button" disabled={busy} onClick={processNotifications}>Process queue</button>
      </div>
      <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Channel</th><th>Event</th><th>Recipient</th><th>Status</th><th>Attempts</th><th>Next attempt</th><th>Error</th></tr></thead><tbody>
        {outbox.map((item) => <tr key={item.id}><td>{item.channel}</td><td>{item.event_type.replaceAll('_', ' ')}</td><td>{item.recipient}</td><td><span className={`admin-status ${item.status}`}>{item.status}</span></td><td>{item.attempts}</td><td>{item.next_attempt_at ? new Date(item.next_attempt_at).toLocaleString() : '—'}</td><td>{item.last_error || '—'}</td></tr>)}
      </tbody></table></div>
      {!outbox.length && <p className="admin-empty">No notification events are queued.</p>}
    </section>
  }

  if (section === 'customers') {
    return <section className="admin-section">
      <div className="admin-panel-heading"><div><p className="admin-eyebrow">CUSTOMER DIRECTORY</p><h2>Customers</h2></div></div>
      <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Customer</th><th>Phone</th><th>Email</th><th>Addresses</th><th>Joined</th></tr></thead><tbody>
        {customers.map((customer) => <tr key={customer.id}><td>{customer.full_name || 'Customer'}</td><td>{customer.phone_e164}</td><td>{customer.email || '—'}</td><td>{customer.addresses?.length ?? 0}</td><td>{new Date(customer.created_at).toLocaleDateString()}</td></tr>)}
      </tbody></table></div>
      {!customers.length && <p className="admin-empty">No registered or checkout customers are stored yet.</p>}
    </section>
  }

  if (section === 'permissions') {
    return <section className="admin-section">
      <div className="admin-panel-heading"><div><p className="admin-eyebrow">ACCESS CONTROL</p><h2>Administrator roles</h2><p className="admin-subtitle">Role management is enforced by Supabase. Legacy verified owner access remains available.</p></div></div>
      <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>User ID</th><th>Role</th><th>Created</th><th>Updated</th></tr></thead><tbody>
        {roles.map((role) => <tr key={role.user_id}><td>{role.user_id}</td><td>{role.role}</td><td>{new Date(role.created_at).toLocaleString()}</td><td>{new Date(role.updated_at).toLocaleString()}</td></tr>)}
      </tbody></table></div>
      {!roles.length && <p className="admin-empty">No role records are provisioned.</p>}
    </section>
  }

  return <section className="admin-section">
    <div className="admin-panel-heading"><div><p className="admin-eyebrow">SECURITY</p><h2>Audit log</h2></div></div>
    <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Time</th><th>Action</th><th>Entity</th><th>Entity ID</th><th>Metadata</th></tr></thead><tbody>
      {audit.map((entry) => <tr key={entry.id}><td>{new Date(entry.created_at).toLocaleString()}</td><td>{entry.action}</td><td>{entry.entity_type}</td><td>{entry.entity_id || '—'}</td><td>{JSON.stringify(entry.metadata)}</td></tr>)}
    </tbody></table></div>
    {!audit.length && <p className="admin-empty">No audited admin operations are recorded yet.</p>}
  </section>
}
