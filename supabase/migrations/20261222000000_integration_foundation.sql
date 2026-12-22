alter table public.orders
  add column payment_method text not null default 'legacy'
    check (payment_method in ('legacy', 'razorpay', 'cod')),
  add column razorpay_order_id text unique,
  add column razorpay_payment_id text unique,
  add column refunded_amount_minor bigint not null default 0
    check (refunded_amount_minor >= 0 and refunded_amount_minor <= subtotal_paise),
  add column refund_status text not null default 'none'
    check (refund_status in ('none', 'pending', 'partially_refunded', 'refunded', 'failed')),
  add column shipping_status text not null default 'unfulfilled'
    check (shipping_status in ('unfulfilled', 'quoted', 'booked', 'in_transit', 'delivered', 'exception', 'cancelled')),
  add column shipping_provider text,
  add column tracking_number text,
  add column tracking_url text,
  add column whatsapp_opt_in boolean not null default false,
  add column shipping_amount_minor bigint,
  add column tax_amount_minor bigint not null default 0 check (tax_amount_minor >= 0),
  add column total_amount_minor bigint;

alter table public.orders
  drop constraint if exists orders_currency_check;

alter table public.orders
  drop constraint if exists orders_refunded_amount_minor_check,
  add constraint orders_refunded_amount_minor_check
    check (refunded_amount_minor >= 0
      and refunded_amount_minor <= coalesce(total_amount_minor, subtotal_paise));

alter table public.orders
  drop constraint if exists orders_payment_status_check;

alter table public.orders
  add constraint orders_payment_status_check
    check (payment_status in ('not_collected', 'pending', 'failed', 'paid', 'partially_refunded', 'refunded'));

alter table public.addresses
  drop constraint if exists addresses_country_code_check,
  drop constraint if exists addresses_postal_code_check,
  add constraint addresses_country_code_check check (country_code ~ '^[A-Z]{2}$'),
  add constraint addresses_postal_code_check check (length(btrim(postal_code)) between 0 and 32);
alter table public.addresses alter column state drop not null;

alter table public.products
  add column weight_grams integer check (weight_grams is null or weight_grams > 0),
  add column package_length_mm integer check (package_length_mm is null or package_length_mm > 0),
  add column package_width_mm integer check (package_width_mm is null or package_width_mm > 0),
  add column package_height_mm integer check (package_height_mm is null or package_height_mm > 0),
  add column hs_code text,
  add column country_of_origin text
    check (country_of_origin is null or country_of_origin ~ '^[A-Z]{2}$');

alter table public.order_items
  add column weight_grams integer check (weight_grams is null or weight_grams > 0),
  add column package_length_mm integer check (package_length_mm is null or package_length_mm > 0),
  add column package_width_mm integer check (package_width_mm is null or package_width_mm > 0),
  add column package_height_mm integer check (package_height_mm is null or package_height_mm > 0),
  add column hs_code text,
  add column country_of_origin text
    check (country_of_origin is null or country_of_origin ~ '^[A-Z]{2}$');

create table public.product_prices (
  product_id uuid not null references public.products(id) on delete cascade,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  amount_minor bigint not null check (amount_minor > 0),
  updated_at timestamptz not null default now(),
  primary key (product_id, currency)
);

