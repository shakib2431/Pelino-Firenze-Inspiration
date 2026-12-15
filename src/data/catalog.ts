import { imageUrl } from './site'

export type CatalogProduct = {
  id: string
  slug: string
  name: string
  category: string
  tags: string[]
  collection: string
  collections: string[]
  price: number | null
  originalPrice: number | null
  description: string
  material: string
  colors: string[]
  sizes: string[]
  availability: 'unconfigured'
  images: string[]
}

const imageSets = [
  ['photo-1584917865442-de89df76afd3', 'photo-1590874103328-eac38a683ce7'],
  ['photo-1627123424574-724758594e93', 'photo-1614179689702-355944cd0918'],
  ['photo-1553062407-98eeb64c6a62', 'photo-1553531384-cc64ac80f931'],
  ['photo-1590874103328-eac38a683ce7', 'photo-1590874103328-eac38a683ce7'],
  ['photo-1496181133206-80ce9b88a853', 'photo-1498050108023-c5249f4df085'],
  ['photo-1584917865442-de89df76afd3', 'photo-1590874103328-eac38a683ce7'],
  ['photo-1553062407-98eeb64c6a62', 'photo-1553531384-cc64ac80f931'],
  ['photo-1627123424574-724758594e93', 'photo-1614179689702-355944cd0918'],
  ['photo-1590874103328-eac38a683ce7', 'photo-1584917865442-de89df76afd3'],
  ['photo-1590874103328-eac38a683ce7', 'photo-1590874103328-eac38a683ce7'],
  ['photo-1553531384-cc64ac80f931', 'photo-1553062407-98eeb64c6a62'],
  ['photo-1614179689702-355944cd0918', 'photo-1627123424574-724758594e93'],
]

const seeds: [string, string, string, string, string[]][] = [
  ['firenze-shoulder-bag', 'The Firenze Shoulder Bag', 'women', 'Darling', ['shoulder-bags', 'handbags', 'new-arrivals']],
  ['milano-card-case', 'The Milano Card Case', 'accessories', 'Luxury Essentials', ['card-cases', 'cases', 'best-sellers']],
  ['verona-backpack', 'The Verona Backpack', 'men', 'Transit', ['backpacks', 'best-sellers']],
  ['toscana-tote', 'The Toscana Tote', 'women', 'Everyday Essentials', ['tote-bags', 'new-arrivals']],
  ['pienza-laptop-cover', 'The Pienza Laptop Cover', 'accessories', '9 to 9', ['laptop-covers', 'laptop-and-ipad-covers', 'accessories']],
  ['roma-crossbody', 'The Roma Crossbody Bag', 'women', 'Botanica', ['crossbody-bags', 'sling-bags', 'handbags']],
  ['torino-travel-duffel', 'The Torino Travel Duffel', 'travel', 'Transit', ['duffel-bags', 'travel']],
  ['lucca-wallet', 'The Lucca Wallet', 'men', 'Luxury Essentials', ['wallets', 'mens-wallets', 'best-sellers']],
  ['siena-shoulder-bag', 'The Siena Shoulder Bag', 'women', 'Suede Stories', ['shoulder-bags', 'handbags', 'new-arrivals']],
  ['modena-toiletry-case', 'The Modena Toiletry Case', 'travel', 'Transit', ['toiletry-bags', 'makeup-and-jewellery-organisers', 'travel']],
  ['como-weekender', 'The Como Weekender', 'travel', 'Luxury Essentials', ['duffel-bags', 'travel', 'bundles']],
  ['arezzo-key-case', 'The Arezzo Key Case', 'accessories', 'Everyday Essentials', ['key-cases', 'key-rings', 'cases']],
]

const previewColors = [
  ['Cognac', 'Black'],
  ['Cognac', 'Black', 'Olive'],
  ['Black', 'Olive'],
  ['Cognac', 'Black'],
  ['Black', 'Cognac'],
  ['Cognac', 'Black', 'Olive'],
  ['Black', 'Olive'],
  ['Cognac', 'Black'],
  ['Cognac'],
  ['Black', 'Cognac'],
  ['Cognac', 'Black', 'Olive'],
  ['Cognac', 'Black'],
]

export const catalog: CatalogProduct[] = seeds.map(([slug, name, category, collection, tags], index) => ({
  id: slug,
  slug,
  name,
  category,
  tags,
  collection,
  collections: [collection],
  price: null,
  originalPrice: null,
  description: 'A considered everyday essential, designed with a clean silhouette and thoughtful functionality.',
  material: 'Material details to be confirmed.',
  colors: previewColors[index],
  sizes: ['One Size'],
  availability: 'unconfigured',
  images: imageSets[index].map((image) => imageUrl(image, 1200)),
}))

export const categoryLabels: Record<string, string> = {
  men: 'Men',
  women: 'Women',
  accessories: 'Accessories',
  travel: 'Travel',
  collections: 'Collections',
  backpacks: 'Backpacks',
  'sling-bags': 'Sling Bags',
  'ladies-bags': "Ladies' Bags",
}

export const productBySlug = (slug: string) => catalog.find((product) => product.slug === slug)
