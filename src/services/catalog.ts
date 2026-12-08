import { catalog, type CatalogProduct } from '../data/catalog'
import { supabase } from './supabase'

type ProductRow = {
  slug: string
  name: string
  description: string
  material: string
  collection_name: string
  collection_names: string[]
  tags: string[]
  images: string[]
  price_paise: number | string | null
  original_price_paise: number | string | null
  category: { slug: string } | { slug: string }[] | null
  variants: { color: string; size: string }[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isProductRow(value: unknown): value is ProductRow {
  if (!isRecord(value)) return false
  const category = value.category
  const validCategory = isRecord(category)
    ? typeof category.slug === 'string'
    : Array.isArray(category) && category.every((entry) => isRecord(entry) && typeof entry.slug === 'string')
  const validPrice = (price: unknown) =>
    price === null || typeof price === 'number' || typeof price === 'string'

  return typeof value.slug === 'string'
    && typeof value.name === 'string'
    && typeof value.description === 'string'
    && typeof value.material === 'string'
    && typeof value.collection_name === 'string'
    && Array.isArray(value.collection_names) && value.collection_names.every((collection) => typeof collection === 'string')
    && Array.isArray(value.tags) && value.tags.every((tag) => typeof tag === 'string')
    && Array.isArray(value.images) && value.images.every((image) => typeof image === 'string')
    && validPrice(value.price_paise)
    && validPrice(value.original_price_paise)
    && validCategory
    && Array.isArray(value.variants)
    && value.variants.every((variant) => isRecord(variant)
      && typeof variant.color === 'string'
      && typeof variant.size === 'string')
}

function priceInPaise(value: number | string | null, slug: string): number | null {
  if (value === null) return null
  const price = Number(value)
  if (!Number.isSafeInteger(price) || price <= 0) {
    throw new Error(`The catalogue contains an invalid price for ${slug}.`)
  }
  return price
}

export async function loadCatalog(): Promise<{ products: CatalogProduct[]; source: 'preview' | 'supabase' }> {
  if (!supabase) return { products: catalog, source: 'preview' }

  const { data, error } = await supabase
    .from('products')
    .select(`
      slug,
      name,
      description,
      material,
      collection_name,
      collection_names,
      tags,
      images,
      price_paise,
      original_price_paise,
      category:categories!inner(slug),
      variants:product_variants(color, size)
    `)
    .eq('is_published', true)
    .order('display_order', { ascending: true })

  if (error) throw new Error(`The live product catalogue could not be loaded: ${error.message}`)
  if (!Array.isArray(data) || !data.every(isProductRow)) {
    throw new Error('The live product catalogue returned data in an unexpected format.')
  }

  const products = data.map((row): CatalogProduct => {
    const category = Array.isArray(row.category) ? row.category[0] : row.category
    if (!category) throw new Error(`The catalogue product ${row.slug} has no active category.`)

    return {
      id: row.slug,
      slug: row.slug,
      name: row.name,
      category: category.slug,
      tags: row.tags,
      collection: row.collection_names[0] ?? row.collection_name,
      collections: row.collection_names.length ? row.collection_names : [row.collection_name],
      price: priceInPaise(row.price_paise, row.slug),
      originalPrice: priceInPaise(row.original_price_paise, row.slug),
      description: row.description,
      material: row.material,
      colors: [...new Set(row.variants.map((variant) => variant.color))],
      sizes: [...new Set(row.variants.map((variant) => variant.size))],
      availability: 'unconfigured',
      images: row.images,
    }
  })

  return { products, source: 'supabase' }
}