create table public.country_currency_settings (
  country_code text primary key check (country_code ~ '^[A-Z]{2}$'),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  checkout_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.country_currency_settings (country_code, currency, checkout_enabled)
values
  ('IN', 'INR', true),
  ('US', 'USD', false),
  ('GB', 'GBP', false),
  ('AE', 'AED', false),
  ('FR', 'EUR', false),
  ('DE', 'EUR', false),
  ('ES', 'EUR', false),
  ('IT', 'EUR', false),
  ('CA', 'CAD', false),
  ('AU', 'AUD', false),
  ('SG', 'SGD', false),
  ('JP', 'JPY', false)
on conflict (country_code) do nothing;

create table public.currency_exchange_rates (
  base_currency text not null check (base_currency ~ '^[A-Z]{3}$'),
  quote_currency text not null check (quote_currency ~ '^[A-Z]{3}$'),
  rate numeric(20, 10) not null check (rate > 0),
  source text not null,
  updated_at timestamptz not null default now(),
  primary key (base_currency, quote_currency),
  check (base_currency <> quote_currency)
);

create table public.shipping_provider_settings (
  provider text primary key check (provider in ('shipglobal', 'shipexpress')),
  enabled boolean not null default false,
  supports_domestic boolean not null default false,
  supports_international boolean not null default false,
  public_config jsonb not null default '{}'::jsonb
    check (jsonb_typeof(public_config) = 'object'),
  updated_at timestamptz not null default now()
);

insert into public.shipping_provider_settings (provider, supports_domestic, supports_international)
values ('shipglobal', false, true), ('shipexpress', true, false)
on conflict (provider) do nothing;

create table public.shipping_quotes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null check (provider in ('shipglobal', 'shipexpress')),
  service_code text not null,
  service_name text not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  amount_minor bigint not null check (amount_minor >= 0),
  estimated_days_min integer check (estimated_days_min is null or estimated_days_min > 0),
  estimated_days_max integer check (estimated_days_max is null or estimated_days_max >= estimated_days_min),
  expires_at timestamptz,
  provider_quote_id text,
  created_at timestamptz not null default now()
);

create index shipping_quotes_order_idx on public.shipping_quotes(order_id, created_at desc);

create table public.checkout_shipping_quotes (
  id uuid primary key default gen_random_uuid(),
  checkout_session_id uuid not null references public.checkout_sessions(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  provider text not null check (provider in ('shipglobal', 'shipexpress')),
  provider_quote_id text,
  service_code text not null,
  service_name text not null,
  destination_country_code text not null check (destination_country_code ~ '^[A-Z]{2}$'),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  shipping_amount_minor bigint not null check (shipping_amount_minor >= 0),
  tax_amount_minor bigint not null default 0 check (tax_amount_minor >= 0),
  estimated_days_min integer check (estimated_days_min is null or estimated_days_min > 0),
  estimated_days_max integer check (estimated_days_max is null or estimated_days_max >= estimated_days_min),
  status text not null default 'available' check (status in ('available', 'selected', 'expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index checkout_shipping_quotes_session_idx
  on public.checkout_shipping_quotes(checkout_session_id, status, expires_at);

alter table public.orders
  add column shipping_quote_id uuid references public.checkout_shipping_quotes(id) on delete set null;

create table public.order_shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null check (provider in ('shipglobal', 'shipexpress')),
  provider_shipment_id text,
  status text not null default 'pending'
    check (status in ('pending', 'booked', 'picked_up', 'in_transit', 'delivered', 'exception', 'cancelled')),
  tracking_number text,
  tracking_url text,
  label_url text,
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  shipping_amount_minor bigint check (shipping_amount_minor is null or shipping_amount_minor >= 0),
  customs_data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(customs_data) = 'object'),
  provider_data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(provider_data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_shipment_id)
);

create index order_shipments_order_idx on public.order_shipments(order_id, created_at desc);

create table public.order_packages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  weight_grams integer not null check (weight_grams > 0),
  length_mm integer not null check (length_mm > 0),
  width_mm integer not null check (width_mm > 0),
  height_mm integer not null check (height_mm > 0),
  created_at timestamptz not null default now()
);

create table public.payment_webhook_events (
  event_id text primary key,
  event_type text not null,
  payload_sha256 text not null check (payload_sha256 ~ '^[a-f0-9]{64}$'),
  processed_at timestamptz,
  processing_error text,
  created_at timestamptz not null default now()
);

create table public.razorpay_refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  request_id uuid not null unique,
  razorpay_refund_id text unique,
  amount_minor bigint not null check (amount_minor > 0),
  status text not null default 'requested'
    check (status in ('requested', 'pending', 'processed', 'failed')),
  notes text,
  last_error text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index razorpay_refunds_order_idx on public.razorpay_refunds(order_id, created_at desc);

create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  channel text not null check (channel in ('email', 'whatsapp')),
  event_type text not null
    check (event_type in ('order_confirmation', 'payment_confirmation', 'order_status', 'shipping_status')),
  recipient text not null,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (order_id, channel, event_type, payload)
);

