import { brand as defaultBrand, categories as defaultCategories, heroSlides as defaultHeroSlides } from '../data/site'
import { supabase } from './supabase'

export type SiteBrand = typeof defaultBrand & { logo: string }
export type SiteCategory = { name: string; image: string }
export type HeroSlide = (typeof defaultHeroSlides)[number]

export type HomeSection = {
  id: string
  kind: 'categories' | 'products' | 'collections' | 'editorial' | 'features' | 'store' | 'story' | 'benefits' | 'newsletter' | 'custom'
  enabled: boolean
  eyebrow: string
  title: string
  copy: string
  image: string
  mobileImage: string
  imageAlt: string
  action: string
  href: string
  items: { number: string; title: string; copy: string; href: string }[]
}

export type InformationPage = { slug: string; title: string; eyebrow: string; paragraphs: string[] }
export type FooterLink = { label: string; path: string }
export type FooterColumn = { heading: string; links: FooterLink[] }

export type SiteContent = {
  brand: SiteBrand
  announcements: string[]
  heroSlides: HeroSlide[]
  categories: SiteCategory[]
  homeSections: HomeSection[]
  pages: InformationPage[]
  footer: { columns: FooterColumn[]; copyright: string }
}

const section = (
  id: string,
  kind: HomeSection['kind'],
  eyebrow: string,
  title: string,
  copy = '',
  image = '',
  imageAlt = '',
  action = '',
  href = '',
  items: HomeSection['items'] = [],
): HomeSection => ({
  id, kind, enabled: true, eyebrow, title, copy, image, mobileImage: image, imageAlt, action, href, items,
})

