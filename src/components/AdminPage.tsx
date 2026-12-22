import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft, Boxes, ChevronRight, ClipboardList, ImagePlus, Layers,
  LogOut, MessageSquare, Package, Plus, ShieldCheck, X, CreditCard,
  Bell, Users, KeyRound, PackageCheck,
} from 'lucide-react'
import { getSwatchColor, resolveSwatchColor } from '../data/site'
import { supabase } from '../services/supabase'
import { supportWhatsAppUrl, type CustomerQuery, type CustomerQueryStatus } from '../services/customer-queries'
import WebsiteContentEditor from './WebsiteContentEditor'
import AdminOperations from './AdminOperations'

const ADMIN_EMAIL = 'khanshakib0000@gmail.com'
const ADMIN_RECOVERY_REDIRECT = 'https://pelino-firenze-shop.vercel.app/admin?recovery=1'

type AdminSection = 'overview' | 'products' | 'inventory' | 'collections' | 'categories' | 'orders' | 'queries' | 'website'
  | 'payments' | 'shipping' | 'notifications' | 'integrations' | 'customers' | 'permissions' | 'audit'
type AccessState = 'checking' | 'login' | 'password-setup' | 'denied' | 'admin' | 'unavailable'

type AdminCategory = {
  id: string
  slug: string
  name: string
  is_active: boolean
  display_order: number
}

type AdminVariant = {
  id: string
  color: string
  size: string
  sku: string | null
  is_active: boolean
  inventory: { stock_on_hand: number; reserved_quantity: number }[] | { stock_on_hand: number; reserved_quantity: number } | null
}

type AdminProduct = {
  id: string
  category_id: string
  slug: string
  name: string
  description: string
  material: string
  collection_name: string
  collection_names: string[]
  tags: string[]
  images: string[]
  price_paise: number | null
  original_price_paise: number | null
  is_published: boolean
  display_order: number
  product_variants: AdminVariant[]
}

type AdminOrderItem = {
  id: string
  product_name: string
  product_slug: string
  color: string
  size: string
  quantity: number
  unit_price_paise: number
  line_total_paise: number
}

type AdminOrder = {
  id: string
  order_number: string
  status: 'placed' | 'cancelled' | 'fulfilled'
  payment_status: string
  subtotal_paise: number
  created_at: string
  customer_snapshot: { fullName?: string; email?: string; phoneE164?: string }
  shipping_address: {
    recipientName?: string
    line1?: string
    line2?: string
    city?: string
    state?: string
    postalCode?: string
  }
  order_items: AdminOrderItem[]
}

type VariantDraft = {
  id?: string
  color: string
  size: string
  sku: string
  stock: string
}

type ProductDraft = {
  id: string | null
  categoryId: string
  slug: string
  name: string
  description: string
  material: string
  collections: string[]
  tags: string
  images: string
  price: string
  originalPrice: string
  published: boolean
  displayOrder: string
  variants: VariantDraft[]
}

const formatMoney = (paise: number | null) => paise === null
  ? 'Not set'
  : new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(paise / 100)

const inventoryFor = (variant: AdminVariant) => Array.isArray(variant.inventory)
  ? variant.inventory[0] ?? null
  : variant.inventory

const toPaise = (value: string, label: string): number | null => {
  if (!value.trim()) return null
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(Math.round(amount * 100))) {
    throw new Error(`Enter a valid ${label}.`)
  }
  return Math.round(amount * 100)
}

