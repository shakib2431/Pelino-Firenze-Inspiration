create table public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'operations', 'support')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.admin_roles (user_id, role)
select id, 'owner'
from auth.users
where lower(email) = 'khanshakib0000@gmail.com'
on conflict (user_id) do update set role = 'owner', updated_at = now();

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index admin_audit_log_created_idx
  on public.admin_audit_log(created_at desc);

alter table public.admin_roles enable row level security;
alter table public.admin_audit_log enable row level security;

revoke all on public.admin_roles, public.admin_audit_log
from public, anon, authenticated;

grant select on public.admin_roles, public.admin_audit_log to authenticated;
grant insert on public.admin_audit_log to authenticated;

create or replace function public.is_store_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, auth, public
as $$
  select exists (
    select 1
    from auth.users as admin_user
    where admin_user.id = auth.uid()
      and admin_user.email_confirmed_at is not null
      and (
        lower(admin_user.email) = 'khanshakib0000@gmail.com'
        or exists (
          select 1 from public.admin_roles
          where user_id = admin_user.id
            and role in ('owner', 'admin', 'operations', 'support')
        )
      )
  );
$$;

create policy "Store admins read admin roles"
  on public.admin_roles for select
  to authenticated
  using (public.is_store_admin());

create policy "Owners manage admin roles"
  on public.admin_roles for all
  to authenticated
  using (
    exists (
      select 1 from public.admin_roles assigned
      where assigned.user_id = auth.uid() and assigned.role = 'owner'
    )
  )
  with check (
    exists (
      select 1 from public.admin_roles assigned
      where assigned.user_id = auth.uid() and assigned.role = 'owner'
    )
  );

create policy "Store admins read audit log"
  on public.admin_audit_log for select
  to authenticated
  using (public.is_store_admin());

create policy "Store admins insert audit log"
  on public.admin_audit_log for insert
  to authenticated
  with check (actor_user_id = auth.uid() and public.is_store_admin());
