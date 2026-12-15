import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { MessageCircle, Phone, Send, Sparkles, X } from 'lucide-react'
import { translate as t } from '../i18n'
import { useLocalization } from '../localization-context'
import type { CatalogProduct } from '../data/catalog'
import {
  submitCustomerQuery,
  supportWhatsAppUrl,
  type CustomerQueryIntent,
} from '../services/customer-queries'

type Message = { id: string; role: 'assistant' | 'customer'; text: string }
type Props = {
  products: CatalogProduct[]
  formatMoney: (amountInr: number | null) => string
}

const words: Record<string, Record<CustomerQueryIntent, string[]>> = {
  en: {
    order: ['order', 'track', 'tracking', 'shipment', 'where is my'],
    delivery: ['shipping', 'delivery', 'deliver', 'courier', 'dispatch'],
    returns: ['return', 'refund', 'exchange', 'cancel'],
    payment: ['payment', 'pay', 'currency', 'charged', 'transaction', 'cashfree'],
    pricing: ['price', 'cost', 'how much', 'pricing'],
    product: ['bag', 'product', 'recommend', 'backpack', 'sling', 'ladies', 'size', 'colour', 'color', 'material'],
    general: ['agent', 'human', 'person', 'support', 'help', 'whatsapp', 'contact'],
  },
  hi: {
    order: ['ऑर्डर', 'आदेश', 'ट्रैक', 'स्थिति'],
    delivery: ['शिपिंग', 'डिलीवरी', 'पहुंचने', 'कूरियर'],
    returns: ['वापसी', 'रिफंड', 'बदलना', 'रद्द'],
    payment: ['भुगतान', 'पैसे', 'पेमेंट'],
    pricing: ['कीमत', 'मूल्य', 'कितने', 'दाम'],
    product: ['बैग', 'उत्पाद', 'सुझाव', 'बैकपैक', 'रंग', 'आकार'],
    general: ['सहायता', 'मदद', 'संपर्क', 'इंसान', 'व्यक्ति', 'व्हाट्सएप'],
  },
  fr: {
    order: ['commande', 'suivi', 'suivre', 'colis'],
    delivery: ['livraison', 'livrer', 'expédition', 'transporteur'],
    returns: ['retour', 'remboursement', 'échange', 'annuler'],
    payment: ['paiement', 'payer', 'devise', 'transaction'],
    pricing: ['prix', 'coûte', 'combien'],
    product: ['sac', 'produit', 'conseil', 'collection', 'taille', 'couleur', 'matière'],
    general: ['conseiller', 'personne', 'aide', 'assistance', 'contact', 'whatsapp'],
  },
  de: {
    order: ['bestellung', 'verfolgen', 'sendungsverfolgung', 'paket'],
    delivery: ['versand', 'lieferung', 'liefern', 'kurier'],
    returns: ['rückgabe', 'rückerstattung', 'umtausch', 'stornieren'],
    payment: ['zahlung', 'bezahlen', 'währung', 'transaktion'],
    pricing: ['preis', 'kostet', 'wie viel', 'kosten'],
    product: ['tasche', 'produkt', 'empfehlung', 'rucksack', 'größe', 'farbe', 'material'],
    general: ['mitarbeiter', 'mensch', 'hilfe', 'support', 'kontakt', 'whatsapp'],
  },
  es: {
    order: ['pedido', 'seguimiento', 'rastrear', 'paquete'],
    delivery: ['envío', 'entrega', 'entregar', 'mensajería'],
    returns: ['devolución', 'reembolso', 'cambio', 'cancelar'],
    payment: ['pago', 'pagar', 'moneda', 'transacción'],
    pricing: ['precio', 'cuesta', 'cuánto', 'coste'],
    product: ['bolso', 'bolsa', 'producto', 'recomendación', 'mochila', 'talla', 'color', 'material'],
    general: ['agente', 'persona', 'ayuda', 'soporte', 'contacto', 'whatsapp'],
  },
  ar: {
    order: ['طلب', 'الطلب', 'تتبع', 'الشحنة'],
    delivery: ['توصيل', 'التوصيل', 'شحن', 'الشحن'],
    returns: ['إرجاع', 'استرداد', 'استبدال', 'إلغاء'],
    payment: ['دفع', 'العملة', 'معاملة'],
    pricing: ['سعر', 'السعر', 'كم سعر', 'بكم'],
    product: ['حقيبة', 'حقائب', 'منتج', 'اقتراح', 'مقاس', 'لون', 'جلد'],
    general: ['مساعدة', 'الدعم', 'تواصل', 'موظف', 'واتساب'],
  },
}