export const defaultSiteContent: SiteContent = {
  brand: { ...defaultBrand, logo: '/pelino-logo.png' },
  announcements: [
    'Premium Leather Craftsmanship.',
    'Shipping charges are not configured.',
    'Discover the PELEINO FIRENZE Collection.',
  ],
  heroSlides: defaultHeroSlides,
  categories: defaultCategories,
  homeSections: [
    section('shop-by-category', 'categories', 'SHOP BY CATEGORY', 'Shop by category'),
    section('signature-products', 'products', 'THE PELEINO SIGNATURE', 'Thoughtful bags for everyday life', '', '', '', 'SHOP ALL BAGS', '/collections/all'),
    section('collections', 'collections', 'PELEINO FIRENZE', 'Find the bag that feels like you.'),
    section('brand-story-links', 'editorial', 'THE PELEINO FIRENZE STORY', 'Your day. Your way.', 'We design bags to bring thoughtful form and function to everyday life—pieces that feel considered, personal and ready to go wherever you do.', '/images/hero/hero-womens-tote.png', 'A woman reaching into a cognac leather handbag', 'DISCOVER THE COLLECTION', '/collections/all', [
      { number: '01', title: 'Backpacks', copy: 'Room for wherever the day takes you.', href: '/collections/backpacks' },
      { number: '02', title: 'Sling Bags', copy: 'Keep what matters close at hand.', href: '/collections/sling-bags' },
      { number: '03', title: "Ladies' Bags", copy: 'A considered shape for your everyday.', href: '/collections/ladies-bags' },
    ]),
    section('the-promise', 'features', 'THE PELEINO FIRENZE PROMISE', 'Made for a life well lived', '', '', '', '', '', [
      { number: '01', title: 'PREMIUM MATERIALS', copy: 'Thoughtfully selected materials and refined finishing.', href: '' },
      { number: '02', title: 'CRAFTED WITH PRECISION', copy: 'Attention to detail, functionality and timeless design.', href: '' },
      { number: '03', title: 'DESIGNED FOR EVERYDAY', copy: 'Functional essentials that complement modern lifestyles.', href: '' },
    ]),
    section('collection-banner', 'store', 'THE LEATHER COLLECTION', 'A piece for every journey.', 'Discover leather bags and everyday essentials, made to move with you.', '/images/hero/hero-mens-messenger.png', 'Leather bags and accessories displayed in a boutique', 'SHOP ALL BAGS', '/collections/all'),
    section('our-story', 'story', 'OUR STORY', 'Crafted to Become Timeless.', 'PELEINO FIRENZE is guided by a simple idea: everyday bags should feel as considered as the moments they carry.', '/images/hero/hero-mens-crossbody.png', 'Leather wallet being stitched by hand on a craft table', 'DISCOVER OUR PHILOSOPHY', '#footer'),
    section('brand-benefits', 'benefits', 'The PELEINO FIRENZE difference', '', '', '', '', '', '', [
      { number: 'gem', title: 'CONSIDERED MATERIALS', copy: 'Refined textures and thoughtful finishes.', href: '' },
      { number: 'ruler', title: 'TIMELESS DESIGN', copy: 'Clean silhouettes with lasting appeal.', href: '' },
      { number: 'briefcase', title: 'EVERYDAY FUNCTION', copy: 'Thoughtful details for modern routines.', href: '' },
      { number: 'gift', title: 'CARRY WHAT MATTERS', copy: 'Room for the essentials you bring along.', href: '' },
      { number: 'heart', title: 'THE PELEINO FEEL', copy: 'Warm neutrals with a quietly distinctive finish.', href: '' },
    ]),
    section('newsletter', 'newsletter', 'THE PELEINO FIRENZE WORLD', 'Find your everyday signature.'),
  ],
  pages: [
    { slug: 'about', title: 'About PELEINO FIRENZE', eyebrow: 'PELEINO FIRENZE', paragraphs: ['At PELEINO FIRENZE, we believe exceptional accessories are defined by thoughtful design, refined materials and attention to every detail.', 'We are building a considered collection of timeless essentials for modern living. Product and company details will be updated as the brand catalogue is finalised.'] },
    { slug: 'contact', title: 'Contact Us', eyebrow: 'PELEINO FIRENZE', paragraphs: ['Our address is listed below.', 'Email and telephone details will be added once confirmed.'] },
    { slug: 'faq', title: 'Frequently Asked Questions', eyebrow: 'PELEINO FIRENZE', paragraphs: ['When will orders open? We are preparing the catalogue and checkout experience.', 'How do I check delivery? PIN code estimates will be available after shipping services are configured.', 'Can I return an item? Return terms will be published before orders open.'] },
    { slug: 'privacy', title: 'Privacy Policy', eyebrow: 'PELEINO FIRENZE', paragraphs: ['Checkout stores the name, mobile number, email address, delivery address and order details needed to process an order. The storefront assistant may also store customer questions, suggested replies and optional contact details in the customer-care inbox so the team can respond. Magic Checkout uses mobile OTP verification through Supabase Auth; guest checkout does not require OTP or registration.', 'This notice is not a complete privacy policy. Before accepting public orders, publish verified business contact details, retention periods, data-subject rights and the applicable legal basis for processing.'] },
    { slug: 'terms', title: 'Terms & Conditions', eyebrow: 'PELEINO FIRENZE', paragraphs: ['Orders can be recorded only for products with verified prices and available inventory. No online payment, tax calculation or shipping service is currently connected.', 'Publish complete terms of sale, delivery charges, cancellation and return rules before accepting public orders.'] },
    { slug: 'shipping', title: 'Shipping Policy', eyebrow: 'PELEINO FIRENZE', paragraphs: ['Shipping partners, delivery estimates and rates are not yet configured.', 'Verified shipping information will be provided before orders can be placed.'] },
    { slug: 'returns', title: 'Returns & Refunds', eyebrow: 'PELEINO FIRENZE', paragraphs: ['Returns, exchanges and refunds are not yet available because order fulfilment has not been configured.', 'Full policy details will be published before commerce launches.'] },
    { slug: 'leather-care', title: 'Leather Care Guide', eyebrow: 'PELEINO FIRENZE', paragraphs: ['Keep leather away from prolonged moisture and direct heat. Wipe gently with a soft, dry cloth.', 'Always follow the care instructions supplied with the finished product. Product-specific care guidance will be added when materials are verified.'] },
    { slug: 'gifting', title: 'Corporate Gifting', eyebrow: 'PELEINO FIRENZE', paragraphs: ['We are preparing corporate gifting options. Contact and order details will be configured before this service opens.', 'Please revisit this page for verified collection and enquiry information.'] },
    { slug: 'sale', title: 'Sale', eyebrow: 'PELEINO FIRENZE', paragraphs: ['No sale products or discount offers are configured. Pricing and promotions will be published only after they are verified.'] },
  ],
  footer: {
    columns: [
      { heading: 'SHOP', links: defaultCategories.map(({ name }) => ({ label: name, path: `/collections/${name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-')}` })) },
      { heading: 'CUSTOMER SUPPORT', links: [['About Us', '/pages/about'], ['Contact Us', '/pages/contact'], ['FAQs', '/pages/faq'], ['Track Order', '/track-order'], ['Corporate Gifting', '/pages/gifting'], ['My Account', '/account'], ['Order History', '/account/orders']].map(([label, path]) => ({ label, path })) },
      { heading: 'POLICIES', links: [['Shipping Policy', '/pages/shipping'], ['Returns & Refunds', '/pages/returns'], ['Privacy Policy', '/pages/privacy'], ['Terms & Conditions', '/pages/terms'], ['Leather Care Guide', '/pages/leather-care']].map(([label, path]) => ({ label, path })) },
    ],
    copyright: '© 2026 PELEINO FIRENZE. All rights reserved.',
  },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function stringValue(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback
}

function safeHref(value: unknown, fallback: string): string {
  const href = stringValue(value, fallback).trim()
  return href.startsWith('/') && !href.startsWith('//')
    || href.startsWith('#')
    || /^(https:\/\/|mailto:)/i.test(href)
    ? href
    : fallback
}

function safeImage(value: unknown, fallback: string): string {
  const image = stringValue(value, fallback).trim()
  return image.startsWith('/') && !image.startsWith('//')
    || /^https:\/\//i.test(image)
    ? image
    : fallback
}

export function normalizeSiteContent(value: unknown): SiteContent {
  if (!isRecord(value)) return defaultSiteContent
  const content = value
  const fallback = defaultSiteContent
  const brandValue = isRecord(content.brand) ? content.brand : {}
  const socialValue = isRecord(brandValue.socialLinks) ? brandValue.socialLinks : {}
  const footerValue = isRecord(content.footer) ? content.footer : {}
  const announcements = Array.isArray(content.announcements)
    ? content.announcements.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : fallback.announcements
  const heroSlides = (Array.isArray(content.heroSlides) ? content.heroSlides : fallback.heroSlides)
    .filter(isRecord)
    .map((slide, index) => {
      const base = fallback.heroSlides[index] ?? fallback.heroSlides[0]
      return {
        eyebrow: stringValue(slide.eyebrow, base.eyebrow),
        title: stringValue(slide.title, base.title),
        copy: stringValue(slide.copy, base.copy),
        action: stringValue(slide.action, base.action),
        href: safeHref(slide.href, base.href),
        image: safeImage(slide.image, base.image),
        mobileImage: safeImage(slide.mobileImage, base.mobileImage),
        imageAlt: stringValue(slide.imageAlt, base.imageAlt),
        position: stringValue(slide.position, base.position),
      }
    })
  const categories = (Array.isArray(content.categories) ? content.categories : fallback.categories)
    .filter(isRecord)
    .map((category, index) => ({
      name: stringValue(category.name, fallback.categories[index]?.name ?? 'Category'),
      image: safeImage(category.image, fallback.categories[index]?.image ?? ''),
    }))
  const sectionKinds = new Set<HomeSection['kind']>(['categories', 'products', 'collections', 'editorial', 'features', 'store', 'story', 'benefits', 'newsletter', 'custom'])
  const homeSections = (Array.isArray(content.homeSections) ? content.homeSections : fallback.homeSections)
    .filter(isRecord)
    .map((homeSection, index) => {
      const base = fallback.homeSections.find((item) => item.id === homeSection.id) ?? fallback.homeSections[index]
      const kind = typeof homeSection.kind === 'string' && sectionKinds.has(homeSection.kind as HomeSection['kind'])
        ? homeSection.kind as HomeSection['kind']
        : base?.kind ?? 'custom'
      const baseSection = base ?? {
        id: `section-${index}`, kind, enabled: true, eyebrow: '', title: '', copy: '',
        image: '', mobileImage: '', imageAlt: '', action: '', href: '', items: [],
      }
      const items = (Array.isArray(homeSection.items) ? homeSection.items : baseSection.items)
        .filter(isRecord)
        .map((item, itemIndex) => {
          const baseItem = baseSection.items[itemIndex]
          return {
            number: stringValue(item.number, baseItem?.number ?? String(itemIndex + 1)),
            title: stringValue(item.title, baseItem?.title ?? ''),
            copy: stringValue(item.copy, baseItem?.copy ?? ''),
            href: safeHref(item.href, baseItem?.href ?? ''),
          }
        })
      return {
        id: stringValue(homeSection.id, baseSection.id),
        kind,
        enabled: typeof homeSection.enabled === 'boolean' ? homeSection.enabled : baseSection.enabled,
        eyebrow: stringValue(homeSection.eyebrow, baseSection.eyebrow),
        title: stringValue(homeSection.title, baseSection.title),
        copy: stringValue(homeSection.copy, baseSection.copy),
        image: safeImage(homeSection.image, baseSection.image),
        mobileImage: safeImage(homeSection.mobileImage, baseSection.mobileImage),
        imageAlt: stringValue(homeSection.imageAlt, baseSection.imageAlt),
        action: stringValue(homeSection.action, baseSection.action),
        href: safeHref(homeSection.href, baseSection.href),
        items,
      }
    })
  const pages = (Array.isArray(content.pages) ? content.pages : fallback.pages)
    .filter(isRecord)
    .map((page, index) => {
      const base = fallback.pages.find((item) => item.slug === page.slug) ?? fallback.pages[index]
      return {
        slug: stringValue(page.slug, base?.slug ?? `page-${index + 1}`),
        title: stringValue(page.title, base?.title ?? 'New page'),
        eyebrow: stringValue(page.eyebrow, base?.eyebrow ?? ''),
        paragraphs: Array.isArray(page.paragraphs)
          ? page.paragraphs.filter((paragraph): paragraph is string => typeof paragraph === 'string')
          : base?.paragraphs ?? [],
      }
    })
  const columns = (Array.isArray(footerValue.columns) ? footerValue.columns : fallback.footer.columns)
    .filter(isRecord)
    .map((column, index) => ({
      heading: stringValue(column.heading, fallback.footer.columns[index]?.heading ?? 'LINKS'),
      links: (Array.isArray(column.links) ? column.links : fallback.footer.columns[index]?.links ?? [])
        .filter(isRecord)
      .map((link) => ({ label: stringValue(link.label, ''), path: safeHref(link.path, '/') })),
    }))
  const socialLinks = {
    instagram: safeHref(socialValue.instagram, ''),
    facebook: safeHref(socialValue.facebook, ''),
    youtube: safeHref(socialValue.youtube, ''),
  }
  return {
    brand: {
      name: stringValue(brandValue.name, fallback.brand.name),
      siteUrl: safeHref(brandValue.siteUrl, fallback.brand.siteUrl),
      description: stringValue(brandValue.description, fallback.brand.description),
      contactAddress: stringValue(brandValue.contactAddress, fallback.brand.contactAddress),
      contactPhone: stringValue(brandValue.contactPhone, fallback.brand.contactPhone),
      socialLinks,
      logo: safeImage(brandValue.logo, fallback.brand.logo),
    },
    announcements: announcements.length ? announcements : fallback.announcements,
    heroSlides: heroSlides.length ? heroSlides : fallback.heroSlides,
    categories,
    homeSections,
    pages,
    footer: {
      columns,
      copyright: stringValue(footerValue.copyright, fallback.footer.copyright),
    },
  }
}

export async function loadSiteContent(): Promise<SiteContent> {
  if (!supabase) return defaultSiteContent
  const { data, error } = await supabase.from('site_content').select('content').eq('id', 'storefront').maybeSingle()
  if (error) throw error
  return data ? normalizeSiteContent(data.content) : defaultSiteContent
}

export async function saveSiteContent(content: SiteContent): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { error } = await supabase.from('site_content').upsert({ id: 'storefront', content }, { onConflict: 'id' })
  if (error) throw error
}
