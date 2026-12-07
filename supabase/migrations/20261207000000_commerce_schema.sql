create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  slug text not null unique,
  name text not null,
  description text not null,
  material text not null,
  collection_name text not null,
  tags text[] not null default array[]::text[],
  images text[] not null default array[]::text[],
  price_paise bigint,
  original_price_paise bigint,
  currency text not null default 'INR' check (currency = 'INR'),
  is_published boolean not null default false,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (price_paise is null or price_paise > 0),
  check (original_price_paise is null or original_price_paise > 0),
  check (
    original_price_paise is null
    or price_paise is null
    or original_price_paise >= price_paise
  )
);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  color text not null,
  size text not null,
  sku text unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (product_id, color, size)
);

create table public.inventory (
  variant_id uuid primary key references public.product_variants(id) on delete cascade,
  stock_on_hand integer not null default 0 check (stock_on_hand >= 0),
  reserved_quantity integer not null default 0 check (reserved_quantity >= 0),
  updated_at timestamptz not null default now(),
  check (reserved_quantity <= stock_on_hand)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  phone_e164 text not null unique,
  email text,
  full_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$')
);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  recipient_name text not null,
  phone_e164 text not null,
  line1 text not null,
  line2 text,
  city text not null,
  state text not null,
  postal_code text not null,
  country_code text not null default 'IN' check (country_code = 'IN'),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  check (postal_code ~ '^[0-9]{6}$')
);

create unique index addresses_one_default_per_customer
  on public.addresses(customer_id)
  where is_default;

create table public.checkout_sessions (
  id uuid primary key default gen_random_uuid(),
  flow text not null check (flow in ('guest', 'magic')),
  token_hash text not null,
  request_fingerprint_hash text not null,
  status text not null default 'active'
    check (status in ('active', 'completed', 'expired')),
  customer_id uuid references public.customers(id) on delete set null,
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  created_at timestamptz not null default now(),
  check (token_hash ~ '^[a-f0-9]{64}$'),
  check (request_fingerprint_hash ~ '^[a-f0-9]{64}$')
);

create index checkout_sessions_rate_limit_idx
  on public.checkout_sessions(request_fingerprint_hash, created_at desc);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default
    ('PF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  customer_id uuid not null references public.customers(id) on delete restrict,
  auth_user_id uuid references auth.users(id) on delete set null,
  checkout_session_id uuid not null unique
    references public.checkout_sessions(id) on delete restrict,
  status text not null default 'placed'
    check (status in ('placed', 'cancelled', 'fulfilled')),
  payment_status text not null default 'not_collected'
    check (payment_status in ('not_collected', 'paid', 'refunded')),
  currency text not null default 'INR' check (currency = 'INR'),
  subtotal_paise bigint not null check (subtotal_paise > 0),
  customer_snapshot jsonb not null,
  shipping_address jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.checkout_sessions
  add column order_id uuid unique references public.orders(id) on delete set null;

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  product_name text not null,
  product_slug text not null,
  product_image text,
  color text not null,
  size text not null,
  quantity integer not null check (quantity between 1 and 20),
  unit_price_paise bigint not null check (unit_price_paise > 0),
  line_total_paise bigint not null check (line_total_paise > 0),
  created_at timestamptz not null default now(),
  check (line_total_paise = unit_price_paise * quantity)
);

create index products_category_display_idx
  on public.products(category_id, display_order)
  where is_published;

create index product_variants_product_active_idx
  on public.product_variants(product_id, is_active);

create index addresses_customer_created_idx
  on public.addresses(customer_id, created_at desc);

create index orders_customer_created_idx
  on public.orders(customer_id, created_at desc);

create index order_items_order_idx
  on public.order_items(order_id);

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.inventory enable row level security;
alter table public.customers enable row level security;
alter table public.addresses enable row level security;
alter table public.checkout_sessions enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

revoke all on table
  public.categories,
  public.products,
  public.product_variants,
  public.inventory,
  public.customers,
  public.addresses,
  public.checkout_sessions,
  public.orders,
  public.order_items
from anon, authenticated;

grant select on public.categories, public.products, public.product_variants
  to anon, authenticated;
grant select on public.customers, public.addresses, public.orders, public.order_items
  to authenticated;
grant all on table
  public.categories,
  public.products,
  public.product_variants,
  public.inventory,
  public.customers,
  public.addresses,
  public.checkout_sessions,
  public.orders,
  public.order_items
to service_role;

create policy "Active categories are public"
  on public.categories for select
  to anon, authenticated
  using (is_active);

create policy "Published products are public"
  on public.products for select
  to anon, authenticated
  using (is_published);

create policy "Variants of published products are public"
  on public.product_variants for select
  to anon, authenticated
  using (
    is_active and exists (
      select 1
      from public.products
      where products.id = product_variants.product_id
        and products.is_published
    )
  );

create policy "Customers can read their own profile"
  on public.customers for select
  to authenticated
  using (auth_user_id = (select auth.uid()));

create policy "Customers can read their own addresses"
  on public.addresses for select
  to authenticated
  using (
    exists (
      select 1
      from public.customers
      where customers.id = addresses.customer_id
        and customers.auth_user_id = (select auth.uid())
    )
  );

