import { supabase } from './supabase'
import type { SupportedLanguage } from './localization'

export type CustomerQueryIntent = 'product' | 'pricing' | 'order' | 'delivery' | 'returns' | 'payment' | 'general'
export type CustomerQueryStatus = 'new' | 'in_progress' | 'resolved'

export type CustomerQuery = {
  id: string
  conversation_id: string
  customer_name: string | null
  contact_details: string | null
  question: string
  assistant_reply: string
  intent: CustomerQueryIntent
  language: SupportedLanguage
  page_path: string
  status: CustomerQueryStatus
  created_at: string
}

export type NewCustomerQuery = Omit<CustomerQuery, 'id' | 'status' | 'created_at'>

export const SUPPORT_WHATSAPP_NUMBER = '917980074936'

export function supportWhatsAppUrl(message: string): string {
  return `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`
}

export async function submitCustomerQuery(query: NewCustomerQuery): Promise<void> {
  if (!supabase) throw new Error('Customer support is not configured.')

  const { error } = await supabase.from('customer_queries').insert({
    ...query,
    customer_name: query.customer_name?.trim() || null,
    contact_details: query.contact_details?.trim() || null,
    page_path: query.page_path.slice(0, 200) || '/',
  })

  if (error) throw new Error(`Your message could not be forwarded to support: ${error.message}`)
}
