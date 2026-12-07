insert into public.categories (slug, name, display_order)
values
  ('men', 'Men', 1),
  ('women', 'Women', 2),
  ('accessories', 'Accessories', 3),
  ('travel', 'Travel', 4)
on conflict (slug) do nothing;

with seed_products (
  slug,
  name,
  category_slug,
  collection_name,
  tags,
  images
) as (
  values
    (
      'firenze-shoulder-bag',
      'The Firenze Shoulder Bag',
      'women',
      'Darling',
      array['shoulder-bags', 'handbags', 'new-arrivals']::text[],
      array[
        'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=1200&q=82',
        'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1200&q=82'
      ]::text[]
    ),
    (
      'milano-card-case',
      'The Milano Card Case',
      'accessories',
      'Luxury Essentials',
      array['card-cases', 'cases', 'best-sellers']::text[],
      array[
        'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=1200&q=82',
        'https://images.unsplash.com/photo-1614179689702-355944cd0918?auto=format&fit=crop&w=1200&q=82'
      ]::text[]
    ),
    (
      'verona-backpack',
      'The Verona Backpack',
      'men',
      'Transit',
      array['backpacks', 'best-sellers']::text[],
      array[
        'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1200&q=82',
        'https://images.unsplash.com/photo-1553531384-cc64ac80f931?auto=format&fit=crop&w=1200&q=82'
      ]::text[]
    ),
    (
      'toscana-tote',
      'The Toscana Tote',
      'women',
      'Everyday Essentials',
      array['tote-bags', 'new-arrivals']::text[],
      array[
        'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1200&q=82',
        'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1200&q=82'
      ]::text[]
    ),
    (
      'pienza-laptop-cover',
      'The Pienza Laptop Cover',
      'accessories',
      '9 to 9',
      array['laptop-covers', 'laptop-and-ipad-covers', 'accessories']::text[],
      array[
        'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=1200&q=82',
        'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1200&q=82'
      ]::text[]
    ),
    (
      'roma-crossbody',
      'The Roma Crossbody Bag',
      'women',
      'Botanica',
      array['crossbody-bags', 'sling-bags', 'handbags']::text[],
      array[
        'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=1200&q=82',
        'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1200&q=82'
      ]::text[]
    ),
    (
      'torino-travel-duffel',
      'The Torino Travel Duffel',
      'travel',
      'Transit',
      array['duffel-bags', 'travel']::text[],
      array[
        'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1200&q=82',
        'https://images.unsplash.com/photo-1553531384-cc64ac80f931?auto=format&fit=crop&w=1200&q=82'
      ]::text[]
    ),
    (
      'lucca-wallet',
      'The Lucca Wallet',
      'men',
      'Luxury Essentials',
      array['wallets', 'mens-wallets', 'best-sellers']::text[],
      array[
        'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=1200&q=82',
        'https://images.unsplash.com/photo-1614179689702-355944cd0918?auto=format&fit=crop&w=1200&q=82'
      ]::text[]
    ),
    (
      'siena-shoulder-bag',
      'The Siena Shoulder Bag',
      'women',
      'Suede Stories',
      array['shoulder-bags', 'handbags', 'new-arrivals']::text[],
      array[
        'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1200&q=82',
        'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=1200&q=82'
      ]::text[]
    ),
    (
      'modena-toiletry-case',
      'The Modena Toiletry Case',
      'travel',
      'Transit',
      array['toiletry-bags', 'makeup-and-jewellery-organisers', 'travel']::text[],
      array[
        'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1200&q=82',
        'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1200&q=82'
      ]::text[]
    ),
    (
      'como-weekender',
      'The Como Weekender',
      'travel',
      'Luxury Essentials',
      array['duffel-bags', 'travel', 'bundles']::text[],
      array[
        'https://images.unsplash.com/photo-1553531384-cc64ac80f931?auto=format&fit=crop&w=1200&q=82',
        'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=1200&q=82'
      ]::text[]
    ),
    (
      'arezzo-key-case',
      'The Arezzo Key Case',
      'accessories',
      'Everyday Essentials',
      array['key-cases', 'key-rings', 'cases']::text[],
      array[
        'https://images.unsplash.com/photo-1614179689702-355944cd0918?auto=format&fit=crop&w=1200&q=82',
        'https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=1200&q=82'
      ]::text[]
    )
)
insert into public.products (
  category_id,
  slug,
  name,
  description,
  material,
  collection_name,
  tags,
  images,
  is_published,
  display_order
)
select
  categories.id,
  seed_products.slug,
  seed_products.name,
  'A considered everyday essential, designed with a clean silhouette and thoughtful functionality.',
  'Material details to be confirmed.',
  seed_products.collection_name,
  seed_products.tags,
  seed_products.images,
  true,
  row_number() over (order by seed_products.slug)::integer
from seed_products
join public.categories on categories.slug = seed_products.category_slug
on conflict (slug) do nothing;

with variant_seeds (slug, colors, sizes) as (
  values
    ('firenze-shoulder-bag', array['Cognac', 'Black']::text[], array['One Size']::text[]),
    ('milano-card-case', array['Cognac', 'Black', 'Olive']::text[], array['One Size']::text[]),
    ('verona-backpack', array['Black', 'Olive']::text[], array['One Size']::text[]),
    ('toscana-tote', array['Cognac', 'Black']::text[], array['One Size']::text[]),
    ('pienza-laptop-cover', array['Black', 'Cognac']::text[], array['One Size']::text[]),
    ('roma-crossbody', array['Cognac', 'Black', 'Olive']::text[], array['One Size']::text[]),
    ('torino-travel-duffel', array['Black', 'Olive']::text[], array['One Size']::text[]),
    ('lucca-wallet', array['Cognac', 'Black']::text[], array['One Size']::text[]),
    ('siena-shoulder-bag', array['Cognac']::text[], array['One Size']::text[]),
    ('modena-toiletry-case', array['Black', 'Cognac']::text[], array['One Size']::text[]),
    ('como-weekender', array['Cognac', 'Black', 'Olive']::text[], array['One Size']::text[]),
    ('arezzo-key-case', array['Cognac', 'Black']::text[], array['One Size']::text[])
)
insert into public.product_variants (product_id, color, size)
select products.id, colors.color, sizes.size
from variant_seeds
join public.products on products.slug = variant_seeds.slug
cross join lateral unnest(variant_seeds.colors) as colors(color)
cross join lateral unnest(variant_seeds.sizes) as sizes(size)
on conflict (product_id, color, size) do nothing;

insert into public.inventory (variant_id, stock_on_hand)
select id, 0
from public.product_variants
on conflict (variant_id) do nothing;