create index notification_outbox_due_idx
  on public.notification_outbox(status, next_attempt_at)
  where status in ('pending', 'failed');

create or replace function public.enqueue_order_notifications()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_email text := nullif(btrim(NEW.customer_snapshot->>'email'), '');
  v_phone text := nullif(btrim(NEW.customer_snapshot->>'phoneE164'), '');
  v_payload jsonb;
begin
  if TG_OP = 'INSERT' then
    if v_email is not null then
      insert into public.notification_outbox (order_id, channel, event_type, recipient, payload)
      values (NEW.id, 'email', 'order_confirmation', v_email, jsonb_build_object('status', NEW.status))
      on conflict (order_id, channel, event_type, payload) do nothing;
    end if;
    if NEW.whatsapp_opt_in and v_phone is not null then
      insert into public.notification_outbox (order_id, channel, event_type, recipient, payload)
      values (NEW.id, 'whatsapp', 'order_confirmation', v_phone, jsonb_build_object('status', NEW.status))
      on conflict (order_id, channel, event_type, payload) do nothing;
    end if;
    return NEW;
  end if;

  if NEW.whatsapp_opt_in and not OLD.whatsapp_opt_in and v_phone is not null then
    insert into public.notification_outbox (order_id, channel, event_type, recipient, payload)
    values (NEW.id, 'whatsapp', 'order_confirmation', v_phone, jsonb_build_object('status', NEW.status))
    on conflict (order_id, channel, event_type, payload) do nothing;
  end if;

  if NEW.payment_status is distinct from OLD.payment_status and NEW.payment_status = 'paid' then
    if v_email is not null then
      insert into public.notification_outbox (order_id, channel, event_type, recipient, payload)
      values (NEW.id, 'email', 'payment_confirmation', v_email, jsonb_build_object('paymentStatus', NEW.payment_status))
      on conflict (order_id, channel, event_type, payload) do nothing;
    end if;
    if NEW.whatsapp_opt_in and v_phone is not null then
      insert into public.notification_outbox (order_id, channel, event_type, recipient, payload)
      values (NEW.id, 'whatsapp', 'order_status', v_phone, jsonb_build_object('paymentStatus', NEW.payment_status))
      on conflict (order_id, channel, event_type, payload) do nothing;
    end if;
  end if;

  if NEW.status is distinct from OLD.status then
    v_payload := jsonb_build_object('status', NEW.status);
    if v_email is not null then
      insert into public.notification_outbox (order_id, channel, event_type, recipient, payload)
      values (NEW.id, 'email', 'order_status', v_email, v_payload)
      on conflict (order_id, channel, event_type, payload) do nothing;
    end if;
    if NEW.whatsapp_opt_in and v_phone is not null then
      insert into public.notification_outbox (order_id, channel, event_type, recipient, payload)
      values (NEW.id, 'whatsapp', 'order_status', v_phone, v_payload)
      on conflict (order_id, channel, event_type, payload) do nothing;
    end if;
  end if;

  if NEW.shipping_status is distinct from OLD.shipping_status then
    v_payload := jsonb_build_object(
      'shippingStatus', NEW.shipping_status,
      'trackingNumber', NEW.tracking_number,
      'trackingUrl', NEW.tracking_url
    );
    if v_email is not null then
      insert into public.notification_outbox (order_id, channel, event_type, recipient, payload)
      values (NEW.id, 'email', 'shipping_status', v_email, v_payload)
      on conflict (order_id, channel, event_type, payload) do nothing;
    end if;
    if NEW.whatsapp_opt_in and v_phone is not null then
      insert into public.notification_outbox (order_id, channel, event_type, recipient, payload)
      values (NEW.id, 'whatsapp', 'shipping_status', v_phone, v_payload)
      on conflict (order_id, channel, event_type, payload) do nothing;
    end if;
  end if;

  return NEW;
end;
$$;