const slugify = (value: string) => value
  .toLowerCase()
  .replace(/['’]/g, '')
  .replace(/&/g, 'and')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '')

const emptyDraft = (categoryId: string): ProductDraft => ({
  id: null,
  categoryId,
  slug: '',
  name: '',
  description: '',
  material: '',
  collections: [],
  tags: '',
  images: '',
  price: '',
  originalPrice: '',
  published: false,
  displayOrder: '0',
  variants: [{ color: '', size: 'One Size', sku: '', stock: '0' }],
})

function ProductEditor({
  draft,
  categories,
  collections,
  colors,
  sizes,
  busy,
  onChange,
  onSave,
  onCancel,
  onUpload,
}: {
  draft: ProductDraft
  categories: AdminCategory[]
  collections: string[]
  colors: string[]
  sizes: string[]
  busy: boolean
  onChange: (draft: ProductDraft) => void
  onSave: (event: React.FormEvent<HTMLFormElement>) => void
  onCancel: () => void
  onUpload: (file: File) => void
}) {
  const [collectionInput, setCollectionInput] = useState('')
  const update = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => {
    onChange({ ...draft, [key]: value })
  }
  const addCollection = () => {
    const collection = collectionInput.trim()
    if (!collection) return
    if (draft.collections.some((item) => item.toLowerCase() === collection.toLowerCase())) {
      setCollectionInput('')
      return
    }
    update('collections', [...draft.collections, collection])
    setCollectionInput('')
  }
  const updateVariant = (index: number, key: keyof VariantDraft, value: string) => {
    const variants = draft.variants.map((variant, variantIndex) =>
      variantIndex === index ? { ...variant, [key]: value } : variant,
    )
    update('variants', variants)
  }

  return (
    <form className="admin-editor" onSubmit={onSave}>
      <div className="admin-editor-heading">
        <div>
          <p className="admin-eyebrow">CATALOGUE</p>
          <h2>{draft.id ? 'Edit product' : 'Add product'}</h2>
        </div>
        <button type="button" className="admin-icon-button" onClick={onCancel} aria-label="Close product editor"><X size={18} /></button>
      </div>
      <div className="admin-form-grid">
        <label>Product name<input required value={draft.name} onChange={(event) => {
          const name = event.target.value
          onChange({ ...draft, name, slug: draft.id ? draft.slug : slugify(name) })
        }} autoComplete="off" /></label>
        <label>URL slug<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={draft.slug} onChange={(event) => update('slug', event.target.value)} /></label>
        <label>Category<select required value={draft.categoryId} onChange={(event) => update('categoryId', event.target.value)}>
          <option value="">Select category</option>
          {categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
        </select></label>
        <div className="admin-collection-field">
          <label htmlFor="admin-collection-input">Add a collection</label>
          <div className="admin-collection-add">
            <input id="admin-collection-input" list="admin-product-collections" value={collectionInput} onChange={(event) => setCollectionInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCollection() } }} placeholder="Choose an existing collection or enter a new one" />
            <button type="button" className="admin-outline-button" onClick={addCollection} disabled={!collectionInput.trim()}>Add</button>
          </div>
          <small>Select multiple existing collections or add a new name. A product needs at least one.</small>
          <div className="admin-collection-chips">
            {draft.collections.map((collection) => <span className="admin-collection-chip" key={collection}>{collection}<button type="button" aria-label={`Remove ${collection} collection`} onClick={() => update('collections', draft.collections.filter((item) => item !== collection))}><X size={13} /></button></span>)}
          </div>
          <datalist id="admin-product-collections">{collections.map((collection) => <option value={collection} key={collection} />)}</datalist>
        </div>
        <label>Material<input required value={draft.material} onChange={(event) => update('material', event.target.value)} placeholder="e.g. Full-grain leather" /></label>
        <label>Price (INR)<input type="number" min="0.01" step="0.01" value={draft.price} onChange={(event) => update('price', event.target.value)} placeholder="Leave blank until verified" /></label>
        <label>Original price (INR)<input type="number" min="0.01" step="0.01" value={draft.originalPrice} onChange={(event) => update('originalPrice', event.target.value)} /></label>
        <label>Display order<input type="number" min="0" step="1" value={draft.displayOrder} onChange={(event) => update('displayOrder', event.target.value)} /></label>
        <label className="admin-field-wide">Description<textarea required rows={3} value={draft.description} onChange={(event) => update('description', event.target.value)} /></label>
        <label className="admin-field-wide">Tags (comma separated)<input value={draft.tags} onChange={(event) => update('tags', event.target.value)} placeholder="everyday, gifting, leather" /></label>
        <label className="admin-field-wide">Image URLs (one per line)<textarea rows={3} value={draft.images} onChange={(event) => update('images', event.target.value)} placeholder="https://…" /></label>
        <label className="admin-field-wide admin-upload">
          <span><ImagePlus size={16} /> Upload image to product storage</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onUpload(file)
            event.currentTarget.value = ''
          }} />
          <small>JPG, PNG or WebP; maximum 10 MB. Uploaded images are public product assets.</small>
        </label>
      </div>
      <div className="admin-variants-heading">
        <div>
          <h3>Variants & inventory</h3>
          <p>One colour and one size per row. For Black/White in S/M, add Black/S, Black/M, White/S and White/M.</p>
        </div>
        <button type="button" className="admin-outline-button" onClick={() => update('variants', [...draft.variants, { color: '', size: '', sku: '', stock: '0' }])}><Plus size={15} /> Add variant row</button>
      </div>
      <div className="admin-variant-list">
        {draft.variants.map((variant, index) => <div className="admin-variant-row" key={variant.id ?? `new-${index}`}>
          <label>Colour name or HEX
            <div className="admin-colour-input">
              <input required list="admin-product-colors" autoComplete="off" aria-invalid={Boolean(variant.color.trim()) && !getSwatchColor(variant.color)} aria-describedby={`admin-variant-color-help-${index}`} value={variant.color} onChange={(event) => updateVariant(index, 'color', event.target.value)} placeholder="e.g. Black or #24211D" />
              <span className="admin-colour-swatch" aria-label={`Colour preview: ${variant.color || 'not set'}`} style={{ backgroundColor: resolveSwatchColor(variant.color) }} />
            </div>
            <small id={`admin-variant-color-help-${index}`} className={variant.color.trim() && !getSwatchColor(variant.color) ? 'admin-field-error' : undefined}>
              {variant.color.trim() && !getSwatchColor(variant.color)
                ? 'Enter one valid colour per row. Add another row for each additional colour.'
                : 'Use one colour name or HEX value; add a row for each colour/size pair.'}
            </small>
          </label>
          <label>Size<input required list="admin-product-sizes" autoComplete="off" value={variant.size} onChange={(event) => updateVariant(index, 'size', event.target.value)} placeholder="Choose or enter a size" /><small>Use one size per row; choose an existing size or type a new one.</small></label>
          <label>SKU<input value={variant.sku} onChange={(event) => updateVariant(index, 'sku', event.target.value)} /></label>
          <label>Stock<input required type="number" min="0" step="1" value={variant.stock} onChange={(event) => updateVariant(index, 'stock', event.target.value)} /></label>
          <button type="button" className="admin-icon-button" aria-label="Remove variant" disabled={draft.variants.length < 2} onClick={() => update('variants', draft.variants.filter((_, variantIndex) => variantIndex !== index))}><X size={16} /></button>
        </div>)}
      </div>
      <datalist id="admin-product-colors">{colors.map((color) => <option value={color} key={color} />)}</datalist>
      <datalist id="admin-product-sizes">{sizes.map((size) => <option value={size} key={size} />)}</datalist>
      <label className="admin-publish-toggle"><input type="checkbox" checked={draft.published} onChange={(event) => update('published', event.target.checked)} /> Publish this product on the storefront</label>
      <div className="admin-editor-actions"><button type="button" className="admin-outline-button" onClick={onCancel}>Cancel</button><button type="submit" className="admin-primary-button" disabled={busy || categories.length === 0}>{busy ? 'Saving…' : 'Save product'}</button></div>
    </form>
  )
}

