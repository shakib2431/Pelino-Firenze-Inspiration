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
import {
  getShippingProvider,
  ShippingIntegrationUnavailableError,
  type ShippingProviderName,
  type ShipmentBookingInput,
} from '../_shared/shipping.ts'

const providerNames: ShippingProviderName[] = ['shipglobal', 'shipexpress']

function trackingStatus(status: string): 'pending' | 'booked' | 'picked_up' | 'in_transit' | 'delivered' | 'exception' | 'cancelled' {
  const normalized = status.toLowerCase()
  if (normalized.includes('deliver')) return 'delivered'
  if (normalized.includes('cancel') || normalized.includes('return')) return 'cancelled'
  if (normalized.includes('exception') || normalized.includes('fail') || normalized.includes('hold')) return 'exception'
  if (normalized.includes('transit') || normalized.includes('depart') || normalized.includes('arrive')) return 'in_transit'
  if (normalized.includes('pick')) return 'picked_up'
  if (normalized.includes('book') || normalized.includes('label') || normalized.includes('manifest')) return 'booked'
  return 'pending'
}

Deno.serve(async (request) => {
  const originError = rejectDisallowedOrigin(request)
  if (originError) return originError
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') return jsonResponse(request, { error: 'Method not allowed.' }, 405)

  try {
    const user = await getOptionalUser(request)
    if (!user || user.email?.toLowerCase() !== 'khanshakib0000@gmail.com' || !user.email_confirmed_at) {
      throw new ApiError(403, 'Only the verified store administrator can manage shipments.')
    }

    const body = requireRecord(await request.json(), 'Invalid shipment operation request.')
    const action = requireText(body.action, 'shipment action', 3, 6).toLowerCase()
    const orderNumber = requireText(body.orderNumber, 'order number', 5, 40)
    if (action !== 'book' && action !== 'track') {
      throw new ApiError(400, 'Choose shipment booking or tracking.')
    }

    const serviceClient = createServiceClient()
    const { data: order, error: orderError } = await serviceClient
      .from('orders')
      .select('id,order_number,shipping_provider,shipping_address,currency,shipping_amount_minor')
      .eq('order_number', orderNumber)
      .maybeSingle()
    if (orderError) {
      console.error('Shipment order lookup failed.', orderError)
      throw new ApiError(500, 'The order could not be loaded.')
    }
    if (!order) throw new ApiError(404, 'The order could not be found.')
    if (!providerNames.includes(order.shipping_provider as ShippingProviderName)) {
      throw new ApiError(409, 'This order does not have a supported shipping provider.')
    }

    const provider = order.shipping_provider as ShippingProviderName
    const { data: providerSetting, error: providerError } = await serviceClient
      .from('shipping_provider_settings')
      .select('enabled')
      .eq('provider', provider)
      .maybeSingle()
    if (providerError) {
      console.error('Shipment provider settings lookup failed.', providerError)
      throw new ApiError(500, 'Shipping provider settings could not be checked.')
    }
    if (!providerSetting?.enabled) {
      throw new ApiError(503, 'This shipping provider is not enabled for this deployment.')
    }

    const { data: shipment, error: shipmentError } = await serviceClient
      .from('order_shipments')
      .select('id,provider_shipment_id,status,tracking_number,tracking_url,label_url')
      .eq('order_id', order.id)
      .eq('provider', provider)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (shipmentError) {
      console.error('Shipment lookup failed.', shipmentError)
      throw new ApiError(500, 'The shipment could not be loaded.')
    }

    if (action === 'track') {
      if (!shipment?.provider_shipment_id) {
        throw new ApiError(409, 'The shipment has not been booked with the provider yet.')
      }
      try {
        const tracking = await getShippingProvider(provider).track(shipment.provider_shipment_id)
        const status = trackingStatus(tracking.status)
        const { error: updateError } = await serviceClient
          .from('order_shipments')
          .update({ status, updated_at: new Date().toISOString(), provider_data: { tracking } })
          .eq('id', shipment.id)
        if (updateError) throw updateError

        const { error: orderUpdateError } = await serviceClient
          .from('orders')
          .update({ shipping_status: status === 'delivered' ? 'delivered' : status === 'cancelled' ? 'cancelled' : status === 'exception' ? 'exception' : 'in_transit' })
          .eq('id', order.id)
        if (orderUpdateError) throw orderUpdateError

        return jsonResponse(request, { orderNumber, status, events: tracking.events })
      } catch (error) {
        if (error instanceof ShippingIntegrationUnavailableError) {
          throw new ApiError(503, error.message)
        }
        throw error
      }
    }

    if (shipment?.provider_shipment_id) {
      return jsonResponse(request, {
        orderNumber,
        provider,
        providerShipmentId: shipment.provider_shipment_id,
        trackingNumber: shipment.tracking_number,
        trackingUrl: shipment.tracking_url,
        labelUrl: shipment.label_url,
        status: shipment.status,
        duplicate: true,
      })
    }

    const { data: quote, error: quoteError } = await serviceClient
      .from('checkout_shipping_quotes')
      .select('provider_quote_id,service_code,destination_country_code')
      .eq('order_id', order.id)
      .eq('provider', provider)
      .eq('status', 'selected')
      .maybeSingle()
    if (quoteError) {
      console.error('Shipment quote lookup failed.', quoteError)
      throw new ApiError(500, 'The selected shipping quote could not be loaded.')
    }
    if (!quote) throw new ApiError(409, 'The order has no selected shipping quote.')

    const { data: packages, error: packagesError } = await serviceClient
      .from('order_packages')
      .select('weight_grams,length_mm,width_mm,height_mm')
      .eq('order_id', order.id)
    if (packagesError) {
      console.error('Shipment package lookup failed.', packagesError)
      throw new ApiError(500, 'The shipment packages could not be loaded.')
    }
    const { data: itemRows, error: itemsError } = await serviceClient
      .from('order_items')
      .select('product_name,quantity,weight_grams,package_length_mm,package_width_mm,package_height_mm,hs_code,country_of_origin,line_total_paise')
      .eq('order_id', order.id)
    if (itemsError) {
      console.error('Shipment customs lookup failed.', itemsError)
      throw new ApiError(500, 'The shipment customs details could not be loaded.')
    }
    if (!itemRows?.length) throw new ApiError(409, 'The order has no shipment items.')

    let packageRows = packages || []
    if (!packageRows.length) {
      packageRows = (itemRows || []).flatMap((item) => {
        if (
          !Number.isInteger(item.weight_grams) || item.weight_grams < 1
          || !Number.isInteger(item.package_length_mm) || item.package_length_mm < 1
          || !Number.isInteger(item.package_width_mm) || item.package_width_mm < 1
          || !Number.isInteger(item.package_height_mm) || item.package_height_mm < 1
        ) {
          return []
        }
        return Array.from({ length: item.quantity }, () => ({
          weight_grams: item.weight_grams,
          length_mm: item.package_length_mm,
          width_mm: item.package_width_mm,
          height_mm: item.package_height_mm,
        }))
      })
    }
    if (!packageRows.length) {
      throw new ApiError(409, 'The order has no verified shipment package dimensions.')
    }

    const customsItems = (itemRows || []).map((item) => ({
      description: item.product_name,
      quantity: item.quantity,
      hsCode: item.hs_code,
      countryOfOrigin: item.country_of_origin,
      declaredValueMinor: item.line_total_paise,
      currency: order.currency,
    }))

    const input: ShipmentBookingInput = {
      orderId: order.id,
      destination: order.shipping_address,
      packages: packageRows.map((item) => ({
        weightGrams: item.weight_grams,
        lengthMm: item.length_mm,
        widthMm: item.width_mm,
        heightMm: item.height_mm,
      })),
      customsItems,
      serviceCode: quote.service_code,
    }

    try {
      const booked = await getShippingProvider(provider).book(input)
      if (!booked.providerShipmentId) {
        throw new ApiError(502, 'The shipping provider returned an invalid booking.')
      }
      const { data: created, error: createError } = await serviceClient
        .from('order_shipments')
        .insert({
          order_id: order.id,
          provider,
          provider_shipment_id: booked.providerShipmentId,
          status: 'booked',
          tracking_number: booked.trackingNumber,
          tracking_url: booked.trackingUrl,
          label_url: booked.labelUrl,
          currency: order.currency,
          shipping_amount_minor: order.shipping_amount_minor,
          customs_data: { providerQuoteId: quote.provider_quote_id, items: customsItems },
          provider_data: booked.providerData,
        })
        .select('id')
        .single()
      if (createError || !created) {
        console.error('Shipment booking could not be persisted.', createError)
        throw new ApiError(500, 'The shipment was created but could not be saved. Check the provider dashboard.')
      }
      await serviceClient
        .from('orders')
        .update({
          shipping_status: 'booked',
          shipping_provider: provider,
          tracking_number: booked.trackingNumber,
          tracking_url: booked.trackingUrl,
        })
        .eq('id', order.id)

      return jsonResponse(request, {
        orderNumber,
        provider,
        providerShipmentId: booked.providerShipmentId,
        trackingNumber: booked.trackingNumber,
        trackingUrl: booked.trackingUrl,
        labelUrl: booked.labelUrl,
        status: 'booked',
      })
    } catch (error) {
      if (error instanceof ShippingIntegrationUnavailableError) {
        throw new ApiError(503, error.message)
      }
      throw error
    }
  } catch (error) {
    return errorResponse(request, error, 'Shipment operation failed.')
  }
})