function classifyQuestion(question: string, language: string): CustomerQueryIntent {
  const normalized = question.toLocaleLowerCase(language)
  const localizedTerms = words[language] ?? words.en
  for (const intent of ['order', 'delivery', 'returns', 'payment', 'pricing', 'product', 'general'] as const) {
    const allTerms = [localizedTerms[intent], ...Object.values(words).map((localeTerms) => localeTerms[intent])]
    if (allTerms.some((terms) => terms.some((word) => normalized.includes(word)))) return intent
  }
  return 'general'
}

function replyForIntent(intent: CustomerQueryIntent, language: string): string {
  const replyKeys: Record<CustomerQueryIntent, string> = {
    product: 'chat.replyProduct',
    order: 'chat.replyOrder',
    delivery: 'chat.replyDelivery',
    returns: 'chat.replyReturns',
    payment: 'chat.replyPayment',
    pricing: 'chat.replyPricePending',
    general: 'chat.replyGeneral',
  }
  return t(replyKeys[intent], language)
}

function priceReply(question: string, products: CatalogProduct[], formatMoney: Props['formatMoney'], language: string): string {
  const normalized = question.toLocaleLowerCase()
  const product = products.find((candidate) =>
    normalized.includes(candidate.name.toLocaleLowerCase())
    || normalized.includes(candidate.slug.replaceAll('-', ' ')),
  ) ?? products.find((candidate) => candidate.name
    .toLocaleLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 4)
    .some((word) => normalized.includes(word)))

  if (!product || product.price === null) return t('chat.replyPricePending', language)
  return t('chat.replyPriceKnown', language)
    .replace('{name}', product.name)
    .replace('{price}', formatMoney(product.price / 100))
}

