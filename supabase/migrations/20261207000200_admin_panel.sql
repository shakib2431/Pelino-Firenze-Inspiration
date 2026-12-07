create or replace function public.is_store_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, auth
as $$
  select exists (
    select 1
    from auth.users as admin_user
    where admin_user.id = auth.uid()
      and lower(admin_user.email) = 'khanshakib0000@gmail.com'
      and admin_user.email_confirmed_at is not null
  );
$$;

revoke all on function public.is_store_admin() from public, anon;
grant execute on function public.is_store_admin() to authenticated;

grant insert, update, delete on public.categories, public.products,
  public.product_variants, public.inventory to authenticated;
grant update (status) on public.orders to authenticated;

drop policy if exists "Store admins manage categories" on public.categories;
create policy "Store admins manage categories"
  on public.categories for all
  to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

drop policy if exists "Store admins manage products" on public.products;
create policy "Store admins manage products"
  on public.products for all
  to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

drop policy if exists "Store admins manage product variants" on public.product_variants;
create policy "Store admins manage product variants"
  on public.product_variants for all
  to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

drop policy if exists "Store admins manage inventory" on public.inventory;
create policy "Store admins manage inventory"
  on public.inventory for all
  to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

drop policy if exists "Store admins can read customers" on public.customers;
create policy "Store admins can read customers"
  on public.customers for select
  to authenticated
  using (public.is_store_admin());

drop policy if exists "Store admins can read addresses" on public.addresses;
create policy "Store admins can read addresses"
  on public.addresses for select
  to authenticated
  using (public.is_store_admin());

drop policy if exists "Store admins can read orders" on public.orders;
create policy "Store admins can read orders"
  on public.orders for select
  to authenticated
  using (public.is_store_admin());

drop policy if exists "Store admins can update order status" on public.orders;
create policy "Store admins can update order status"
  on public.orders for update
  to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

drop policy if exists "Store admins can read order items" on public.order_items;
create policy "Store admins can read order items"
  on public.order_items for select
  to authenticated
  using (public.is_store_admin());

drop policy if exists "Store admins can manage product images" on storage.objects;
create policy "Store admins can manage product images"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'product-images' and public.is_store_admin())
  with check (bucket_id = 'product-images' and public.is_store_admin());
