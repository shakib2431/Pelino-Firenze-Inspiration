insert into public.order_packages (
  order_id,
  weight_grams,
  length_mm,
  width_mm,
  height_mm
)
select
  item.order_id,
  item.weight_grams,
  item.package_length_mm,
  item.package_width_mm,
  item.package_height_mm
from public.order_items as item
cross join lateral generate_series(1, item.quantity) as copies(value)
where item.weight_grams is not null
  and item.package_length_mm is not null
  and item.package_width_mm is not null
  and item.package_height_mm is not null
  and not exists (
    select 1
    from public.order_packages as package
    where package.order_id = item.order_id
  );

create or replace function public.create_order_packages()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if NEW.weight_grams is not null
     and NEW.package_length_mm is not null
     and NEW.package_width_mm is not null
     and NEW.package_height_mm is not null then
    insert into public.order_packages (
      order_id,
      weight_grams,
      length_mm,
      width_mm,
      height_mm
    )
    select
      NEW.order_id,
      NEW.weight_grams,
      NEW.package_length_mm,
      NEW.package_width_mm,
      NEW.package_height_mm
    from generate_series(1, NEW.quantity);
  end if;
  return NEW;
end;
$$;

drop trigger if exists order_items_create_packages on public.order_items;
create trigger order_items_create_packages
  after insert on public.order_items
  for each row
  execute function public.create_order_packages();
