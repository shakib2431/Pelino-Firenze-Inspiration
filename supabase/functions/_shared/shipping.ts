export type ShippingProviderName = 'shipglobal' | 'shipexpress'

export type ShippingPackage = {
  weightGrams: number
  lengthMm: number
  widthMm: number
  heightMm: number
}

export type ShippingQuoteInput = {
  destinationCountryCode: string
  postalCode: string
  packages: ShippingPackage[]
  customsItems: {
    description: string
    quantity: number
    hsCode: string | null
    countryOfOrigin: string | null
    declaredValueMinor: number
    currency: string
  }[]
}

export type ShippingRate = {
  providerQuoteId: string
  serviceCode: string
  serviceName: string
  currency: string
  amountMinor: number
  taxAmountMinor: number
  estimatedDaysMin: number | null
  estimatedDaysMax: number | null
  expiresAt: string
}

export type ShipmentBookingInput = {
  orderId: string
  destination: Record<string, string>
  packages: ShippingPackage[]
  customsItems: ShippingQuoteInput['customsItems']
  serviceCode: string
}

export type ShipmentBooking = {
  providerShipmentId: string
  trackingNumber: string | null
  trackingUrl: string | null
  labelUrl: string | null
  providerData: Record<string, unknown>
}

export type ShipmentTracking = {
  status: string
  events: { status: string; occurredAt: string; description: string }[]
}

export interface ShippingProvider {
  quote(input: ShippingQuoteInput): Promise<ShippingRate[]>
  book(input: ShipmentBookingInput): Promise<ShipmentBooking>
  track(providerShipmentId: string): Promise<ShipmentTracking>
}

export class ShippingIntegrationUnavailableError extends Error {
  constructor(provider: ShippingProviderName, operation: string) {
    super(`${provider} ${operation} is unavailable until official API documentation and account access are configured.`)
    this.name = 'ShippingIntegrationUnavailableError'
  }
}

function unavailable(provider: ShippingProviderName): ShippingProvider {
  return {
    async quote() {
      throw new ShippingIntegrationUnavailableError(provider, 'rate quoting')
    },
    async book() {
      throw new ShippingIntegrationUnavailableError(provider, 'shipment booking')
    },
    async track() {
      throw new ShippingIntegrationUnavailableError(provider, 'tracking')
    },
  }
}

const providers: Record<ShippingProviderName, ShippingProvider> = {
  shipglobal: unavailable('shipglobal'),
  shipexpress: unavailable('shipexpress'),
}

export function getShippingProvider(provider: ShippingProviderName): ShippingProvider {
  return providers[provider]
}
