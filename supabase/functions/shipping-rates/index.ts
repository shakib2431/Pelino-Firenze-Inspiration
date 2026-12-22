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
  sha256,
} from '../_shared/http.ts'
import {
  getShippingProvider,
  ShippingIntegrationUnavailableError,
  type ShippingProviderName,
  type ShippingQuoteInput,
} from '../_shared/shipping.ts'

const providerNames: ShippingProviderName[] = ['shipglobal', 'shipexpress']

Deno.serve(async (request) => {
  const originError = rejectDisallowedOrigin(request)
  if (originError) return originError
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') {
    return jsonResponse(request, { error: 'Method not allowed.' }, 405)
  }

  try {
    let body: Record<string, unknown>
    try {
      body = requireRecord(await request.json(), 'Invalid shipping quote request.')
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(400, 'Invalid shipping quote request.')
    }

    const sessionId = requireText(body.sessionId, 'checkout session', 36, 36)
    const sessionToken = requireText(body.sessionToken, 'checkout session', 64, 64)
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)
      || !/^[a-f0-9]{64}$/.test(sessionToken)) {
      throw new ApiError(401, 'Your checkout session is invalid. Please start checkout again.')
    }

    const address = requireRecord(body.address, 'Enter a delivery address.')
    const countryCode = requireText(body.countryCode, 'country', 2, 2).toUpperCase()
    const currency = requireText(body.currency, 'currency', 3, 3).toUpperCase()
    const postalCode = typeof address.postalCode === 'string' ? address.postalCode.trim() : ''
    const savedAddressId = body.savedAddressId === null
      ? null
      : requireText(body.savedAddressId, 'saved address', 36, 36)
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 20) {
      throw new ApiError(400, 'Your bag must contain between 1 and 20 different items.')
    }
    const items = body.items.map((entry) => {
      const item = requireRecord(entry, 'One of the shopping bag items is invalid.')
      const productSlug = requireText(item.productId, 'product', 1, 100)
      const color = requireText(item.color, 'colour', 1, 60)
      const size = requireText(item.size, 'size', 1, 60)
      const quantity = item.quantity
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(productSlug)
        || !Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > 20) {
        throw new ApiError(400, 'One of the selected products or quantities is invalid.')
      }
      return { productSlug, color, size, quantity: quantity as number }
    })
    if (items.reduce((sum, item) => sum + item.quantity, 0) > 50) {
      throw new ApiError(400, 'Your bag exceeds the maximum quantity allowed for one order.')
    }
    if (!/^[A-Z]{2}$/.test(countryCode) || !/^[A-Z]{3}$/.test(currency)) {
      throw new ApiError(400, 'Choose a valid destination country and currency.')
    }
    if (postalCode.length > 32 || (countryCode !== 'AE' && postalCode.length === 0)) {
      throw new ApiError(400, 'Enter a valid destination postal code.')
    }

    const serviceClient = createServiceClient()
    const tokenHash = await sha256(sessionToken)
    const { data: session, error: sessionError } = await serviceClient
      .from('checkout_sessions')
      .select('id,status,expires_at,flow')
      .eq('id', sessionId)
      .eq('token_hash', tokenHash)
      .maybeSingle()

    if (sessionError) {
      console.error('Shipping quote checkout-session lookup failed.', sessionError)
      throw new ApiError(500, 'Your checkout session could not be verified.')
    }
    if (!session || session.status !== 'active' || Date.parse(session.expires_at) <= Date.now()) {
      throw new ApiError(409, 'Your checkout session expired. Please start checkout again.')
    }

    if (savedAddressId) {
      if (session.flow !== 'magic') {
        throw new ApiError(401, 'Verify your mobile number before using a saved address.')
      }
      const user = await getOptionalUser(request)
      if (!user || !user.phone_confirmed_at) {
        throw new ApiError(401, 'Verify your mobile number before using a saved address.')
      }
      const { data: customer, error: customerError } = await serviceClient
        .from('customers')
        .select('id')
        .eq('auth_user_id', user.id)
        .maybeSingle()
      if (customerError) {
        console.error('Saved shipping address customer lookup failed.', customerError)
        throw new ApiError(500, 'The saved delivery address could not be verified.')
      }
      if (!customer) throw new ApiError(403, 'The saved delivery address does not belong to this account.')

      const { data: savedAddress, error: addressError } = await serviceClient
        .from('addresses')
        .select('country_code,postal_code')
        .eq('id', savedAddressId)
        .eq('customer_id', customer.id)
        .maybeSingle()
      if (addressError) {
        console.error('Saved shipping address lookup failed.', addressError)
        throw new ApiError(500, 'The saved delivery address could not be verified.')
      }
      if (!savedAddress || savedAddress.country_code !== countryCode || savedAddress.postal_code !== postalCode) {
        throw new ApiError(400, 'The destination does not match the selected saved address.')
      }
    } else {
      requireText(address.line1, 'street address', 4, 200)
      requireText(address.city, 'city', 2, 80)
      if (countryCode !== 'AE') requireText(address.state, 'state or region', 1, 80)
    }

    const { data: countrySettings, error: countryError } = await serviceClient
      .from('country_currency_settings')
      .select('country_code')
      .eq('country_code', countryCode)
      .eq('currency', currency)
      .eq('checkout_enabled', true)
      .maybeSingle()
    if (countryError) {
      console.error('Shipping quote country configuration lookup failed.', countryError)
      throw new ApiError(500, 'Shipping availability could not be checked.')
    }
    if (!countrySettings) {
      throw new ApiError(503, 'Checkout is not enabled for this country and currency yet.')
    }

    const { data: configuredProviders, error: providerError } = await serviceClient
      .from('shipping_provider_settings')
      .select('provider')
      .eq('enabled', true)
      .eq(countryCode === 'IN' ? 'supports_domestic' : 'supports_international', true)
    if (providerError) {
      console.error('Shipping provider configuration lookup failed.', providerError)
      throw new ApiError(500, 'Shipping availability could not be checked.')
    }

    const enabled = new Set((configuredProviders || []).map((entry) => entry.provider))
    if (enabled.size === 0) {
      throw new ApiError(503, 'No shipping provider is available for this destination. Official carrier API access is required before checkout can continue.')
    }

    const slugs = [...new Set(items.map((item) => item.productSlug))]
    const { data: products, error: productError } = await serviceClient
      .from('products')
      .select('slug,name,weight_grams,package_length_mm,package_width_mm,package_height_mm,hs_code,country_of_origin,price_paise,product_prices(amount_minor,currency)')
      .in('slug', slugs)
      .eq('is_published', true)
    if (productError) {
      console.error('Shipping package product lookup failed.', productError)
      throw new ApiError(500, 'Package and customs information could not be loaded.')
    }

    const productBySlug = new Map((products || []).map((product) => [product.slug, product]))
    const packages: ShippingQuoteInput['packages'] = []
    const customsItems: ShippingQuoteInput['customsItems'] = []
    for (const item of items) {
      const product = productBySlug.get(item.productSlug)
      if (!product) throw new ApiError(409, 'One of the selected products is no longer available.')
      if (!Number.isInteger(product.weight_grams) || product.weight_grams < 1
        || !Number.isInteger(product.package_length_mm) || product.package_length_mm < 1
        || !Number.isInteger(product.package_width_mm) || product.package_width_mm < 1
        || !Number.isInteger(product.package_height_mm) || product.package_height_mm < 1) {
        throw new ApiError(503, 'Verified product package weight and dimensions must be configured before rates can be requested.')
      }
      const declaredValueMinor = currency === 'INR'
        ? Number(product.price_paise)
        : Number(product.product_prices?.find((price: { currency: string }) => price.currency === currency)?.amount_minor)
      if (!Number.isSafeInteger(declaredValueMinor) || declaredValueMinor < 1) {
        throw new ApiError(503, `A verified ${currency} product price is required before rates can be requested.`)
      }
      if (countryCode !== 'IN' && (!product.hs_code || !product.country_of_origin)) {
        throw new ApiError(503, 'Product HS codes and countries of origin must be configured for international customs.')
      }
      for (let count = 0; count < item.quantity; count += 1) {
        packages.push({
          weightGrams: product.weight_grams,
          lengthMm: product.package_length_mm,
          widthMm: product.package_width_mm,
          heightMm: product.package_height_mm,
        })
        customsItems.push({
          description: product.name,
          quantity: 1,
          hsCode: product.hs_code,
          countryOfOrigin: product.country_of_origin,
          declaredValueMinor,
          currency,
        })
      }
    }

    for (const provider of providerNames) {
      if (!enabled.has(provider)) continue
      try {
        const rates = await getShippingProvider(provider).quote({
          destinationCountryCode: countryCode,
          postalCode,
          packages,
          customsItems,
        })
        if (rates.length > 0) {
          for (const rate of rates) {
            if (
              typeof rate.providerQuoteId !== 'string'
              || !rate.providerQuoteId
              || typeof rate.serviceCode !== 'string'
              || !rate.serviceCode
              || typeof rate.serviceName !== 'string'
              || !rate.serviceName
              || rate.currency !== currency
              || !Number.isSafeInteger(rate.amountMinor)
              || rate.amountMinor < 0
              || !Number.isSafeInteger(rate.taxAmountMinor)
              || rate.taxAmountMinor < 0
              || !Number.isFinite(Date.parse(rate.expiresAt))
            ) {
              throw new ApiError(502, 'The shipping provider returned an invalid rate.')
            }
          }

          const rate = rates[0]
          const expiresAt = new Date(rate.expiresAt).toISOString()
          const { data: quote, error: quoteError } = await serviceClient
            .from('checkout_shipping_quotes')
            .insert({
              checkout_session_id: sessionId,
              provider,
              provider_quote_id: rate.providerQuoteId,
              service_code: rate.serviceCode,
              service_name: rate.serviceName,
              destination_country_code: countryCode,
              currency,
              shipping_amount_minor: rate.amountMinor,
              tax_amount_minor: rate.taxAmountMinor,
              estimated_days_min: rate.estimatedDaysMin,
              estimated_days_max: rate.estimatedDaysMax,
              expires_at: expiresAt,
            })
            .select('id')
            .single()
          if (quoteError || !quote) {
            console.error('Shipping quote could not be persisted.', quoteError)
            throw new ApiError(500, 'The shipping quote could not be saved. Please retry.')
          }
          return jsonResponse(request, {
            id: quote.id,
            currency,
            shippingAmountMinor: rate.amountMinor,
            taxAmountMinor: rate.taxAmountMinor,
          })
        }
      } catch (error) {
        if (error instanceof ShippingIntegrationUnavailableError) {
          console.error(error.message)
          throw new ApiError(503, error.message)
        }
        throw error
      }
    }

    throw new ApiError(503, 'No shipping provider is available for this destination. Official carrier API access is required before checkout can continue.')
  } catch (error) {
    return errorResponse(request, error, 'Shipping quote request failed.')
  }
})
