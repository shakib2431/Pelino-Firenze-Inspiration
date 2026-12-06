export type OrderSubmission = {
  email: string
  phone: string
  fullName: string
  address: string
  city: string
  state: string
  pinCode: string
}

export interface CheckoutProvider {
  submitOrder(order: OrderSubmission): Promise<{ orderId: string }>
}

export interface PaymentProvider {
  beginPayment(orderId: string): Promise<{ redirectUrl: string }>
}

export interface ShippingProvider {
  quote(pinCode: string): Promise<{ amount: number; estimatedDelivery: string }>
}

export interface CustomerAuthProvider {
  signIn(email: string, password: string): Promise<{ customerId: string }>
  register(email: string, password: string, fullName: string): Promise<{ customerId: string }>
  requestPasswordReset(email: string): Promise<void>
  signOut(): Promise<void>
}

export class CheckoutUnavailableError extends Error {
  constructor() {
    super('Order placement is unavailable until a secure order backend is configured.')
    this.name = 'CheckoutUnavailableError'
  }
}

export const checkoutProvider: CheckoutProvider | null = null

export async function submitOrder(order: OrderSubmission) {
  if (!checkoutProvider) throw new CheckoutUnavailableError()
  return checkoutProvider.submitOrder(order)
}