export default function AdminPage() {
  const [access, setAccess] = useState<AccessState>(supabase ? 'checking' : 'unavailable')
  const [section, setSection] = useState<AdminSection>('overview')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [messageIsError, setMessageIsError] = useState(false)
  const [categories, setCategories] = useState<AdminCategory[]>([])
  const [products, setProducts] = useState<AdminProduct[]>([])
  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [customerQueries, setCustomerQueries] = useState<CustomerQuery[]>([])
  const [draft, setDraft] = useState<ProductDraft | null>(null)
  const [search, setSearch] = useState('')
  const [newCategory, setNewCategory] = useState('')
  const [collectionDrafts, setCollectionDrafts] = useState<Record<string, string>>({})
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({})
  const [passwordSetupRequired, setPasswordSetupRequired] = useState(() => {
    const authType = new URLSearchParams(window.location.hash.slice(1)).get('type')
    return new URLSearchParams(window.location.search).get('recovery') === '1'
      || authType === 'invite'
      || authType === 'recovery'
  })

  const refreshData = useCallback(async () => {
    if (!supabase) throw new Error('Supabase is not configured for this deployment.')
    const [categoryResult, productResult, orderResult, queryResult] = await Promise.all([
      supabase.from('categories')
        .select('id,slug,name,is_active,display_order')
        .order('display_order', { ascending: true }),
      supabase.from('products')
        .select('id,category_id,slug,name,description,material,collection_name,collection_names,tags,images,price_paise,original_price_paise,is_published,display_order,product_variants(id,color,size,sku,is_active,inventory(stock_on_hand,reserved_quantity))')
        .order('display_order', { ascending: true }),
      supabase.from('orders')
        .select('id,order_number,status,payment_status,subtotal_paise,created_at,customer_snapshot,shipping_address,order_items(id,product_name,product_slug,color,size,quantity,unit_price_paise,line_total_paise)')
        .order('created_at', { ascending: false }),
      supabase.from('customer_queries')
        .select('id,conversation_id,customer_name,contact_details,question,assistant_reply,intent,language,page_path,status,created_at')
        .order('created_at', { ascending: false })
        .limit(250),
    ])
    if (categoryResult.error) throw categoryResult.error
    if (productResult.error) throw productResult.error
    if (orderResult.error) throw orderResult.error
    if (queryResult.error) throw queryResult.error
    setCategories((categoryResult.data ?? []) as AdminCategory[])
    setProducts((productResult.data ?? []) as AdminProduct[])
    setOrders((orderResult.data ?? []) as AdminOrder[])
    setCustomerQueries((queryResult.data ?? []) as CustomerQuery[])
  }, [])

  const verifyCurrentAdmin = useCallback(async () => {
    if (!supabase) throw new Error('Supabase is not configured for this deployment.')
    const { data: isAdmin, error } = await supabase.rpc('is_store_admin')
    if (error) throw error
    if (isAdmin !== true) {
      setAccess('denied')
      return false
    }
    await refreshData()
    setAccess('admin')
    return true
  }, [refreshData])

  useEffect(() => {
    document.title = 'Admin Studio | PELEINO FIRENZE'
    if (!supabase) return
    let active = true
    void (async () => {
      try {
        const { data, error } = await supabase.auth.getSession()
        if (error) throw error
        if (!data.session) {
          if (active) setAccess('login')
          return
        }
        if (passwordSetupRequired) {
          if (active) setAccess('password-setup')
          return
        }
        const { data: isAdmin, error: adminError } = await supabase.rpc('is_store_admin')
        if (adminError) throw adminError
        if (!isAdmin) {
          if (active) setAccess('denied')
          return
        }
        await refreshData()
        if (active) setAccess('admin')
      } catch (error) {
        if (active) {
          setMessage(error instanceof Error ? error.message : 'Admin access could not be verified.')
          setMessageIsError(true)
          setAccess('login')
        }
      }
    })()
    return () => { active = false }
  }, [passwordSetupRequired, refreshData])

  const collections = useMemo(() => {
    const counts = new Map<string, number>()
    for (const product of products) {
      for (const collection of product.collection_names) {
        const name = collection.trim()
        if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
      }
    }
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [products])

  const existingColors = useMemo(() => [...new Set(products.flatMap((product) =>
    product.product_variants.filter((variant) => variant.is_active).map((variant) => variant.color.trim()).filter(Boolean),
  ))].sort((a, b) => a.localeCompare(b)), [products])

  const existingSizes = useMemo(() => [...new Set(products.flatMap((product) =>
    product.product_variants.filter((variant) => variant.is_active).map((variant) => variant.size.trim()).filter(Boolean),
  ))].sort((a, b) => a.localeCompare(b)), [products])

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return products
    return products.filter((product) =>
      `${product.name} ${product.slug} ${product.collection_names.join(' ')} ${product.tags.join(' ')}`.toLowerCase().includes(query),
    )
  }, [products, search])

  const notify = (text: string, isError = false) => {
    setMessage(text)
    setMessageIsError(isError)
  }

  const handleAuth = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    setBusy(true)
    notify('')
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: ADMIN_EMAIL, password })
      if (error) throw error
      const allowed = await verifyCurrentAdmin()
      if (!allowed) {
        notify('This verified account is not on the store admin allowlist.', true)
        return
      }
      setPassword('')
      notify('Secure admin access verified.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Admin sign-in failed.', true)
    } finally {
      setBusy(false)
    }
  }

  const setAccountPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    if (password.length < 12) {
      notify('Choose a password with at least 12 characters.', true)
      return
    }
    if (password !== confirmPassword) {
      notify('The passwords do not match.', true)
      return
    }
    setBusy(true)
    notify('')
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      window.history.replaceState({}, '', '/admin')
      setPasswordSetupRequired(false)
      setPassword('')
      setConfirmPassword('')
      const allowed = await verifyCurrentAdmin()
      if (allowed) notify('Password saved. Admin access verified.')
      else notify('Password saved, but this account is not on the store admin allowlist.', true)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'The password could not be saved.', true)
    } finally {
      setBusy(false)
    }
  }

  const sendPasswordReset = async () => {
    if (!supabase) return
    setBusy(true)
    notify('')
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(ADMIN_EMAIL, {
        redirectTo: ADMIN_RECOVERY_REDIRECT,
      })
      if (error) throw error
      notify('If the admin account is registered, a password setup link has been sent to its email.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'A password setup link could not be sent.', true)
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    if (!supabase) return
    setBusy(true)
    try {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      setAccess('login')
      setProducts([])
      setCategories([])
      setOrders([])
      notify('You have signed out.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Sign out failed.', true)
    } finally {
      setBusy(false)
    }
  }

  const beginEdit = (product?: AdminProduct) => {
    if (!product) {
      setDraft(emptyDraft(categories.find((category) => category.is_active)?.id ?? ''))
      return
    }
    setDraft({
      id: product.id,
      categoryId: product.category_id,
      slug: product.slug,
      name: product.name,
      description: product.description,
      material: product.material,
      collections: [...product.collection_names],
      tags: product.tags.join(', '),
      images: product.images.join('\n'),
      price: product.price_paise === null ? '' : (product.price_paise / 100).toFixed(2),
      originalPrice: product.original_price_paise === null ? '' : (product.original_price_paise / 100).toFixed(2),
      published: product.is_published,
      displayOrder: String(product.display_order),
      variants: product.product_variants.filter((variant) => variant.is_active).map((variant) => ({
        id: variant.id,
        color: variant.color,
        size: variant.size,
        sku: variant.sku ?? '',
        stock: String(inventoryFor(variant)?.stock_on_hand ?? 0),
      })),
    })
  }

  const saveProduct = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase || !draft) return
    setBusy(true)
    notify('')
    try {
      if (!draft.categoryId) throw new Error('Choose a product category.')
      const selectedCollections = [...new Map(draft.collections.map((name) => [name.trim().toLowerCase(), name.trim()])).values()].filter(Boolean)
      if (!selectedCollections.length) throw new Error('Add at least one collection.')
      if (!draft.variants.length) throw new Error('Add at least one product variant.')
      const pricePaise = toPaise(draft.price, 'price')
      const originalPricePaise = toPaise(draft.originalPrice, 'original price')
      if (pricePaise !== null && originalPricePaise !== null && originalPricePaise < pricePaise) {
        throw new Error('The original price cannot be lower than the selling price.')
      }
      const displayOrder = Number(draft.displayOrder)
      if (!Number.isSafeInteger(displayOrder) || displayOrder < 0) throw new Error('Enter a valid display order.')
      const combinations = new Set<string>()
      const variants = draft.variants.map((variant) => {
        const stock = Number(variant.stock)
        if (!variant.color.trim() || !variant.size.trim()) throw new Error('Each variant needs a colour and size.')
        if (!getSwatchColor(variant.color)) throw new Error(`Use a colour name or valid CSS/HEX value for "${variant.color}".`)
        if (!Number.isSafeInteger(stock) || stock < 0) throw new Error('Variant stock must be a whole number at or above zero.')
        const color = variant.color.trim()
        const size = variant.size.trim()
        const combination = `${color.toLowerCase()}\u0000${size.toLowerCase()}`
        if (combinations.has(combination)) throw new Error(`The ${color} / ${size} combination is listed more than once.`)
        combinations.add(combination)
        return { ...variant, color, size, sku: variant.sku.trim(), stock }
      })
      const productPayload = {
        category_id: draft.categoryId,
        slug: draft.slug.trim(),
        name: draft.name.trim(),
        description: draft.description.trim(),
        material: draft.material.trim(),
        collection_names: selectedCollections,
        collection_name: selectedCollections[0],
        tags: draft.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        images: draft.images.split(/\r?\n/).map((image) => image.trim()).filter(Boolean),
        price_paise: pricePaise,
        original_price_paise: originalPricePaise,
        is_published: draft.published,
        display_order: displayOrder,
      }
      let productId = draft.id
      if (productId) {
        const { error } = await supabase.from('products').update(productPayload).eq('id', productId)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('products').insert(productPayload).select('id').single()
        if (error) throw error
        productId = data.id
      }

      const { data: priorVariants, error: priorError } = await supabase
        .from('product_variants')
        .select('id')
        .eq('product_id', productId)
      if (priorError) throw priorError
      const retainedIds = new Set(variants.flatMap((variant) => variant.id ? [variant.id] : []))
      const removedIds = (priorVariants ?? []).map((variant) => variant.id).filter((id) => !retainedIds.has(id))
      if (removedIds.length) {
        const { error } = await supabase.from('product_variants').update({ is_active: false }).in('id', removedIds)
        if (error) throw error
      }

      for (const variant of variants) {
        const { data: savedVariant, error: variantError } = await supabase
          .from('product_variants')
          .upsert({
            product_id: productId,
            color: variant.color,
            size: variant.size,
            sku: variant.sku || null,
            is_active: true,
          }, { onConflict: 'product_id,color,size' })
          .select('id')
          .single()
        if (variantError) throw variantError
        const { data: currentInventory, error: inventoryReadError } = await supabase
          .from('inventory')
          .select('reserved_quantity')
          .eq('variant_id', savedVariant.id)
          .maybeSingle()
        if (inventoryReadError) throw inventoryReadError
        if (variant.stock < (currentInventory?.reserved_quantity ?? 0)) {
          throw new Error(`Stock for ${variant.color} / ${variant.size} cannot be lower than already reserved stock.`)
        }
        const inventoryMutation = currentInventory
          ? await supabase.from('inventory').update({ stock_on_hand: variant.stock, updated_at: new Date().toISOString() }).eq('variant_id', savedVariant.id)
          : await supabase.from('inventory').insert({ variant_id: savedVariant.id, stock_on_hand: variant.stock })
        if (inventoryMutation.error) throw inventoryMutation.error
      }
      await refreshData()
      setDraft(null)
      notify('Product and inventory saved.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'The product could not be saved.', true)
    } finally {
      setBusy(false)
    }
  }

  const uploadImage = async (file: File) => {
    if (!supabase || !draft) return
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
    if (!allowedTypes.has(file.type) || file.size > 10 * 1024 * 1024) {
      notify('Choose a JPG, PNG or WebP image smaller than 10 MB.', true)
      return
    }
    setBusy(true)
    notify('')
    try {
      const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const storagePath = `${crypto.randomUUID()}.${extension}`
      const { error } = await supabase.storage.from('product-images').upload(storagePath, file, {
        upsert: false,
        contentType: file.type,
      })
      if (error) throw error
      const { data } = supabase.storage.from('product-images').getPublicUrl(storagePath)
      setDraft((current) => current ? {
        ...current,
        images: [current.images.trim(), data.publicUrl].filter(Boolean).join('\n'),
      } : current)
      notify('Image uploaded. Save the product to publish the image URL.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Image upload failed.', true)
    } finally {
      setBusy(false)
    }
  }

  const createCategory = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    const name = newCategory.trim()
    const slug = slugify(name)
    if (!name || !slug) {
      notify('Enter a valid category name.', true)
      return
    }
    setBusy(true)
    notify('')
    try {
      const { error } = await supabase.from('categories').insert({
        name,
        slug,
        display_order: categories.length,
      })
      if (error) throw error
      setNewCategory('')
      await refreshData()
      notify('Category created.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Category could not be created.', true)
    } finally {
      setBusy(false)
    }
  }

  const toggleCategory = async (category: AdminCategory) => {
    if (!supabase) return
    setBusy(true)
    notify('')
    try {
      const { error } = await supabase.from('categories').update({ is_active: !category.is_active }).eq('id', category.id)
      if (error) throw error
      await refreshData()
      notify(category.is_active ? 'Category hidden from the storefront.' : 'Category is active again.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Category status could not be changed.', true)
    } finally {
      setBusy(false)
    }
  }

  const renameCollection = async (currentName: string) => {
    if (!supabase) return
    const nextName = (collectionDrafts[currentName] ?? currentName).trim()
    if (!nextName || nextName === currentName) return
    setBusy(true)
    notify('')
    try {
      const { error } = await supabase.rpc('rename_product_collection', {
        current_name: currentName,
        next_name: nextName,
      })
      if (error) throw error
      await refreshData()
      notify(`Collection renamed to ${nextName}.`)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Collection could not be renamed.', true)
    } finally {
      setBusy(false)
    }
  }

  const saveStock = async (variant: AdminVariant) => {
    if (!supabase) return
    const inventory = inventoryFor(variant)
    const raw = stockDrafts[variant.id] ?? String(inventory?.stock_on_hand ?? 0)
    const stock = Number(raw)
    if (!Number.isSafeInteger(stock) || stock < (inventory?.reserved_quantity ?? 0)) {
      notify('Stock must be a whole number and cannot be lower than reserved units.', true)
      return
    }
    setBusy(true)
    notify('')
    try {
      const { error } = await supabase.from('inventory')
        .update({ stock_on_hand: stock, updated_at: new Date().toISOString() })
        .eq('variant_id', variant.id)
      if (error) throw error
      await refreshData()
      notify('Inventory updated.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Inventory could not be updated.', true)
    } finally {
      setBusy(false)
    }
  }

  const updateOrder = async (orderId: string, status: AdminOrder['status']) => {
    if (!supabase) return
    setBusy(true)
    notify('')
    try {
      const { error } = await supabase.from('orders').update({ status }).eq('id', orderId)
      if (error) throw error
      await refreshData()
      notify('Order status updated.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Order status could not be updated.', true)
    } finally {
      setBusy(false)
    }
  }

  const updateCustomerQuery = async (queryId: string, status: CustomerQueryStatus) => {
    if (!supabase) return
    setBusy(true)
    notify('')
    try {
      const { error } = await supabase.from('customer_queries').update({ status }).eq('id', queryId)
      if (error) throw error
      await refreshData()
      notify('Customer query status updated.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Customer query status could not be updated.', true)
    } finally {
      setBusy(false)
    }
  }

  if (access === 'unavailable') {
    return <main className="admin-gate"><section className="admin-login-card"><ShieldCheck size={30} /><h1>Admin Studio</h1><p>Supabase is not configured for this deployment.</p><a className="admin-primary-button" href="/">Return to store</a></section></main>
  }

  if (access === 'checking') {
    return <main className="admin-gate"><section className="admin-login-card"><ShieldCheck size={30} /><p>Checking secure admin access…</p></section></main>
  }

  if (access === 'password-setup') {
    return <main className="admin-gate">
      <section className="admin-login-card">
        <div className="admin-login-mark"><ShieldCheck size={25} /></div>
        <p className="admin-eyebrow">SECURE YOUR ADMIN ACCOUNT</p>
        <h1>Set your password</h1>
        <p className="admin-login-copy">Choose a unique password for the verified admin account.</p>
        {message && <p className={`admin-alert${messageIsError ? ' is-error' : ''}`} role={messageIsError ? 'alert' : 'status'}>{message}</p>}
        <form className="admin-auth-form" onSubmit={setAccountPassword}>
          <label>New password<input required type="password" autoComplete="new-password" minLength={12} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <label>Confirm new password<input required type="password" autoComplete="new-password" minLength={12} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>
          <button className="admin-primary-button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Set password securely'}</button>
        </form>
        <p className="admin-login-footnote">Use at least 12 characters. Your password is sent directly to Supabase Auth and is never shown in the storefront or chat.</p>
      </section>
    </main>
  }

  if (access !== 'admin') {
    return <main className="admin-gate">
      <section className="admin-login-card">
        <a className="admin-back-link" href="/"><ArrowLeft size={15} /> Back to store</a>
        <div className="admin-login-mark"><ShieldCheck size={25} /></div>
        <p className="admin-eyebrow">PRIVATE STORE CONTROL</p>
        <h1>Admin Studio</h1>
        <p className="admin-login-copy">Sign in is restricted to the verified store admin account.</p>
        <div className="admin-email-badge">{ADMIN_EMAIL}</div>
        {access === 'denied' && <p className="admin-alert is-error" role="alert">This signed-in account is not authorized to view store administration.</p>}
        {message && <p className={`admin-alert${messageIsError ? ' is-error' : ''}`} role={messageIsError ? 'alert' : 'status'}>{message}</p>}
        <form className="admin-auth-form" onSubmit={handleAuth}>
          <label>Password<input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <button className="admin-primary-button" type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Sign in securely'}</button>
        </form>
        <button className="admin-mode-switch" type="button" disabled={busy} onClick={sendPasswordReset}>Email me a password setup link</button>
        {access === 'denied' && <button className="admin-mode-switch" type="button" onClick={signOut} disabled={busy}>Sign out of this account</button>}
        <p className="admin-login-footnote">Admin accounts are provisioned in Supabase Auth for this verified email only. Public self-registration is disabled; row-level security protects store data outside this page too.</p>
      </section>
    </main>
  }

  const totalStock = products.flatMap((product) => product.product_variants)
    .reduce((sum, variant) => sum + (inventoryFor(variant)?.stock_on_hand ?? 0), 0)
  const placedOrders = orders.filter((order) => order.status === 'placed').length
  const newCustomerQueries = customerQueries.filter((query) => query.status === 'new').length
  const pageTitle: Record<AdminSection, string> = {
    overview: 'Overview',
    products: 'Products',
    inventory: 'Inventory',
    collections: 'Collections',
    categories: 'Categories',
    orders: 'Orders & fulfilment',
    queries: 'Customer queries',
    website: 'Website content',
    payments: 'Payments & refunds',
    shipping: 'Shipment operations',
    notifications: 'Notification queue',
    integrations: 'Integration health',
    customers: 'Customer directory',
    permissions: 'Administrator roles',
    audit: 'Audit log',
  }
  const nav: { id: AdminSection; label: string; icon: typeof Package }[] = [
    { id: 'overview', label: 'Overview', icon: Layers },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'inventory', label: 'Inventory', icon: Boxes },
    { id: 'collections', label: 'Collections', icon: Layers },
    { id: 'categories', label: 'Categories', icon: ChevronRight },
    { id: 'orders', label: 'Orders', icon: ClipboardList },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'shipping', label: 'Shipping', icon: PackageCheck },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'queries', label: 'Customer queries', icon: MessageSquare },
    { id: 'website', label: 'Website', icon: ImagePlus },
    { id: 'integrations', label: 'Integrations', icon: KeyRound },
    { id: 'permissions', label: 'Access control', icon: ShieldCheck },
    { id: 'audit', label: 'Audit log', icon: ClipboardList },
  ]

  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <a className="admin-brand" href="/" aria-label="PELEINO FIRENZE Admin Studio"><img src="/pelino-logo.png" alt="PELEINO FIRENZE" /><small>ADMIN STUDIO</small></a>
      <p className="admin-nav-label">WORKSPACE</p>
      <nav className="admin-nav" aria-label="Admin sections">
        {nav.map(({ id, label, icon: Icon }) => <button type="button" key={id} className={section === id ? 'active' : ''} onClick={() => { setSection(id); setDraft(null) }}><Icon size={17} />{label}{id === 'orders' && placedOrders > 0 && <span>{placedOrders}</span>}{id === 'queries' && newCustomerQueries > 0 && <span>{newCustomerQueries}</span>}</button>)}
      </nav>
      <div className="admin-sidebar-bottom"><a href="/"><ArrowLeft size={15} /> View storefront</a><button type="button" onClick={signOut} disabled={busy}><LogOut size={15} /> Sign out</button></div>
    </aside>
    <main className="admin-main">
      <header className="admin-topbar">
        <div><p className="admin-eyebrow">STORE CONTROL</p><h1>{pageTitle[section]}</h1></div>
        <div className="admin-user-chip"><span><ShieldCheck size={16} /></span><div><strong>Administrator</strong><small>{ADMIN_EMAIL}</small></div></div>
      </header>
      {message && <p className={`admin-alert admin-toast${messageIsError ? ' is-error' : ''}`} role={messageIsError ? 'alert' : 'status'}>{message}</p>}
      {section === 'overview' && <section className="admin-section">
        <div className="admin-welcome"><div><p className="admin-eyebrow">WELCOME BACK</p><h2>Your store, at a glance.</h2><p>Manage the catalogue, stock and order fulfilment from one secure workspace.</p></div><div className="admin-welcome-icon"><ShieldCheck size={34} /></div></div>
        <div className="admin-stat-grid">
          <article><span>Catalogue</span><strong>{products.length}</strong><small>Total products</small></article>
          <article><span>Live storefront</span><strong>{products.filter((product) => product.is_published).length}</strong><small>Published products</small></article>
          <article><span>Order queue</span><strong>{placedOrders}</strong><small>Awaiting fulfilment</small></article>
          <article><span>On hand</span><strong>{totalStock}</strong><small>Units in inventory</small></article>
        </div>
        <div className="admin-panel">
          <div className="admin-panel-heading"><div><p className="admin-eyebrow">LATEST ACTIVITY</p><h2>Recent orders</h2></div><button className="admin-text-button" onClick={() => setSection('orders')}>View all <ChevronRight size={15} /></button></div>
          {orders.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th></tr></thead><tbody>{orders.slice(0, 5).map((order) => <tr key={order.id}><td>{order.order_number}</td><td>{order.customer_snapshot.fullName || 'Customer'}<small>{order.customer_snapshot.email}</small></td><td>{new Date(order.created_at).toLocaleDateString('en-IN')}</td><td>{formatMoney(order.subtotal_paise)}</td><td><span className={`admin-status ${order.status}`}>{order.status}</span></td></tr>)}</tbody></table></div> : <p className="admin-empty">New customer orders will appear here.</p>}
        </div>
      </section>}
      {section === 'products' && <section className="admin-section">
        <div className="admin-panel-heading"><div><p className="admin-eyebrow">CATALOGUE</p><h2>Products</h2><p className="admin-subtitle">Edit product details, pricing, visibility, variants and stock.</p></div><button className="admin-primary-button" onClick={() => beginEdit()}><Plus size={16} /> Add product</button></div>
        {draft && <ProductEditor draft={draft} categories={categories} collections={collections.map(([name]) => name)} colors={existingColors} sizes={existingSizes} busy={busy} onChange={setDraft} onSave={saveProduct} onCancel={() => setDraft(null)} onUpload={uploadImage} />}
        <div className="admin-search"><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products, collections or tags" aria-label="Search products" /><span>{visibleProducts.length} products</span></div>
        <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Product</th><th>Category</th><th>Collection</th><th>Price</th><th>Variants / stock</th><th>Status</th><th /></tr></thead><tbody>
          {visibleProducts.map((product) => {
            const stock = product.product_variants.reduce((sum, variant) => sum + (inventoryFor(variant)?.stock_on_hand ?? 0), 0)
            return <tr key={product.id}><td className="admin-product-cell">{product.images[0] ? <img src={product.images[0]} alt="" /> : <span className="admin-product-placeholder"><Package size={18} /></span>}<div><strong>{product.name}</strong><small>/{product.slug}</small></div></td><td>{categories.find((category) => category.id === product.category_id)?.name ?? 'Unknown'}</td><td>{product.collection_names.join(', ')}</td><td>{formatMoney(product.price_paise)}</td><td>{product.product_variants.length} / {stock}</td><td><span className={`admin-status ${product.is_published ? 'published' : 'draft'}`}>{product.is_published ? 'Published' : 'Draft'}</span></td><td><button className="admin-outline-button compact" onClick={() => beginEdit(product)}>Edit</button></td></tr>
          })}
        </tbody></table></div>
      </section>}
      {section === 'inventory' && <section className="admin-section">
        <div className="admin-panel-heading"><div><p className="admin-eyebrow">STOCK CONTROL</p><h2>Inventory</h2><p className="admin-subtitle">On-hand stock cannot be reduced below units already reserved for orders.</p></div></div>
        <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Product</th><th>Colour</th><th>Size</th><th>SKU</th><th>Reserved</th><th>On hand</th><th /></tr></thead><tbody>
          {products.flatMap((product) => product.product_variants.filter((variant) => variant.is_active).map((variant) => {
            const inventory = inventoryFor(variant)
            return <tr key={variant.id}><td>{product.name}</td><td>{variant.color}</td><td>{variant.size}</td><td>{variant.sku || '—'}</td><td>{inventory?.reserved_quantity ?? 0}</td><td><input className="admin-stock-input" type="number" min={inventory?.reserved_quantity ?? 0} step="1" aria-label={`On-hand stock for ${product.name} ${variant.color} ${variant.size}`} value={stockDrafts[variant.id] ?? String(inventory?.stock_on_hand ?? 0)} onChange={(event) => setStockDrafts((current) => ({ ...current, [variant.id]: event.target.value }))} /></td><td><button className="admin-outline-button compact" disabled={busy} onClick={() => saveStock(variant)}>Save</button></td></tr>
          }))}</tbody></table></div>
      </section>}
      {section === 'collections' && <section className="admin-section">
        <div className="admin-panel-heading"><div><p className="admin-eyebrow">CURATED WORLDS</p><h2>Collections</h2><p className="admin-subtitle">Collections are product-driven. Rename one here to update every product assigned to it.</p></div></div>
        <div className="admin-collection-grid">{collections.map(([name, count]) => <form className="admin-collection-card" key={name} onSubmit={(event) => { event.preventDefault(); void renameCollection(name) }}><span className="admin-collection-icon"><Layers size={18} /></span><div><strong>{name}</strong><small>{count} {count === 1 ? 'product' : 'products'}</small></div><label className="sr-only" htmlFor={`collection-${slugify(name)}`}>Rename {name}</label><input id={`collection-${slugify(name)}`} value={collectionDrafts[name] ?? name} onChange={(event) => setCollectionDrafts((current) => ({ ...current, [name]: event.target.value }))} /><button className="admin-outline-button compact" type="submit" disabled={busy}>Rename</button></form>)}</div>
        {!collections.length && <p className="admin-empty">Add a collection name to a product to create your first collection.</p>}
      </section>}
      {section === 'categories' && <section className="admin-section">
        <div className="admin-panel-heading"><div><p className="admin-eyebrow">SHOP STRUCTURE</p><h2>Categories</h2><p className="admin-subtitle">Inactive categories are hidden from public navigation without deleting product history.</p></div></div>
        <form className="admin-add-category" onSubmit={createCategory}><label>New category<input required value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder="e.g. Travel Accessories" /></label><button className="admin-primary-button" disabled={busy}><Plus size={15} /> Add category</button></form>
        <div className="admin-category-grid">{categories.map((category) => <article className="admin-category-card" key={category.id}><span className="admin-category-icon"><Layers size={17} /></span><div><strong>{category.name}</strong><small>/{category.slug}</small></div><span className={`admin-status ${category.is_active ? 'published' : 'draft'}`}>{category.is_active ? 'Active' : 'Hidden'}</span><button className="admin-outline-button compact" disabled={busy} onClick={() => toggleCategory(category)}>{category.is_active ? 'Hide' : 'Activate'}</button></article>)}</div>
      </section>}
      {section === 'orders' && <section className="admin-section">
        <div className="admin-panel-heading"><div><p className="admin-eyebrow">CUSTOMER CARE</p><h2>Orders & fulfilment</h2><p className="admin-subtitle">Record fulfilment status manually. No carrier or payment provider is connected.</p></div></div>
        {orders.length ? <div className="admin-orders">{orders.map((order) => <article className="admin-order-card" key={order.id}>
          <header><div><p className="admin-eyebrow">{new Date(order.created_at).toLocaleString('en-IN')}</p><h3>{order.order_number}</h3></div><span className={`admin-status ${order.status}`}>{order.status}</span></header>
          <div className="admin-order-info"><div><strong>{order.customer_snapshot.fullName || 'Customer'}</strong><span>{order.customer_snapshot.email || 'No email'} · {order.customer_snapshot.phoneE164 || 'No phone'}</span></div><div><strong>Delivery address</strong><span>{[order.shipping_address.line1, order.shipping_address.line2, order.shipping_address.city, order.shipping_address.state, order.shipping_address.postalCode].filter(Boolean).join(', ') || 'Address snapshot unavailable'}</span></div></div>
          <div className="admin-order-items">{order.order_items.map((item) => <div key={item.id}><span>{item.product_name} · {item.color} / {item.size} × {item.quantity}</span><strong>{formatMoney(item.line_total_paise)}</strong></div>)}</div>
          <footer><div><strong>{formatMoney(order.subtotal_paise)}</strong><small>Payment: {order.payment_status.replaceAll('_', ' ')}</small></div><label>Status<select value={order.status} disabled={busy} onChange={(event) => updateOrder(order.id, event.target.value as AdminOrder['status'])}><option value="placed">Placed</option><option value="fulfilled">Fulfilled</option><option value="cancelled">Cancelled</option></select></label></footer>
        </article>)}</div> : <p className="admin-empty">There are no orders to fulfil yet.</p>}
      </section>}
      {section === 'queries' && <section className="admin-section">
        <div className="admin-panel-heading">
          <div><p className="admin-eyebrow">CUSTOMER CARE</p><h2>Customer queries</h2><p className="admin-subtitle">Questions sent from the storefront assistant, with its suggested replies and customer contact details.</p></div>
          <a className="admin-primary-button" href={supportWhatsAppUrl('Hello PELEINO FIRENZE, I am following up on a customer query.')} target="_blank" rel="noreferrer">WhatsApp · +91 79800 74936</a>
        </div>
        {customerQueries.length ? <div className="admin-query-list">{customerQueries.map((query) => (
          <article className="admin-query-card" key={query.id}>
            <header>
              <div><p className="admin-eyebrow">{new Date(query.created_at).toLocaleString('en-IN')} · {query.intent.replaceAll('_', ' ')}</p><h3>{query.customer_name || 'Website visitor'}</h3></div>
              <label>Status<select value={query.status} disabled={busy} onChange={(event) => updateCustomerQuery(query.id, event.target.value as CustomerQueryStatus)}><option value="new">New</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></label>
            </header>
            <div className="admin-query-contact">
              <span>{query.contact_details || 'No follow-up contact provided'}</span>
              <span>{query.language.toUpperCase()} · {query.page_path}</span>
            </div>
            <div className="admin-query-messages">
              <div><strong>Customer asked</strong><p>{query.question}</p></div>
              <div><strong>Assistant suggested</strong><p>{query.assistant_reply}</p></div>
            </div>
            <a className="admin-text-button" href={supportWhatsAppUrl(`Hello PELEINO FIRENZE, I am following up on query ${query.id.slice(0, 8)}.`)} target="_blank" rel="noreferrer">Open WhatsApp support <ChevronRight size={15} /></a>
          </article>
        ))}</div> : <p className="admin-empty">Customer questions from the storefront assistant will appear here.</p>}
      </section>}
      {(['payments', 'shipping', 'notifications', 'integrations', 'customers', 'permissions', 'audit'] as const).includes(section as 'payments' | 'shipping' | 'notifications' | 'integrations' | 'customers' | 'permissions' | 'audit') &&
        <AdminOperations
          section={section as 'payments' | 'shipping' | 'notifications' | 'integrations' | 'customers' | 'permissions' | 'audit'}
          notify={notify}
        />}
      {section === 'website' && <WebsiteContentEditor notify={notify} />}
      <footer className="admin-footer"><span>Private admin workspace · Supabase RLS protected</span><span>© 2026 PELEINO FIRENZE</span></footer>
    </main>
  </div>
}
