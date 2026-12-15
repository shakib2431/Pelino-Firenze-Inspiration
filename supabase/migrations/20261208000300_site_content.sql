create table if not exists public.site_content (
  id text primary key check (id = 'storefront'),
  content jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.site_content enable row level security;

drop policy if exists "Public can read site content" on public.site_content;
create policy "Public can read site content"
  on public.site_content for select
  to anon, authenticated
  using (true);

drop policy if exists "Store admins manage site content" on public.site_content;
create policy "Store admins manage site content"
  on public.site_content for all
  to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

grant select on public.site_content to anon, authenticated;
grant insert, update, delete on public.site_content to authenticated;
