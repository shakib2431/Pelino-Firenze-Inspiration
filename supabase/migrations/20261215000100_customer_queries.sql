create table public.customer_queries (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  customer_name text,
  contact_details text,
  question text not null,
  assistant_reply text not null,
  intent text not null check (intent in ('product', 'pricing', 'order', 'delivery', 'returns', 'payment', 'general')),
  language text not null check (language in ('en', 'hi', 'fr', 'de', 'es', 'ar')),
  page_path text not null default '/',
  status text not null default 'new' check (status in ('new', 'in_progress', 'resolved')),
  created_at timestamptz not null default now(),
  constraint customer_queries_name_length check (
    customer_name is null or char_length(btrim(customer_name)) between 1 and 120
  ),
  constraint customer_queries_contact_length check (
    contact_details is null or char_length(btrim(contact_details)) between 1 and 254
  ),
  constraint customer_queries_question_length check (
    char_length(btrim(question)) between 1 and 1000
  ),
  constraint customer_queries_reply_length check (
    char_length(btrim(assistant_reply)) between 1 and 2000
  ),
  constraint customer_queries_page_path_length check (
    char_length(page_path) between 1 and 200
  )
);

create index customer_queries_status_created_idx
  on public.customer_queries(status, created_at desc);
create index customer_queries_conversation_created_idx
  on public.customer_queries(conversation_id, created_at);

alter table public.customer_queries enable row level security;

revoke all on public.customer_queries from public, anon, authenticated;
grant insert (
  conversation_id,
  customer_name,
  contact_details,
  question,
  assistant_reply,
  intent,
  language,
  page_path
) on public.customer_queries to anon, authenticated;
grant select on public.customer_queries to authenticated;
grant update (status) on public.customer_queries to authenticated;

create policy "Visitors can submit customer queries"
  on public.customer_queries for insert
  to anon, authenticated
  with check (status = 'new');

create policy "Store admins can read customer queries"
  on public.customer_queries for select
  to authenticated
  using (public.is_store_admin());

create policy "Store admins can update customer query status"
  on public.customer_queries for update
  to authenticated
  using (public.is_store_admin())
  with check (public.is_store_admin());

update public.site_content
set content = jsonb_set(
  content,
  '{pages}',
  coalesce((
    select jsonb_agg(
      case
        when page_value->>'slug' = 'privacy'
          and not coalesce(page_value->'paragraphs' @> jsonb_build_array(
            'The storefront assistant may also store customer questions, suggested replies and optional contact details in the customer-care inbox so the team can respond.'
          ), false)
        then jsonb_set(
          page_value,
          '{paragraphs}',
          coalesce(page_value->'paragraphs', '[]'::jsonb) || jsonb_build_array(
            'The storefront assistant may also store customer questions, suggested replies and optional contact details in the customer-care inbox so the team can respond.'
          ),
          true
        )
        else page_value
      end
      order by page_index
    )
    from jsonb_array_elements(content->'pages') with ordinality as page_rows(page_value, page_index)
  ), '[]'::jsonb),
  true
)
where id = 'storefront'
  and jsonb_typeof(content->'pages') = 'array';