export default function CustomerAssistant({ products, formatMoney }: Props) {
  const { language } = useLocalization()
  const translate = (key: string) => t(key, language)
  const [open, setOpen] = useState(false)
  const [conversationId] = useState(() => crypto.randomUUID())
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [contactDetails, setContactDetails] = useState('')
  const [contactExpanded, setContactExpanded] = useState(false)
  const [sending, setSending] = useState(false)
  const [savedNotice, setSavedNotice] = useState('')
  const [saveError, setSaveError] = useState('')
  const endOfMessages = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    endOfMessages.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, open])

  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open])

  const sendQuestion = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    const question = draft.trim()
    if (!question || sending) return

    const intent = classifyQuestion(question, language)
    const reply = intent === 'pricing'
      ? priceReply(question, products, formatMoney, language)
      : replyForIntent(intent, language)
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: 'customer', text: question },
      { id: crypto.randomUUID(), role: 'assistant', text: reply },
    ])
    setDraft('')
    setSavedNotice('')
    setSaveError('')
    setSending(true)

    try {
      await submitCustomerQuery({
        conversation_id: conversationId,
        customer_name: customerName,
        contact_details: contactDetails,
        question,
        assistant_reply: reply,
        intent,
        language,
        page_path: window.location.pathname,
      })
      setSavedNotice(translate('chat.messageSaved'))
    } catch (error) {
      console.error('Customer question could not be forwarded.', error)
      setSaveError(translate('chat.messageFailed'))
    } finally {
      setSending(false)
    }
  }

  const onInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void sendQuestion()
    }
  }

  const lastQuestion = [...messages].reverse().find((message) => message.role === 'customer')?.text
  const whatsAppMessage = `${translate('chat.title')}: ${lastQuestion || translate('chat.welcome')}`
  const conversationMessages: Message[] = [
    { id: 'welcome', role: 'assistant', text: translate('chat.welcome') },
    ...messages,
  ]

  return <div className="customer-assistant" dir={language === 'ar' ? 'rtl' : 'ltr'}>
    {open && <section className="assistant-panel" dir={language === 'ar' ? 'rtl' : 'ltr'} role="dialog" aria-labelledby="assistant-title">
      <header className="assistant-header">
        <span className="assistant-avatar" aria-hidden="true"><Sparkles size={20} /></span>
        <div><h2 id="assistant-title">{translate('chat.title')}</h2><p><span className="assistant-online-dot" />{translate('chat.status')}</p></div>
        <button className="assistant-close" type="button" aria-label={translate('chat.close')} onClick={() => setOpen(false)}><X size={21} /></button>
      </header>

      <div className="assistant-messages" role="log" aria-live="polite">
        {conversationMessages.map((message) => <div className={`assistant-message ${message.role}`} key={message.id}><p>{message.text}</p></div>)}
        <div ref={endOfMessages} />
      </div>

      {messages.length === 0 && <div className="assistant-prompts" aria-label={translate('chat.title')}>
        {['quickProducts', 'quickOrder', 'quickDelivery', 'quickReturns'].map((key) => (
          <button type="button" key={key} onClick={() => { setDraft(translate(`chat.${key}`)); inputRef.current?.focus() }}>{translate(`chat.${key}`)}</button>
        ))}
      </div>}

      <div className="assistant-compose">
        <details className="assistant-contact" open={contactExpanded} onToggle={(event) => setContactExpanded(event.currentTarget.open)}>
          <summary>{translate('chat.contactToggle')}</summary>
          <div className="assistant-contact-fields">
            <input maxLength={120} value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder={translate('chat.nameLabel')} aria-label={translate('chat.nameLabel')} />
            <input maxLength={254} value={contactDetails} onChange={(event) => setContactDetails(event.target.value)} placeholder={translate('chat.contactLabel')} aria-label={translate('chat.contactLabel')} />
          </div>
        </details>
        <p className="assistant-data-notice">{translate('chat.dataNotice')}</p>
        {savedNotice && <p className="assistant-feedback" role="status">{savedNotice}</p>}
        {saveError && <p className="assistant-feedback is-error" role="alert">{saveError}</p>}
        <form className="assistant-input-form" onSubmit={(event) => { void sendQuestion(event) }}>
          <textarea ref={inputRef} rows={2} maxLength={1000} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={onInputKeyDown} placeholder={translate('chat.placeholder')} aria-label={translate('chat.placeholder')} />
          <button type="submit" disabled={!draft.trim() || sending} aria-label={translate('chat.send')}><Send size={17} /></button>
        </form>
        <div className="assistant-whatsapp-row">
          <a href={supportWhatsAppUrl(whatsAppMessage)} target="_blank" rel="noreferrer"><MessageCircle size={15} />{translate('chat.whatsapp')}</a>
          <span>{translate('chat.whatsappNotice')}</span>
        </div>
      </div>
    </section>}

    <div className="assistant-launchers">
      <button className={`assistant-launcher${open ? ' is-hidden' : ''}`} type="button" aria-label={translate('chat.open')} aria-expanded={open} onClick={() => setOpen(true)}>
        <span className="assistant-launcher-avatar" aria-hidden="true"><Sparkles size={16} /></span>
        <span className="assistant-launcher-copy"><small>{translate('chat.helpPrompt')}</small><strong>{translate('chat.concierge')}</strong></span>
      </button>
      <a className="assistant-whatsapp-launcher" href={supportWhatsAppUrl(whatsAppMessage)} target="_blank" rel="noreferrer" aria-label={translate('chat.whatsapp')}>
        <MessageCircle size={27} aria-hidden="true" />
        <Phone size={12} aria-hidden="true" />
      </a>
    </div>
  </div>
}
