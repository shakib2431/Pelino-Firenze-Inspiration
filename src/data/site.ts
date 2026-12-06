export const brand = {
  name: 'PELINO FIRENZA',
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

export const heroSlides = [
  {
    eyebrow: 'THE DAILY EDIT',
    title: 'Carry the everyday, beautifully.',
    copy: 'Thoughtful silhouettes and considered details, made for the moments that make a day.',
    action: 'EXPLORE WOMEN',
    href: '/collections/women',
    image: campaignImageUrl('27174573', 1800, 1300),
    mobileImage: campaignImageUrl('27174573', 900, 1400),
    imageAlt: 'Dark brown leather handbag with light handles in a warm studio setting',
    position: 'center 52%',
  },
  {
    eyebrow: 'MADE FOR THE MILES',
    title: 'A little more room for the journey.',
    copy: 'Discover practical companions for the journeys ahead and everything in between.',
    action: 'EXPLORE TRAVEL',
    href: '/collections/travel',
    image: campaignImageUrl('4577119', 1800, 1300),
    mobileImage: campaignImageUrl('4577119', 900, 1400),
    imageAlt: 'Travel bags arranged on a bed, ready for a journey',
    position: 'center 50%',
  },
  {
    eyebrow: 'THE FINISHING TOUCH',
    title: 'Details that stay with you.',
    copy: 'A considered edit of small essentials, designed to be reached for every day.',
    action: 'SHOP ACCESSORIES',
    href: '/collections/accessories',
    image: campaignImageUrl('4452393', 1800, 1300),
    mobileImage: campaignImageUrl('4452393', 900, 1400),
    imageAlt: 'Handcrafted leather wallets and a vintage camera on a wooden surface',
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
