alter table public.products
  add column collection_names text[] not null default '{}'::text[];

update public.products
set collection_names = case
  when nullif(btrim(collection_name), '') is null then '{}'::text[]
  else array[btrim(collection_name)]
end;

create or replace function public.rename_product_collection(current_name text, next_name text)
returns void
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if nullif(btrim(current_name), '') is null or nullif(btrim(next_name), '') is null then
    raise exception 'Collection names cannot be empty.';
  end if;

  if current_name = next_name then
    return;
  end if;

  update public.products as product
  set collection_names = array(
        select distinct case
          when membership = current_name then next_name
          else membership
        end
        from unnest(product.collection_names) as memberships(membership)
        order by 1
      ),
      collection_name = case
        when product.collection_name = current_name then next_name
        else product.collection_name
      end
  where product.collection_names @> array[current_name]::text[];
end;
$$;

revoke all on function public.rename_product_collection(text, text) from public, anon;
grant execute on function public.rename_product_collection(text, text) to authenticated;