create trigger orders_enqueue_notifications
  after insert or update of status, payment_status, shipping_status, tracking_number, tracking_url, whatsapp_opt_in
  on public.orders
  for each row
  execute function public.enqueue_order_notifications();

alter table public.product_prices enable row level security;
alter table public.country_currency_settings enable row level security;
alter table public.currency_exchange_rates enable row level security;
alter table public.shipping_provider_settings enable row level security;
alter table public.shipping_quotes enable row level security;
alter table public.checkout_shipping_quotes enable row level security;
alter table public.order_shipments enable row level security;
alter table public.order_packages enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.razorpay_refunds enable row level security;
alter table public.notification_outbox enable row level security;

revoke all on table
  public.product_prices,
  public.country_currency_settings,
  public.currency_exchange_rates,
  public.shipping_provider_settings,
  public.shipping_quotes,
  public.checkout_shipping_quotes,
  public.order_shipments,
  public.order_packages,
  public.payment_webhook_events,
  public.razorpay_refunds,
  public.notification_outbox
from anon, authenticated;

grant all on table
  public.product_prices,
  public.country_currency_settings,
  public.currency_exchange_rates,
  public.shipping_provider_settings,
  public.shipping_quotes,
  public.checkout_shipping_quotes,
  public.order_shipments,
  public.order_packages,
  public.payment_webhook_events,
  public.razorpay_refunds,
  public.notification_outbox
to service_role;

grant select, insert, update, delete on table
  public.product_prices,
  public.country_currency_settings,
  public.currency_exchange_rates,
  public.shipping_provider_settings
to authenticated;

grant select on public.product_prices, public.country_currency_settings to anon, authenticated;

create policy "Published product prices are public"
  on public.product_prices for select
  to anon, authenticated
  using (exists (
    select 1 from public.products
    where products.id = product_prices.product_id and products.is_published
  ));

create policy "Enabled country currencies are public"
  on public.country_currency_settings for select
  to anon, authenticated
  using (checkout_enabled);

create policy "Store admins manage country currencies"
  on public.country_currency_settings for all
  to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

create policy "Store admins manage integration pricing"
  on public.product_prices for all
  to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

create policy "Store admins manage exchange rates"
  on public.currency_exchange_rates for all
  to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

create policy "Store admins manage shipping provider settings"
  on public.shipping_provider_settings for all
  to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

alter table public.orders
  add column razorpay_order_creation_lock uuid,
  add column razorpay_order_creation_lock_until timestamptz,
  add column razorpay_refund_creation_lock uuid,
  add column razorpay_refund_creation_lock_until timestamptz;

