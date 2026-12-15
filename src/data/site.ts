export const brand = {
  name: 'PELEINO FIRENZE',
  siteUrl: '',
  description: 'PELEINO FIRENZE creates thoughtfully designed bags for everyday journeys.',
  contactAddress: 'Via di Santo Spirito 12, 50125 FI, Italia',
  contactPhone: 'Phone details to be configured',
  socialLinks: {
    instagram: '',
    facebook: '',
    youtube: '',
  },
}

export const imageUrl = (id: string, width = 1200) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=82`

export const campaignImageUrl = (id: string, width: number, height: number) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${width}&h=${height}&fit=crop`

export const swatchColors: Record<string, string> = {
  Cognac: '#9a6748',
  Black: '#24211d',
  Olive: '#6e7353',
}

export function getSwatchColor(value: string): string | null {
  const color = value.trim()
  if (!color) return null

  const namedColor = Object.entries(swatchColors)
    .find(([name]) => name.toLowerCase() === color.toLowerCase())?.[1]
  if (namedColor) return namedColor
  if (typeof CSS !== 'undefined' && CSS.supports('color', color)) return color
  return null
}

export function resolveSwatchColor(value: string): string {
  return getSwatchColor(value) ?? '#d8d1c5'
}

export const heroSlides = [
  {
    eyebrow: 'PELEINO FIRENZE',
    title: 'Carry your day with confidence.',
    copy: 'Crafted in supple leather for city days and journeys beyond.',
    action: 'SHOP SLING BAGS',
    href: '/collections/sling-bags',
    image: '/images/hero/hero-mens-messenger.png',
    mobileImage: '/images/hero/hero-mens-messenger.png',
    imageAlt: 'A man carrying a brown leather messenger bag',
    position: 'center center',
  },
  {
    eyebrow: 'DESIGNED FOR EVERYDAY',
    title: 'Firenze, at your side.',
    copy: 'A hands-free leather essential inspired by the streets of Firenze.',
    action: 'SHOP SLING BAGS',
    href: '/collections/sling-bags',
    image: '/images/hero/hero-mens-crossbody.png',
    mobileImage: '/images/hero/hero-mens-crossbody.png',
    imageAlt: 'A man wearing a tan leather crossbody bag in front of the Colosseum',
    position: 'center center',
  },
  {
    eyebrow: 'THE PELEINO SIGNATURE',
    title: 'A little elegance, everywhere.',
    copy: 'Room for everything, finished with a timeless touch.',
    action: 'SHOP LADIES’ BAGS',
    href: '/collections/ladies-bags',
    image: '/images/hero/hero-womens-tote.png',
    mobileImage: '/images/hero/hero-womens-tote.png',
    imageAlt: 'A woman carrying a large brown leather tote bag',
    position: '65% center',
  },
]

export const categories = [
  { name: 'Backpacks', image: imageUrl('photo-1553062407-98eeb64c6a62', 800) },
  { name: 'Sling Bags', image: imageUrl('photo-1584917865442-de89df76afd3', 800) },
  { name: "Ladies' Bags", image: imageUrl('photo-1590874103328-eac38a683ce7', 800) },
]

export const products = [
  { name: 'The Firenze Shoulder Bag', image: imageUrl('photo-1584917865442-de89df76afd3'), price: '₹—' },
  { name: 'The Milano Card Case', image: imageUrl('photo-1627123424574-724758594e93'), price: '₹—' },
  { name: 'The Verona Backpack', image: imageUrl('photo-1553062407-98eeb64c6a62'), price: '₹—' },
  { name: 'The Toscana Tote', image: imageUrl('photo-1590874103328-eac38a683ce7'), price: '₹—' },
]
