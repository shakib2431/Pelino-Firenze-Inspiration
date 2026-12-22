import {
  ApiError,
  createServiceClient,
  errorResponse,
  getOptionalUser,
  jsonResponse,
  normalizePhone,
  preflightResponse,
  rejectDisallowedOrigin,
} from '../_shared/http.ts'

Deno.serve(async (request) => {
  const originError = rejectDisallowedOrigin(request)
  if (originError) return originError
  if (request.method === 'OPTIONS') return preflightResponse(request)
  if (request.method !== 'POST') {
    return jsonResponse(request, { error: 'Method not allowed.' }, 405)
  }

  try {
    const user = await getOptionalUser(request)
    if (!user || !user.phone || !user.phone_confirmed_at) {
      throw new ApiError(401, 'Verify your mobile number before retrieving saved details.')
    }

    const phone = normalizePhone(user.phone)
    const serviceClient = createServiceClient()
    const { data: customer, error: customerError } = await serviceClient
      .from('customers')
      .select('id, auth_user_id, full_name, email')
      .eq('phone_e164', phone)
      .maybeSingle()

    if (customerError) {
      console.error('Could not look up the verified customer.', customerError)
      throw new ApiError(500, 'Saved delivery details could not be loaded.')
    }

    if (!customer) {
      return jsonResponse(request, { customer: null, addresses: [] })
    }

    if (customer.auth_user_id && customer.auth_user_id !== user.id) {
      throw new ApiError(409, 'This mobile number is already linked to another account.')
    }

    if (!customer.auth_user_id) {
      const { data: linkedCustomer, error: linkError } = await serviceClient
        .from('customers')
        .update({ auth_user_id: user.id, updated_at: new Date().toISOString() })
        .eq('id', customer.id)
        .is('auth_user_id', null)
        .select('id, auth_user_id, full_name, email')
        .maybeSingle()

      if (linkError) {
        console.error('Could not link the verified customer.', linkError)
        throw new ApiError(500, 'Saved delivery details could not be loaded.')
      }

      if (linkedCustomer) {
        Object.assign(customer, linkedCustomer)
      } else {
        const { data: currentCustomer, error: refreshError } = await serviceClient
          .from('customers')
          .select('id, auth_user_id, full_name, email')
          .eq('id', customer.id)
          .maybeSingle()

        if (refreshError) {
          console.error('Could not confirm the verified customer link.', refreshError)
          throw new ApiError(500, 'Saved delivery details could not be loaded.')
        }
        if (!currentCustomer || currentCustomer.auth_user_id !== user.id) {
          throw new ApiError(409, 'This mobile number is already linked to another account.')
        }
        Object.assign(customer, currentCustomer)
      }
    }

    const { data: addresses, error: addressError } = await serviceClient
      .from('addresses')
      .select('id, recipient_name, line1, line2, city, state, postal_code, country_code, is_default')
      .eq('customer_id', customer.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })

    if (addressError) {
      console.error('Could not load the customer addresses.', addressError)
      throw new ApiError(500, 'Saved delivery details could not be loaded.')
    }

    return jsonResponse(request, {
      customer: {
        fullName: customer.full_name,
        email: customer.email,
        phone,
      },
      addresses: addresses.map((address) => ({
        id: address.id,
        recipientName: address.recipient_name,
        line1: address.line1,
        line2: address.line2,
        city: address.city,
        state: address.state,
        postalCode: address.postal_code,
        countryCode: address.country_code,
        isDefault: address.is_default,
      })),
    })
  } catch (error) {
    return errorResponse(request, error, 'Customer lookup failed.')
  }
})