create or replace function public.claim_razorpay_order_creation(
  p_order_id uuid,
  p_lock_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.orders
  set razorpay_order_creation_lock = p_lock_id,
      razorpay_order_creation_lock_until = now() + interval '90 seconds'
  where id = p_order_id
    and payment_method = 'razorpay'
    and payment_status in ('pending', 'failed')
    and razorpay_order_id is null
    and (
      razorpay_order_creation_lock_until is null
      or razorpay_order_creation_lock_until < now()
    );

  return found;
end;
$$;

create or replace function public.attach_razorpay_order(
  p_order_id uuid,
  p_lock_id uuid,
  p_razorpay_order_id text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.orders
  set razorpay_order_id = p_razorpay_order_id,
      razorpay_order_creation_lock = null,
      razorpay_order_creation_lock_until = null
  where id = p_order_id
    and razorpay_order_creation_lock = p_lock_id
    and razorpay_order_id is null;

  if not found then
    raise exception using errcode = 'P0001', message = 'RAZORPAY_ORDER_LOCK_LOST';
  end if;
end;
$$;

create or replace function public.release_razorpay_order_creation(
  p_order_id uuid,
  p_lock_id uuid
)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.orders
  set razorpay_order_creation_lock = null,
      razorpay_order_creation_lock_until = null
  where id = p_order_id
    and razorpay_order_creation_lock = p_lock_id;
$$;

create or replace function public.claim_razorpay_refund(
  p_order_id uuid,
  p_lock_id uuid,
  p_amount_minor bigint
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.orders
  set razorpay_refund_creation_lock = p_lock_id,
      razorpay_refund_creation_lock_until = now() + interval '90 seconds'
  where id = p_order_id
    and payment_method = 'razorpay'
    and payment_status in ('paid', 'partially_refunded')
    and p_amount_minor > 0
    and refunded_amount_minor
      + coalesce((
        select sum(refund.amount_minor)
        from public.razorpay_refunds as refund
        where refund.order_id = public.orders.id
          and refund.status in ('requested', 'pending')
      ), 0)
      + p_amount_minor <= coalesce(total_amount_minor, subtotal_paise)
    and (
      razorpay_refund_creation_lock_until is null
      or razorpay_refund_creation_lock_until < now()
    );

  return found;
end;
$$;

create or replace function public.release_razorpay_refund(
  p_order_id uuid,
  p_lock_id uuid
)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.orders
  set razorpay_refund_creation_lock = null,
      razorpay_refund_creation_lock_until = null
  where id = p_order_id
    and razorpay_refund_creation_lock = p_lock_id;
$$;

revoke all on function public.claim_razorpay_order_creation(uuid, uuid) from public, anon, authenticated;
revoke all on function public.attach_razorpay_order(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.release_razorpay_order_creation(uuid, uuid) from public, anon, authenticated;
revoke all on function public.claim_razorpay_refund(uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function public.release_razorpay_refund(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_razorpay_order_creation(uuid, uuid) to service_role;
grant execute on function public.attach_razorpay_order(uuid, uuid, text) to service_role;
grant execute on function public.release_razorpay_order_creation(uuid, uuid) to service_role;
grant execute on function public.claim_razorpay_refund(uuid, uuid, bigint) to service_role;
grant execute on function public.release_razorpay_refund(uuid, uuid) to service_role;

create or replace function public.place_checkout_order(
  p_session_id uuid,
  p_token_hash text,
  p_flow text,
  p_customer jsonb,
  p_address jsonb,
  p_items jsonb,
  p_auth_user_id uuid default null,
  p_saved_address_id uuid default null
)
returns table (order_number text, subtotal_paise bigint)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_session public.checkout_sessions%rowtype;
  v_customer_id uuid;
  v_existing_auth_user_id uuid;
  v_address_id uuid;
  v_shipping_address jsonb;
  v_shipping_quote public.checkout_shipping_quotes%rowtype;
  v_order_id uuid;
  v_order_number text;
  v_order_lines jsonb := '[]'::jsonb;
  v_line jsonb;
  v_item jsonb;
  v_product_id uuid;
  v_variant_id uuid;
  v_product_name text;
  v_product_slug text;
  v_product_image text;
  v_color text;
  v_size text;
  v_quantity integer;
  v_price_minor bigint;
  v_weight_grams integer;
  v_package_length_mm integer;
  v_package_width_mm integer;
  v_package_height_mm integer;
  v_hs_code text;
  v_country_of_origin text;
  v_stock_on_hand integer;
  v_reserved_quantity integer;
  v_subtotal numeric := 0;
  v_total numeric := 0;
  v_phone text;
  v_full_name text;
  v_email text;
  v_country_code text;
  v_currency text;
  v_postal_code text;
  v_shipping_quote_id uuid;
begin
  if p_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception using errcode = 'P0001', message = 'CHECKOUT_SESSION_INVALID';
  end if;

  select * into v_session
  from public.checkout_sessions
  where id = p_session_id
    and token_hash = p_token_hash
    and flow = p_flow
    and status = 'active'
    and expires_at > now()
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'CHECKOUT_SESSION_EXPIRED';
  end if;

  if jsonb_typeof(p_customer) <> 'object'
     or jsonb_typeof(p_address) <> 'object'
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1
     or jsonb_array_length(p_items) > 20 then
    raise exception using errcode = 'P0001', message = 'INVALID_ORDER_DETAILS';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as item(value)
    group by
      item.value->>'productSlug',
      item.value->>'color',
      item.value->>'size'
    having count(*) > 1
  ) then
    raise exception using errcode = 'P0001', message = 'DUPLICATE_ORDER_ITEM';
  end if;

  if v_session.flow = 'magic' and p_auth_user_id is null then
    raise exception using errcode = 'P0001', message = 'PHONE_VERIFICATION_REQUIRED';
  end if;

  if v_session.flow = 'guest' and p_auth_user_id is not null then
    raise exception using errcode = 'P0001', message = 'INVALID_CHECKOUT_FLOW';
  end if;

  v_phone := p_customer->>'phoneE164';
  v_full_name := btrim(p_customer->>'fullName');
  v_email := lower(btrim(p_customer->>'email'));
  v_currency := upper(btrim(coalesce(p_customer->>'currency', 'INR')));

  if v_phone is null
     or v_phone !~ '^\+[1-9][0-9]{7,14}$'
     or v_full_name is null
     or length(v_full_name) < 2
     or length(v_full_name) > 120
     or v_email is null
     or length(v_email) > 254
     or v_currency !~ '^[A-Z]{3}$' then
    raise exception using errcode = 'P0001', message = 'INVALID_CUSTOMER_DETAILS';
  end if;

  select id, auth_user_id
  into v_customer_id, v_existing_auth_user_id
  from public.customers
  where phone_e164 = v_phone
  for update;

  if found then
    if p_auth_user_id is not null
       and v_existing_auth_user_id is not null
       and v_existing_auth_user_id <> p_auth_user_id then
      raise exception using errcode = 'P0001', message = 'CUSTOMER_PHONE_CONFLICT';
    end if;

    update public.customers
    set auth_user_id = coalesce(auth_user_id, p_auth_user_id),
        full_name = case
          when auth_user_id is null or p_auth_user_id is not null then v_full_name
          else full_name
        end,
        email = case
          when auth_user_id is null or p_auth_user_id is not null then v_email
          else email
        end,
        updated_at = now()
    where id = v_customer_id;
  else
    if p_auth_user_id is not null and exists (
      select 1 from public.customers where auth_user_id = p_auth_user_id
    ) then
      raise exception using errcode = 'P0001', message = 'CUSTOMER_PHONE_MISMATCH';
    end if;

    insert into public.customers (auth_user_id, phone_e164, email, full_name)
    values (p_auth_user_id, v_phone, v_email, v_full_name)
    returning id into v_customer_id;
  end if;

  if p_saved_address_id is not null then
    if v_session.flow <> 'magic' or p_auth_user_id is null then
      raise exception using errcode = 'P0001', message = 'SAVED_ADDRESS_REQUIRES_VERIFICATION';
    end if;

    select id into v_address_id
    from public.addresses
    where id = p_saved_address_id
      and customer_id = v_customer_id
    for update;

    if not found then
      raise exception using errcode = 'P0001', message = 'SAVED_ADDRESS_NOT_FOUND';
    end if;

    select jsonb_build_object(
      'recipientName', recipient_name,
      'phoneE164', phone_e164,
      'line1', line1,
      'line2', line2,
      'city', city,
      'state', state,
      'postalCode', postal_code,
      'countryCode', country_code
    ), country_code
    into v_shipping_address, v_country_code
    from public.addresses
    where id = v_address_id;
  else
    v_country_code := upper(btrim(coalesce(p_address->>'countryCode', '')));
    v_postal_code := btrim(coalesce(p_address->>'postalCode', ''));

    if v_country_code is null
       or v_country_code !~ '^[A-Z]{2}$'
       or length(btrim(coalesce(p_address->>'line1', ''))) < 4
       or length(btrim(coalesce(p_address->>'line1', ''))) > 200
       or length(btrim(coalesce(p_address->>'city', ''))) < 2
       or length(btrim(coalesce(p_address->>'city', ''))) > 80
       or length(v_postal_code) > 32
       or (v_country_code <> 'AE' and length(v_postal_code) = 0)
       or (v_country_code = 'IN' and v_postal_code !~ '^[0-9]{6}$') then
      raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY_ADDRESS';
    end if;

    insert into public.addresses (
      customer_id,
      recipient_name,
      phone_e164,
      line1,
      line2,
      city,
      state,
      postal_code,
      country_code,
      is_default
    )
    values (
      v_customer_id,
      v_full_name,
      v_phone,
      btrim(p_address->>'line1'),
      nullif(btrim(coalesce(p_address->>'line2', '')), ''),
      btrim(p_address->>'city'),
      nullif(btrim(coalesce(p_address->>'state', '')), ''),
      v_postal_code,
      v_country_code,
      not exists (
        select 1 from public.addresses where customer_id = v_customer_id
      )
    )
    returning id into v_address_id;

    select jsonb_build_object(
      'recipientName', recipient_name,
      'phoneE164', phone_e164,
      'line1', line1,
      'line2', line2,
      'city', city,
      'state', state,
      'postalCode', postal_code,
      'countryCode', country_code
    )
    into v_shipping_address
    from public.addresses
    where id = v_address_id;
  end if;

  if not exists (
    select 1
    from public.country_currency_settings
    where country_code = v_country_code
      and currency = v_currency
      and checkout_enabled
  ) then
    raise exception using errcode = 'P0001', message = 'COUNTRY_CHECKOUT_NOT_ENABLED';
  end if;

  v_shipping_quote_id := nullif(p_address->>'shippingQuoteId', '')::uuid;
  if v_shipping_quote_id is null then
    raise exception using errcode = 'P0001', message = 'SHIPPING_QUOTE_REQUIRED';
  end if;

  select * into v_shipping_quote
  from public.checkout_shipping_quotes
  where id = v_shipping_quote_id
    and checkout_session_id = v_session.id
    and order_id is null
    and status = 'available'
    and expires_at > now()
    and destination_country_code = v_country_code
    and currency = v_currency
    and exists (
      select 1
      from public.shipping_provider_settings
      where provider = checkout_shipping_quotes.provider
        and enabled
    )
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SHIPPING_QUOTE_EXPIRED';
  end if;

  for v_item in
    select item.value
    from jsonb_array_elements(p_items) as item(value)
    order by
      item.value->>'productSlug',
      item.value->>'color',
      item.value->>'size'
  loop
    v_quantity := (v_item->>'quantity')::integer;

    if v_quantity < 1 or v_quantity > 20 then
      raise exception using errcode = 'P0001', message = 'INVALID_ITEM_QUANTITY';
    end if;

    select
      p.id,
      variant.id,
      p.name,
      p.slug,
      p.images[1],
      variant.color,
      variant.size,
      case when v_currency = 'INR' then p.price_paise else product_price.amount_minor end,
      p.weight_grams,
      p.package_length_mm,
      p.package_width_mm,
      p.package_height_mm,
      p.hs_code,
      p.country_of_origin,
      inventory.stock_on_hand,
      inventory.reserved_quantity
    into
      v_product_id,
      v_variant_id,
      v_product_name,
      v_product_slug,
      v_product_image,
      v_color,
      v_size,
      v_price_minor,
      v_weight_grams,
      v_package_length_mm,
      v_package_width_mm,
      v_package_height_mm,
      v_hs_code,
      v_country_of_origin,
      v_stock_on_hand,
      v_reserved_quantity
    from public.products as p
    join public.product_variants as variant
      on variant.product_id = p.id
      and variant.color = v_item->>'color'
      and variant.size = v_item->>'size'
      and variant.is_active
    join public.inventory as inventory
      on inventory.variant_id = variant.id
    left join public.product_prices as product_price
      on product_price.product_id = p.id
      and product_price.currency = v_currency
    where p.slug = v_item->>'productSlug'
      and p.is_published
    for update of inventory;

    if not found then
      raise exception using errcode = 'P0001', message = 'ITEM_UNAVAILABLE';
    end if;

    if v_price_minor is null or v_price_minor <= 0 then
      raise exception using errcode = 'P0001', message = 'PRODUCT_PRICE_NOT_CONFIGURED';
    end if;

    if v_stock_on_hand - v_reserved_quantity < v_quantity then
      raise exception using errcode = 'P0001', message = 'INSUFFICIENT_STOCK';
    end if;

    v_subtotal := v_subtotal + (v_price_minor::numeric * v_quantity);
    if v_subtotal > 9000000000000000 then
      raise exception using errcode = 'P0001', message = 'ORDER_TOTAL_TOO_LARGE';
    end if;

    v_order_lines := v_order_lines || jsonb_build_array(jsonb_build_object(
      'productId', v_product_id,
      'variantId', v_variant_id,
      'productName', v_product_name,
      'productSlug', v_product_slug,
      'productImage', v_product_image,
      'color', v_color,
      'size', v_size,
      'quantity', v_quantity,
      'unitPriceMinor', v_price_minor,
      'lineTotalMinor', v_price_minor::numeric * v_quantity,
      'weightGrams', v_weight_grams,
      'packageLengthMm', v_package_length_mm,
      'packageWidthMm', v_package_width_mm,
      'packageHeightMm', v_package_height_mm,
      'hsCode', v_hs_code,
      'countryOfOrigin', v_country_of_origin
    ));

    update public.inventory
    set reserved_quantity = reserved_quantity + v_quantity,
        updated_at = now()
    where variant_id = v_variant_id;
  end loop;

  v_total := v_subtotal + v_shipping_quote.shipping_amount_minor + v_shipping_quote.tax_amount_minor;
  if v_total <= 0 or v_total > 9000000000000000 then
    raise exception using errcode = 'P0001', message = 'ORDER_TOTAL_TOO_LARGE';
  end if;

  insert into public.orders (
    customer_id,
    auth_user_id,
    checkout_session_id,
    subtotal_paise,
    currency,
    customer_snapshot,
    shipping_address,
    shipping_quote_id,
    shipping_provider,
    shipping_amount_minor,
    tax_amount_minor,
    total_amount_minor,
    shipping_status
  )
  values (
    v_customer_id,
    case when v_session.flow = 'magic' then p_auth_user_id else null end,
    v_session.id,
    v_subtotal::bigint,
    v_currency,
    jsonb_build_object(
      'fullName', v_full_name,
      'email', v_email,
      'phoneE164', v_phone
    ),
    v_shipping_address,
    v_shipping_quote.id,
    v_shipping_quote.provider,
    v_shipping_quote.shipping_amount_minor,
    v_shipping_quote.tax_amount_minor,
    v_total::bigint,
    'quoted'
  )
  returning id, orders.order_number into v_order_id, v_order_number;

  for v_line in
    select line.value
    from jsonb_array_elements(v_order_lines) as line(value)
  loop
    insert into public.order_items (
      order_id,
      product_id,
      variant_id,
      product_name,
      product_slug,
      product_image,
      color,
      size,
      quantity,
      unit_price_paise,
      line_total_paise,
      weight_grams,
      package_length_mm,
      package_width_mm,
      package_height_mm,
      hs_code,
      country_of_origin
    )
    values (
      v_order_id,
      (v_line->>'productId')::uuid,
      (v_line->>'variantId')::uuid,
      v_line->>'productName',
      v_line->>'productSlug',
      v_line->>'productImage',
      v_line->>'color',
      v_line->>'size',
      (v_line->>'quantity')::integer,
      (v_line->>'unitPriceMinor')::bigint,
      (v_line->>'lineTotalMinor')::bigint,
      nullif(v_line->>'weightGrams', '')::integer,
      nullif(v_line->>'packageLengthMm', '')::integer,
      nullif(v_line->>'packageWidthMm', '')::integer,
      nullif(v_line->>'packageHeightMm', '')::integer,
      nullif(v_line->>'hsCode', ''),
      nullif(v_line->>'countryOfOrigin', '')
    );
  end loop;

  update public.checkout_shipping_quotes
  set status = 'selected',
      order_id = v_order_id
  where id = v_shipping_quote.id;

  update public.checkout_sessions
  set status = 'completed',
      customer_id = v_customer_id,
      order_id = v_order_id
  where id = v_session.id;

  return query select v_order_number, v_subtotal::bigint;
end;
$$;
