export const brand = {
  name: 'PELEINO FIRENZE',
  siteUrl: '',
  description: 'Timeless accessories, thoughtfully designed for modern living.',
  contactEmail: 'Contact details to be configured',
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
    eyebrow: 'THE CHRISTMAS GIFT EDIT',
    title: 'Joy, wrapped in colour.',
    copy: 'Vibrant bags and thoughtful details for the moments worth celebrating.',
    action: 'SHOP THE CHRISTMAS EDIT',
    href: '/collections/all',
    image: campaignImageUrl('19869755', 1800, 1300),
    mobileImage: campaignImageUrl('19869755', 900, 1000),
    imageAlt: 'A vivid red handbag and matching crossbody bag styled on green cushions',
    position: 'center 52%',
  },
  {
    eyebrow: 'A LITTLE MORE FESTIVE',
    title: 'A gift they’ll carry everywhere.',
    copy: 'Discover considered silhouettes in the season’s most joyful shades.',
    action: 'EXPLORE THE EDIT',
    href: '/collections/women',
    image: campaignImageUrl('8335273', 1800, 1300),
    mobileImage: campaignImageUrl('8335273', 900, 1000),
    imageAlt: 'An elegant assortment of pastel and dark handbags arranged together',
    position: 'center 54%',
  },
  {
    eyebrow: 'CHRISTMAS IN FULL COLOUR',
    title: 'A bag for every festive moment.',
    copy: 'A considered edit of standout bags for gifting, gatherings and winter escapes.',
    action: 'FIND THE PERFECT GIFT',
    href: '/pages/gifting',
    image: campaignImageUrl('21897313', 1800, 1300),
    mobileImage: campaignImageUrl('21897313', 900, 1000),
    imageAlt: 'A model surrounded by an assortment of vibrant handbags in a studio',
    position: 'center 50%',
  },
]

export const categories = [
  { name: 'Laptop Bags', image: campaignImageUrl('20318749', 800, 800) },
  { name: 'Card Cases', image: campaignImageUrl('4452393', 800, 800) },
  { name: 'Key Rings', image: campaignImageUrl('18889463', 800, 800) },
  { name: "Women's Wallets", image: 'https://images.pexels.com/photos/20015761/pexels-photo-20015761.png?auto=compress&cs=tinysrgb&w=800&h=800&fit=crop' },
  { name: 'Laptop Covers', image: campaignImageUrl('7742558', 800, 800) },
  { name: "Men's Wallets", image: campaignImageUrl('4452399', 800, 800) },
  { name: 'Key Cases', image: campaignImageUrl('15440423', 800, 800) },
  { name: 'Shoulder Bags', image: campaignImageUrl('22432992', 800, 800) },
]

export const products = [
  { name: 'The Firenze Shoulder Bag', image: imageUrl('photo-1584917865442-de89df76afd3'), price: '₹—' },
  { name: 'The Milano Card Case', image: imageUrl('photo-1627123424574-724758594e93'), price: '₹—' },
  { name: 'The Verona Backpack', image: imageUrl('photo-1553062407-98eeb64c6a62'), price: '₹—' },
  { name: 'The Toscana Tote', image: imageUrl('photo-1590874103328-eac38a683ce7'), price: '₹—' },
]