create policy "Customers can read their own authenticated orders"
  on public.orders for select
  to authenticated
  using (auth_user_id = (select auth.uid()));

create policy "Customers can read items from their own authenticated orders"
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1
      from public.orders
      where orders.id = order_items.order_id
        and orders.auth_user_id = (select auth.uid())
    )
  );

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'product-images',
  'product-images',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can read product images" on storage.objects;
create policy "Public can read product images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "Service role manages product images" on storage.objects;
create policy "Service role manages product images"
  on storage.objects for all
  to service_role
  using (bucket_id = 'product-images')
  with check (bucket_id = 'product-images');

create or replace function public.start_checkout_session(
  p_flow text,
  p_token_hash text,
  p_request_fingerprint_hash text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_session_id uuid;
  v_recent_sessions integer;
begin
  if p_flow not in ('guest', 'magic')
     or p_token_hash !~ '^[a-f0-9]{64}$'
     or p_request_fingerprint_hash !~ '^[a-f0-9]{64}$' then
    raise exception using errcode = 'P0001', message = 'INVALID_CHECKOUT_SESSION';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request_fingerprint_hash, 0));

  select count(*) into v_recent_sessions
  from public.checkout_sessions
  where request_fingerprint_hash = p_request_fingerprint_hash
    and created_at > now() - interval '1 hour';

  if v_recent_sessions >= 12 then
    raise exception using errcode = 'P0001', message = 'CHECKOUT_RATE_LIMITED';
  end if;

  insert into public.checkout_sessions (
    flow,
    token_hash,
    request_fingerprint_hash
  )
  values (
    p_flow,
    p_token_hash,
    p_request_fingerprint_hash
  )
  returning id into v_session_id;

  return v_session_id;
end;
$$;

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
  v_price_paise bigint;
  v_stock_on_hand integer;
  v_reserved_quantity integer;
  v_subtotal numeric := 0;
  v_phone text;
  v_full_name text;
  v_email text;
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

  if v_phone !~ '^\+[1-9][0-9]{7,14}$'
     or length(v_full_name) < 2
     or length(v_full_name) > 120
     or length(v_email) > 254 then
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
    )
    into v_shipping_address
    from public.addresses
    where id = v_address_id;
  else
    if length(btrim(coalesce(p_address->>'line1', ''))) < 4
       or length(btrim(coalesce(p_address->>'city', ''))) < 2
       or length(btrim(coalesce(p_address->>'state', ''))) < 2
       or (p_address->>'postalCode') !~ '^[0-9]{6}$' then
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
      is_default
    )
    values (
      v_customer_id,
      v_full_name,
      v_phone,
      btrim(p_address->>'line1'),
      nullif(btrim(coalesce(p_address->>'line2', '')), ''),
      btrim(p_address->>'city'),
      btrim(p_address->>'state'),
      p_address->>'postalCode',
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
      p.price_paise,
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
      v_price_paise,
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
    where p.slug = v_item->>'productSlug'
      and p.is_published
    for update of inventory;

    if not found then
      raise exception using errcode = 'P0001', message = 'ITEM_UNAVAILABLE';
    end if;

    if v_price_paise is null or v_price_paise <= 0 then
      raise exception using errcode = 'P0001', message = 'PRODUCT_PRICE_NOT_CONFIGURED';
    end if;

    if v_stock_on_hand - v_reserved_quantity < v_quantity then
      raise exception using errcode = 'P0001', message = 'INSUFFICIENT_STOCK';
    end if;

    v_subtotal := v_subtotal + (v_price_paise::numeric * v_quantity);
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
      'unitPricePaise', v_price_paise,
      'lineTotalPaise', v_price_paise::numeric * v_quantity
    ));

    update public.inventory
    set reserved_quantity = reserved_quantity + v_quantity,
        updated_at = now()
    where variant_id = v_variant_id;
  end loop;

  insert into public.orders (
    customer_id,
    auth_user_id,
    checkout_session_id,
    subtotal_paise,
    customer_snapshot,
    shipping_address
  )
  values (
    v_customer_id,
    case when v_session.flow = 'magic' then p_auth_user_id else null end,
    v_session.id,
    v_subtotal::bigint,
    jsonb_build_object(
      'fullName', v_full_name,
      'email', v_email,
      'phoneE164', v_phone
    ),
    v_shipping_address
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
      line_total_paise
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
      (v_line->>'unitPricePaise')::bigint,
      (v_line->>'lineTotalPaise')::bigint
    );
  end loop;

  update public.checkout_sessions
  set status = 'completed',
      customer_id = v_customer_id,
      order_id = v_order_id
  where id = v_session.id;

  return query select v_order_number, v_subtotal::bigint;
end;
$$;

revoke all on function public.start_checkout_session(text, text, text)
  from public, anon, authenticated;
revoke all on function public.place_checkout_order(uuid, text, text, jsonb, jsonb, jsonb, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.start_checkout_session(text, text, text)
  to service_role;
grant execute on function public.place_checkout_order(uuid, text, text, jsonb, jsonb, jsonb, uuid, uuid)
  to service_role;
