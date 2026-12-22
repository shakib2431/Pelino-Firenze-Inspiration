import { useMemo, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Check, ChevronRight, Grid2X2, Grid3X3, Heart, List, Minus, Plus,
  Search, ShoppingBag, X, ZoomIn,
} from 'lucide-react'
import { categoryLabels, type CatalogProduct } from '../data/catalog'
import { resolveSwatchColor } from '../data/site'
import { useLocalization } from '../localization-context'
import { translate as t } from '../i18n'
import type { SiteContent } from '../services/site-content'
import {
  normalizePhoneNumber,
  collectRazorpayPayment,
  requestShippingQuote,
  requestMagicCode,
  startCheckoutSession,
  submitOrder,
  verifyRazorpayPayment,
  verifyMagicCode,
  type CheckoutMode,
  type CheckoutSession,
  type OrderSubmission,
  type PaymentMethod,
  type SavedAddress,
} from '../services/commerce'

export type CartLine = { productId: string; quantity: number; color: string; size: string }
type CheckoutForm = Pick<OrderSubmission, 'email' | 'phone' | 'fullName' | 'address' | 'addressLine2' | 'city' | 'state' | 'pinCode'>

type Props = {
  path: string
  search: string
  navigate: (path: string) => void
  cart: CartLine[]
  wishlist: string[]
  recentlyViewed: string[]
  setCart: (cart: CartLine[]) => void
  setWishlist: (wishlist: string[]) => void
  products: CatalogProduct[]
  checkoutReady: boolean
  catalogNotice: string
  siteContent: SiteContent
}

const productPath = (product: CatalogProduct) => `/products/${product.slug}`
const collectionSlug = (value: string) => value
  .toLowerCase()
  .replace(/['’]/g, '')
  .replace(/&/g, 'and')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '')
const storefrontCollections = [
  ['backpacks', 'Backpacks'],
  ['sling-bags', 'Sling Bags'],
  ['ladies-bags', "Ladies' Bags"],
] as const
const matchesCollection = (product: CatalogProduct, slug: string) => {
  if (slug === 'backpacks') return product.tags.includes(slug)
  if (slug === 'sling-bags') return product.tags.includes(slug)
  if (slug === 'ladies-bags') return product.category === 'women' || product.tags.includes(slug)
  return product.category === slug || product.tags.includes(slug) || product.collections.some((collection) => collectionSlug(collection) === slug)
}
const productCollection = (product: CatalogProduct) =>
  storefrontCollections.find(([slug]) => matchesCollection(product, slug))?.[0] ?? 'all'

function PageTitle({ eyebrow, title, copy, level = 1 }: { eyebrow?: string; title: string; copy?: string; level?: 1 | 2 }) {
  const Heading = level === 1 ? 'h1' : 'h2'
  return <header className="commerce-title">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<Heading>{title}</Heading>{copy && <p>{copy}</p>}</header>
}

function ProductCard({ product, navigate, wishlist, setWishlist }: {
  product: CatalogProduct
  navigate: Props['navigate']
  wishlist: string[]
  setWishlist: Props['setWishlist']
}) {
  const { formatMoney } = useLocalization()
  const saved = wishlist.includes(product.id)
  return (
    <article className="catalog-card">
      <button className="catalog-photo" onClick={() => navigate(productPath(product))} aria-label={`View ${product.name}`}>
        <img src={product.images[0]} alt={product.name} loading="lazy" />
      </button>
      <button className={`catalog-heart${saved ? ' is-saved' : ''}`} aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'}
        onClick={() => setWishlist(saved ? wishlist.filter((id) => id !== product.id) : [...wishlist, product.id])}>
        <Heart size={18} fill={saved ? 'currentColor' : 'none'} />
      </button>
      <button className="catalog-name" onClick={() => navigate(productPath(product))}>{product.name}</button>
      <p className="catalog-price">{product.price === null ? t('pricePending') : formatMoney(product.price / 100)}</p>
      <div className="catalog-swatches" role="group" aria-label={`Preview colours: ${product.colors.join(', ')}`}>
        {product.colors.map((color) => (
          <span key={color} title={color} style={{ backgroundColor: resolveSwatchColor(color) }} />
        ))}
      </div>
      <p className="catalog-availability">{t('availabilityPending')}</p>
    </article>
  )
}

function ListingPage({ products, title, navigate, wishlist, setWishlist }: {
  products: CatalogProduct[]
  title: string
  navigate: Props['navigate']
  wishlist: string[]
  setWishlist: Props['setWishlist']
}) {
  const [sort, setSort] = useState('popular')
  const [category, setCategory] = useState('')
  const [color, setColor] = useState('')
  const [columns, setColumns] = useState(3)
  const [page, setPage] = useState(1)
  const pageSize = 8
  const availableColors = [...new Set(products.flatMap((product) => product.colors))]
  const filtered = useMemo(() => {
    const list = products.filter((product) =>
      (!color || product.colors.includes(color)) &&
      (!category || matchesCollection(product, category)),
    )
    if (sort === 'newest') list.reverse()
    if (sort === 'price-low' || sort === 'price-high') {
      list.sort((a, b) => {
        if (a.price === null || b.price === null) return 0
        return sort === 'price-low' ? a.price - b.price : b.price - a.price
      })
    }
    return list
  }, [products, color, category, sort])
  const shown = filtered.slice((page - 1) * pageSize, page * pageSize)

  return (
    <div className="commerce-page listing-page">
      <PageTitle title={title} />
      <div className="listing-toolbar">
        <div className="grid-view-options" role="group" aria-label="Product grid density">
          <button type="button" className={columns === 2 ? 'selected' : ''} aria-label="Two columns" aria-pressed={columns === 2} onClick={() => setColumns(2)}><Grid2X2 size={17} /></button>
          <button type="button" className={columns === 3 ? 'selected' : ''} aria-label="Three columns" aria-pressed={columns === 3} onClick={() => setColumns(3)}><Grid3X3 size={17} /></button>
          <button type="button" className={columns === 4 ? 'selected' : ''} aria-label="Four columns" aria-pressed={columns === 4} onClick={() => setColumns(4)}><List size={18} /></button>
        </div>
        <span className="listing-count">{filtered.length} preview pieces</span>
        <div className="listing-actions">
          <label><span>Sort by</span><select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1) }}>
            <option value="popular">Featured order</option><option value="newest" disabled>Newest (data pending)</option>
            <option value="price-low" disabled>Price: low to high (data pending)</option><option value="price-high" disabled>Price: high to low (data pending)</option>
          </select></label>
        </div>
      </div>
      <div className="listing-layout">
        <aside className="filter-panel" aria-label="Collection filters">
          <details className="filter-group" open>
            <summary>Availability</summary>
            <label className="filter-switch"><input type="checkbox" disabled /><span className="switch-track" aria-hidden="true" /><span>In stock only</span></label>
            <p className="filter-note">Inventory data pending</p>
          </details>
          <details className="filter-group" open>
            <summary>Price</summary>
            <p className="filter-note">Price filtering will be available when verified prices are configured.</p>
          </details>
          <details className="filter-group" open>
            <summary>Colour</summary>
            <div className="filter-colour-options">
              {availableColors.map((value) => (
                <button
                  type="button"
                  key={value}
                  className={`colour-swatch${color === value ? ' is-selected' : ''}`}
                  aria-label={`Filter by ${value}`}
                  aria-pressed={color === value}
                  title={value}
                  onClick={() => { setColor(color === value ? '' : value); setPage(1) }}
                >
                  <span style={{ backgroundColor: resolveSwatchColor(value) }} />
                </button>
              ))}
            </div>
            {color && <button type="button" className="filter-clear-colour" onClick={() => { setColor(''); setPage(1) }}>Clear colour</button>}
          </details>
          <details className="filter-group">
            <summary>Category</summary>
            <label className="filter-select-label">Category
              <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1) }}>
                <option value="">All categories</option>
                {storefrontCollections.filter(([slug]) => products.some((product) => matchesCollection(product, slug))).map(([slug, label]) => <option value={slug} key={slug}>{label}</option>)}
              </select>
            </label>
          </details>
          <details className="filter-group">
            <summary>Material</summary>
            <p className="filter-note">Material details pending</p>
          </details>
          <button className="filter-reset" onClick={() => { setColor(''); setCategory(''); setPage(1) }}>CLEAR FILTERS</button>
        </aside>
        <div className="catalog-results">
          {shown.length ? <div className={`catalog-grid catalog-grid-${columns}`}>{shown.map((product) => <ProductCard key={product.id} product={product} navigate={navigate} wishlist={wishlist} setWishlist={setWishlist} />)}</div>
            : <div className="empty-state"><p>No pieces match these filters.</p><button className="text-link" onClick={() => { setColor(''); setCategory(''); setPage(1) }}>CLEAR FILTERS</button></div>}
          {filtered.length > pageSize && <nav className="pagination" aria-label="Pagination">
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>PREVIOUS</button><span>{page} / {Math.ceil(filtered.length / pageSize)}</span>
            <button disabled={page * pageSize >= filtered.length} onClick={() => setPage(page + 1)}>NEXT</button>
          </nav>}
        </div>
      </div>
    </div>
  )
}

function ProductPage({ product, products, navigate, cart, setCart, wishlist, setWishlist, recentlyViewed }: {
  product: CatalogProduct
  products: CatalogProduct[]
  navigate: Props['navigate']
  cart: CartLine[]
  setCart: Props['setCart']
  wishlist: string[]
  setWishlist: Props['setWishlist']
  recentlyViewed: string[]
}) {
  const { formatMoney } = useLocalization()
  const [imageIndex, setImageIndex] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [color, setColor] = useState(product.colors[0])
  const [size, setSize] = useState(product.sizes[0])
  const [pin, setPin] = useState('')
  const [pinMessage, setPinMessage] = useState('')
  const [added, setAdded] = useState(false)
  const saved = wishlist.includes(product.id)

  const addCurrentVariantToCart = () => {
    const found = cart.find((line) => line.productId === product.id && line.color === color && line.size === size)
    setCart(found
      ? cart.map((line) => line === found ? { ...line, quantity: line.quantity + quantity } : line)
      : [...cart, { productId: product.id, quantity, color, size }])
  }
  const addItem = () => {
    addCurrentVariantToCart()
    setAdded(true)
    window.setTimeout(() => setAdded(false), 2400)
  }
  const checkPin = (event: React.FormEvent) => {
    event.preventDefault()
    setPinMessage(/^\d{6}$/.test(pin) ? 'Delivery estimates will be available when shipping is configured.' : 'Enter a valid 6-digit PIN code.')
  }

  return (
    <div className="commerce-page product-page">
      <nav className="breadcrumbs"><button onClick={() => navigate('/')}>{t('home')}</button><ChevronRight size={14} /><button onClick={() => navigate(`/collections/${productCollection(product)}`)}>{categoryLabels[productCollection(product)] || 'Shop All'}</button><ChevronRight size={14} /><span>{product.name}</span></nav>
      <div className="product-detail">
        <div className="product-gallery">
          <div className="gallery-main"><img src={product.images[imageIndex]} alt={product.name} /><button aria-label="Zoom image" onClick={() => setZoomOpen(true)}><ZoomIn size={20} /></button></div>
          <div className="gallery-thumbs">{product.images.map((image, index) => <button className={index === imageIndex ? 'active' : ''} key={image} onClick={() => setImageIndex(index)} aria-label={`Show product image ${index + 1}`}><img src={image} alt="" /></button>)}</div>
        </div>
        <div className="product-info">
          <p className="eyebrow">{product.collections.join(' · ')}</p><h1>{product.name}</h1>
          <p className="detail-price">{product.price === null ? t('pricePending') : formatMoney(product.price / 100)}</p>
          <p className="availability-note">Preview catalogue item. Product details, availability and final pricing must be verified before orders are enabled.</p>
          <p className="detail-description">{product.description}</p>
          <fieldset className="variant-group">
            <legend>{t('colour')} — {color}</legend>
            <div className="variant-options color-variant-options">
              {product.colors.map((value) => (
                <button
                  type="button"
                  className={`color-variant${color === value ? ' selected' : ''}`}
                  key={value}
                  aria-label={`Select ${value} colour`}
                  aria-pressed={color === value}
                  title={value}
                  onClick={() => setColor(value)}
                >
                  <span style={{ backgroundColor: resolveSwatchColor(value) }} />
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="variant-group"><legend>{t('size')}</legend><div className="variant-options">{product.sizes.map((value) => <button className={size === value ? 'selected' : ''} key={value} onClick={() => setSize(value)}>{value}</button>)}</div></fieldset>
          <div className="detail-actions">
            <div className="quantity-control"><button aria-label="Decrease quantity" onClick={() => setQuantity(Math.max(1, quantity - 1))}><Minus size={15} /></button><span>{quantity}</span><button aria-label="Increase quantity" onClick={() => setQuantity(quantity + 1)}><Plus size={15} /></button></div>
            <button className="primary-button" onClick={addItem}>{added ? <><Check size={16} /> {t('addedToBag')}</> : t('addToBag')}</button>
            <button className={`detail-wishlist${saved ? ' is-saved' : ''}`} aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'} onClick={() => setWishlist(saved ? wishlist.filter((id) => id !== product.id) : [...wishlist, product.id])}><Heart fill={saved ? 'currentColor' : 'none'} size={19} /></button>
          </div>
          <button className="buy-button" onClick={() => { addCurrentVariantToCart(); navigate('/checkout') }}>{t('buyNow')} <ArrowRight size={16} /></button>
          <form className="pin-checker" onSubmit={checkPin}><label htmlFor="pin-code">Check delivery availability</label><div><input id="pin-code" inputMode="numeric" maxLength={6} placeholder="6-digit PIN code" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))} /><button type="submit">CHECK</button></div>{pinMessage && <p role="status">{pinMessage}</p>}</form>
          <details className="product-accordion"><summary>Description & details</summary><p>{product.description}</p><p>{product.material}</p><p>Dimensions and care information to be confirmed.</p></details>
          <details className="product-accordion"><summary>Delivery & returns</summary><p>Delivery estimates and return terms will be published when fulfilment is configured.</p></details>
        </div>
      </div>
      <section className="related-section"><PageTitle eyebrow="MORE TO DISCOVER" title="You may also like" level={2} /><div className="catalog-grid">{products.filter((item) => item.id !== product.id).slice(0, 4).map((item) => <ProductCard key={item.id} product={item} navigate={navigate} wishlist={wishlist} setWishlist={setWishlist} />)}</div></section>
      <section className="related-section"><PageTitle eyebrow="PICK UP WHERE YOU LEFT OFF" title="Recently viewed" level={2} /><div className="catalog-grid">{recentlyViewed.map((id) => products.find((item) => item.id === id)).filter((item): item is CatalogProduct => Boolean(item)).map((item) => <ProductCard key={item.id} product={item} navigate={navigate} wishlist={wishlist} setWishlist={setWishlist} />)}</div></section>
      <section className="reviews-section"><PageTitle eyebrow="COMMUNITY" title="Reviews" level={2} copy="Verified ratings and customer reviews will appear when order and review services are connected." /><p>Reviews are not available for preview catalogue items.</p></section>
      {zoomOpen && <div className="image-zoom" role="dialog" aria-modal="true" aria-label="Product image zoom" onClick={() => setZoomOpen(false)}><button aria-label="Close zoom"><X size={24} /></button><img src={product.images[imageIndex]} alt={product.name} /></div>}
    </div>
  )
}

function CartPage({ cart, setCart, navigate, products }: Pick<Props, 'cart' | 'setCart' | 'navigate' | 'products'>) {
  const { formatMoney } = useLocalization()
  const [coupon, setCoupon] = useState('')
  const [couponMessage, setCouponMessage] = useState('')
  const updateLine = (index: number, quantity: number) => setCart(cart.map((line, i) => i === index ? { ...line, quantity } : line).filter((line) => line.quantity > 0))
  const lookup = (id: string) => products.find((product) => product.id === id)
  const validLines = cart.map((line) => ({ line, product: lookup(line.productId) })).filter((item): item is { line: CartLine; product: CatalogProduct } => Boolean(item.product))
  const totalItems = cart.reduce((total, item) => total + item.quantity, 0)
  const subtotal = validLines.every(({ product }) => product.price !== null)
    ? validLines.reduce((sum, { line, product }) => sum + (product.price ?? 0) * line.quantity, 0)
    : null
  const updateVariant = (index: number, patch: Partial<Pick<CartLine, 'color' | 'size'>>) => {
    const updated = cart.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line)
    const current = updated[index]
    const duplicateIndex = updated.findIndex((line, lineIndex) => lineIndex !== index &&
      line.productId === current.productId && line.color === current.color && line.size === current.size)
    if (duplicateIndex >= 0) {
      updated[duplicateIndex] = { ...updated[duplicateIndex], quantity: updated[duplicateIndex].quantity + current.quantity }
      updated.splice(index, 1)
    }
    setCart(updated)
  }
  return <div className="commerce-page">
    <nav className="breadcrumbs"><button onClick={() => navigate('/')}>{t('home')}</button><ChevronRight size={14} /><span>{t('shoppingBag')}</span></nav>
    <PageTitle eyebrow="YOUR SELECTION" title={t('shoppingBag')} copy={`${totalItems} ${totalItems === 1 ? 'piece' : 'pieces'} in your bag`} />
    {!validLines.length ? <div className="empty-state"><ShoppingBag size={36} /><h2>Your bag is waiting</h2><p>Discover thoughtfully designed everyday essentials.</p><button className="primary-button" onClick={() => navigate('/collections/all')}>CONTINUE SHOPPING</button></div> :
      <div className="cart-layout"><div className="cart-lines">{validLines.map(({ line, product }, index) => <article className="cart-line" key={`${line.productId}-${line.color}-${line.size}`}>
        <button className="cart-line-image" onClick={() => navigate(productPath(product))}><img src={product.images[0]} alt={product.name} /></button>
        <div className="cart-line-info"><button className="cart-line-name" onClick={() => navigate(productPath(product))}>{product.name}</button><p>{product.price === null ? t('pricePending') : formatMoney(product.price / 100)}</p>
          <div className="cart-variants"><label>{t('colour')}<select value={line.color} onChange={(event) => updateVariant(index, { color: event.target.value })}>{product.colors.map((color) => <option key={color}>{color}</option>)}</select></label><label>{t('size')}<select value={line.size} onChange={(event) => updateVariant(index, { size: event.target.value })}>{product.sizes.map((size) => <option key={size}>{size}</option>)}</select></label></div>
          <div className="quantity-control"><button aria-label="Decrease quantity" onClick={() => updateLine(index, line.quantity - 1)}><Minus size={14} /></button><span>{line.quantity}</span><button aria-label="Increase quantity" onClick={() => updateLine(index, line.quantity + 1)}><Plus size={14} /></button></div>
        </div><button className="remove-line" onClick={() => updateLine(index, 0)}>{t('remove')}</button>
      </article>)}</div>
      <aside className="order-summary"><h2>{t('orderSummary')}</h2><div className="summary-row"><span>{t('subtotal')}</span><span>{subtotal === null ? t('pricePending') : formatMoney(subtotal / 100)}</span></div><div className="summary-row"><span>{t('shipping')}</span><span>{t('shippingZero')}</span></div>
        <form className="coupon-form" onSubmit={(event) => { event.preventDefault(); setCouponMessage(coupon.trim() ? t('couponValidationPending') : t('invalidCoupon')) }}><label htmlFor="coupon">{t('promoCode')}</label><div><input id="coupon" value={coupon} onChange={(event) => setCoupon(event.target.value)} placeholder={t('promoCode')} /><button type="submit">{t('apply')}</button></div>{couponMessage && <p role="status">{couponMessage}</p>}</form>
        <p className="summary-note">{t('taxesNotConfigured')}. {t('indicativePrices')}</p><button className="primary-button full-button" onClick={() => navigate('/checkout')}>{t('checkout')} <ArrowRight size={16} /></button>
        <button className="continue-link" onClick={() => navigate('/collections/all')}><ArrowLeft size={15} /> {t('continueShopping')}</button>
      </aside></div>}
  </div>
}

function CheckoutPage({ cart, setCart, navigate, products, checkoutReady, catalogNotice }: Pick<Props, 'cart' | 'setCart' | 'navigate' | 'products' | 'checkoutReady' | 'catalogNotice'>) {
  const { countryCode, country, countries, setCountryCode, formatMoney } = useLocalization()
  const [form, setForm] = useState<CheckoutForm>({ email: '', phone: '', fullName: '', address: '', addressLine2: '', city: '', state: '', pinCode: '' })
  const [mode, setMode] = useState<CheckoutMode>('guest')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('razorpay')
  const [whatsappOptIn, setWhatsappOptIn] = useState(false)
  const [checkoutSession, setCheckoutSession] = useState<CheckoutSession | null>(null)
  const [otpCode, setOtpCode] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [phoneVerified, setPhoneVerified] = useState(false)
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const [savedAddressId, setSavedAddressId] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const update = (key: keyof CheckoutForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    if (savedAddressId && key !== 'email' && key !== 'phone') setSavedAddressId('')
  }

  const sendCode = async () => {
    setMessage('')
    setBusy(true)
    try {
      if (countryCode !== 'IN') {
        setMessage(t('internationalPreview'))
        return
      }
      const phone = normalizePhoneNumber(form.phone, country.callingCode)
      setForm((current) => ({ ...current, phone }))
      await requestMagicCode(phone)
      setOtpSent(true)
      setPhoneVerified(false)
      setAddresses([])
      setSavedAddressId('')
      setMessage('A verification code has been sent to your mobile.')
    } catch (error) {
      const errorText = error instanceof Error ? error.message : ''
      setMessage(errorText === 'Enter a valid mobile number with its country code.' ? t('invalidPhone') : errorText || 'A verification code could not be sent.')
    } finally {
      setBusy(false)
    }
  }

  const verifyCode = async () => {
    setMessage('')
    setBusy(true)
    try {
      if (countryCode !== 'IN') {
        setMessage(t('internationalPreview'))
        return
      }
      const phone = normalizePhoneNumber(form.phone, country.callingCode)
      const details = await verifyMagicCode(phone, otpCode)
      setPhoneVerified(true)
      setAddresses(details.addresses)
      setForm((current) => ({
        ...current,
        phone,
        fullName: details.customer?.fullName || current.fullName,
        email: details.customer?.email || current.email,
      }))
      const defaultAddress = details.addresses.find((address) => address.isDefault) ?? details.addresses[0]
      if (defaultAddress) {
        setSavedAddressId(defaultAddress.id)
        setForm((current) => ({
          ...current,
          phone,
          fullName: details.customer?.fullName || defaultAddress.recipientName || current.fullName,
          email: details.customer?.email || current.email,
          address: defaultAddress.line1,
          addressLine2: defaultAddress.line2 || '',
          city: defaultAddress.city,
          state: defaultAddress.state || '',
          pinCode: defaultAddress.postalCode,
        }))
      }
        setMessage(details.addresses.length
          ? 'Mobile verified. Your saved delivery details are ready.'
          : 'Mobile verified. Enter your delivery details to continue.')
    } catch (error) {
      const errorText = error instanceof Error ? error.message : ''
      setMessage(errorText === 'Enter a valid mobile number with its country code.' ? t('invalidPhone') : errorText || 'Mobile verification failed.')
    } finally {
      setBusy(false)
    }
  }

  const selectAddress = (addressId: string) => {
    setSavedAddressId(addressId)
    const address = addresses.find((item) => item.id === addressId)
    if (!address) return
    const savedCountry = countries.find((item) => item.code === address.countryCode)
    if (savedCountry && savedCountry.code !== countryCode) {
      setCountryCode(savedCountry.code)
      setCheckoutSession(null)
      if (savedCountry.code !== 'IN') setMode('guest')
    }
    setForm((current) => ({
      ...current,
      fullName: address.recipientName || current.fullName,
      address: address.line1,
      addressLine2: address.line2 || '',
      city: address.city,
      state: address.state || '',
      pinCode: address.postalCode,
    }))
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setMessage('')
    if (!checkoutReady) {
      setMessage(catalogNotice || 'Checkout is not ready. Please try again in a moment.')
      return
    }
    if (!cart.length) {
      setMessage(t('emptyBagValidation'))
      return
    }
    if (mode === 'magic' && !phoneVerified) {
      setMessage(t('verifyMobileBefore'))
      return
    }
    setBusy(true)
    try {
      const session = checkoutSession ?? await startCheckoutSession(mode)
      setCheckoutSession(session)
      const phone = normalizePhoneNumber(form.phone, country.callingCode)
      const quote = await requestShippingQuote({
        sessionId: session.sessionId,
        sessionToken: session.token,
        countryCode,
        currency: country.currency,
        address: {
          line1: form.address,
          line2: form.addressLine2,
          city: form.city,
          state: form.state,
          postalCode: form.pinCode,
        },
        savedAddressId: savedAddressId || null,
        items: cart,
      })
      const result = await submitOrder({
        ...form,
        flow: mode,
        paymentMethod,
        whatsappOptIn,
        sessionId: session.sessionId,
        sessionToken: session.token,
        phone,
        countryCode,
        currency: country.currency,
        shippingQuoteId: quote.id,
        savedAddressId: savedAddressId || null,
        items: cart,
      })
      if (result.paymentMethod === 'cod') {
        setCart([])
        navigate(`/order-confirmation?number=${encodeURIComponent(result.orderNumber)}&payment=cod`)
        return
      }
      if (result.paymentStatus === 'paid') {
        setCart([])
        navigate(`/order-confirmation?number=${encodeURIComponent(result.orderNumber)}&payment=paid`)
        return
      }

      const checkout = await collectRazorpayPayment(result.razorpay!, form)
      if (checkout.type === 'dismissed') {
        setMessage('Payment was not completed. You can retry without creating another order.')
        return
      }
      if (checkout.type === 'failed') {
        setMessage(checkout.message)
        return
      }

      const paymentStatus = await verifyRazorpayPayment({
        orderNumber: result.orderNumber,
        sessionId: session.sessionId,
        sessionToken: session.token,
        response: checkout.response,
      })
      if (paymentStatus === 'paid') {
        setCart([])
        navigate(`/order-confirmation?number=${encodeURIComponent(result.orderNumber)}&payment=paid`)
      } else if (paymentStatus === 'failed') {
        setMessage('The payment was declined. You can retry this order.')
      } else {
        setMessage('Payment is being confirmed. Do not retry if your bank shows a successful charge.')
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Order placement could not be completed.'
      if (errorMessage.includes('session expired') || errorMessage.includes('session is invalid')) {
        setCheckoutSession(null)
      }
      setMessage(errorMessage === 'Order placement could not be completed.' ? t('orderFailed') : errorMessage)
    } finally {
      setBusy(false)
    }
  }
  const fields: { key: keyof CheckoutForm; label: string; type: string; wide?: boolean; autoComplete?: string }[] = [
    { key: 'email', label: t('email'), type: 'email', autoComplete: 'email' },
    { key: 'fullName', label: t('fullName'), type: 'text', autoComplete: 'name' },
    { key: 'address', label: t('streetAddress'), type: 'text', wide: true, autoComplete: 'address-line1' },
    { key: 'addressLine2', label: t('addressLine2'), type: 'text', wide: true, autoComplete: 'address-line2' },
    { key: 'city', label: t('city'), type: 'text', autoComplete: 'address-level2' },
    { key: 'state', label: t('state'), type: 'text', autoComplete: 'address-level1' },
    { key: 'pinCode', label: t('postalCode'), type: 'text', autoComplete: 'postal-code' },
  ]
  if (mode === 'guest') fields.splice(1, 0, { key: 'phone', label: t('mobile'), type: 'tel', autoComplete: 'tel' })

  const productLines = cart.map((line) => ({
    line,
    product: products.find((item) => item.id === line.productId),
  })).filter((item): item is { line: CartLine; product: CatalogProduct } => Boolean(item.product))
  const pricesConfigured = productLines.length === cart.length
    && productLines.every(({ product }) => product.price !== null)
  const subtotal = pricesConfigured
    ? productLines.reduce((sum, { line, product }) => sum + (product.price ?? 0) * line.quantity, 0)
    : null

  return <div className="commerce-page">
    <nav className="breadcrumbs"><button onClick={() => navigate('/')}>{t('home')}</button><ChevronRight size={14} /><button onClick={() => navigate('/cart')}>{t('shoppingBag')}</button><ChevronRight size={14} /><span>{t('checkout')}</span></nav>
    <PageTitle eyebrow={t('secureCheckout')} title={t('deliveryDetails')} copy={t('checkoutChoice')} />
    {!checkoutReady && <div className="notice-banner" role="status">{catalogNotice || 'Connecting securely to the live catalogue…'}</div>}
    {cart.length === 0 && <div className="notice-banner">Your shopping bag is empty. <button onClick={() => navigate('/collections/all')}>Browse the collection</button></div>}
    <form className="checkout-layout" onSubmit={submit}>
      <section className="checkout-form">
        <div className="checkout-mode-options" role="group" aria-label="Checkout type">
          <button type="button" className={mode === 'magic' ? 'active' : ''} aria-pressed={mode === 'magic'} disabled={countryCode !== 'IN'} onClick={() => { setMode('magic'); setCheckoutSession(null); setMessage(''); setPhoneVerified(false); setOtpSent(false); setAddresses([]); setSavedAddressId('') }}>{t('magicCheckout')}</button>
          <button type="button" className={mode === 'guest' ? 'active' : ''} aria-pressed={mode === 'guest'} onClick={() => { setMode('guest'); setCheckoutSession(null); setMessage(''); setPhoneVerified(false); setOtpSent(false); setAddresses([]); setSavedAddressId('') }}>{t('guestCheckout')}</button>
        </div>
        {mode === 'magic' && <section className="magic-otp-panel">
          <p>Verify your mobile number to retrieve saved delivery details.</p>
          <label>{t('mobile')}<input type="tel" required autoComplete="tel" value={form.phone} readOnly={phoneVerified} onChange={(event) => update('phone', event.target.value)} /></label>
          {!phoneVerified && <button type="button" className="secondary-button" disabled={busy} onClick={sendCode}>{otpSent ? 'RESEND CODE' : t('sendCode')}</button>}
          {otpSent && !phoneVerified && <div className="otp-entry"><label>{t('sixDigitCode')}<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otpCode} onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, ''))} /></label><button type="button" className="secondary-button" disabled={busy || otpCode.length !== 6} onClick={verifyCode}>{t('verifyMobile')}</button></div>}
          {phoneVerified && <p className="verified-message" role="status">Mobile number verified.</p>}
        </section>}
        <h2>{t('contactDelivery')}</h2>
        {mode === 'magic' && phoneVerified && addresses.length > 0 && <label className="saved-address-select">Saved delivery address<select value={savedAddressId} onChange={(event) => selectAddress(event.target.value)}><option value="">Enter a new address</option>{addresses.map((address) => <option value={address.id} key={address.id}>{address.recipientName} · {address.line1}, {address.city}{address.isDefault ? ' · Default' : ''}</option>)}</select></label>}
        <div className="checkout-fields">
          <label className="field-wide">{t('country')}<select value={countryCode} onChange={(event) => {
            const selectedCountry = countries.find((option) => option.code === event.target.value)
            if (!selectedCountry) return
            setCountryCode(selectedCountry.code)
            setCheckoutSession(null)
            setSavedAddressId('')
            setMessage('')
            if (selectedCountry.code !== 'IN') {
              setMode('guest')
              setPhoneVerified(false)
              setOtpSent(false)
            }
          }}>{countries.map((option) => <option value={option.code} key={option.code}>{option.name}</option>)}</select></label>
          {fields.map(({ key, label, type, wide, autoComplete }) => <label key={key} className={wide ? 'field-wide' : ''}>{label}<input required={key !== 'addressLine2' && !(key === 'state' && countryCode === 'AE') && !(key === 'pinCode' && countryCode === 'AE')} type={type} value={form[key]} onChange={(event) => update(key, event.target.value)} autoComplete={autoComplete} readOnly={key === 'phone' && mode === 'magic' && phoneVerified} /></label>)}
        </div>
        {countryCode !== 'IN' && <p className="notice-banner" role="status">{t('internationalPreview')}</p>}
        <h2>{t('orderPlacement')}</h2>
        <fieldset className="payment-options">
          <legend>Payment method</legend>
          <label><input type="radio" name="paymentMethod" value="razorpay" checked={paymentMethod === 'razorpay'} onChange={() => setPaymentMethod('razorpay')} /> Pay securely with Razorpay</label>
          <label><input type="radio" name="paymentMethod" value="cod" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} /> Cash on delivery</label>
        </fieldset>
        <label className="whatsapp-opt-in"><input type="checkbox" checked={whatsappOptIn} onChange={(event) => setWhatsappOptIn(event.target.checked)} /> Send order and delivery updates to my WhatsApp number.</label>
        <div className="payment-pending"><p>A current shipping quote is required before an order can be placed.</p><span>Shipping services are unavailable until carrier access is configured. No payment or order will be created without a verified quote.</span></div>
        {cart.length > 0 && subtotal === null && <p className="form-message" role="status">{t('priceStockMissing')}</p>}
        {message && <p className="form-message" role="alert">{message}</p>}
        <button className="primary-button checkout-submit" type="submit" disabled={!checkoutReady || busy || cart.length === 0 || subtotal === null || (mode === 'magic' && (countryCode !== 'IN' || !phoneVerified))}>{busy ? t('waiting') : t('placeOrder')} <ArrowRight size={16} /></button>
      </section>
      <aside className="order-summary"><h2>{t('orderSummary')}</h2>{productLines.map(({ line, product }) => <div className="summary-product" key={`${line.productId}-${line.color}-${line.size}`}><img src={product.images[0]} alt="" /><div><p>{product.name}</p><span>{line.color} · Qty {line.quantity}</span></div><span>{product.price === null ? t('pricePending') : formatMoney(product.price / 100)}</span></div>)}
        <div className="summary-row"><span>{t('subtotal')}</span><span>{subtotal === null ? t('pricePending') : formatMoney(subtotal / 100)}</span></div><div className="summary-row"><span>{t('shipping')}</span><span>Quoted before payment</span></div><div className="summary-row"><span>{t('taxesNotConfigured')}</span><span>Calculated before payment</span></div><p className="summary-note">{t('indicativePrices')}</p>
      </aside>
    </form>
  </div>
}

function AccountPage({ navigate }: { navigate: Props['navigate'] }) {
  return <div className="commerce-page account-page"><PageTitle eyebrow="YOUR ACCOUNT" title="Your account" copy="No password or registration is needed for checkout." />
    <div className="empty-state"><p>Returning customers can choose Magic Checkout and verify their mobile number to retrieve saved delivery details. Guest checkout remains available without OTP.</p><button className="primary-button" onClick={() => navigate('/checkout')}>CONTINUE TO CHECKOUT</button></div>
  </div>
}

function WishlistPage({ wishlist, setWishlist, navigate, products }: Pick<Props, 'wishlist' | 'setWishlist' | 'navigate' | 'products'>) {
  const items = products.filter((product) => wishlist.includes(product.id))
  return <div className="commerce-page"><nav className="breadcrumbs"><button onClick={() => navigate('/')}>Home</button><ChevronRight size={14} /><span>Wishlist</span></nav><PageTitle eyebrow="SAVED FOR LATER" title="Your Wishlist" />
    {items.length ? <div className="catalog-grid">{items.map((product) => <ProductCard key={product.id} product={product} navigate={navigate} wishlist={wishlist} setWishlist={setWishlist} />)}</div> : <div className="empty-state"><Heart size={35} /><h2>Your wishlist is empty</h2><p>Save the pieces you love and find them here.</p><button className="primary-button" onClick={() => navigate('/collections/all')}>EXPLORE THE COLLECTION</button></div>}
  </div>
}

function AccountOrdersPage({ path, navigate }: { path: string; navigate: Props['navigate'] }) {
  const isDetail = path.startsWith('/orders/')
  return <div className="commerce-page"><nav className="breadcrumbs"><button onClick={() => navigate('/')}>Home</button><ChevronRight size={14} /><span>Orders</span></nav><PageTitle eyebrow="YOUR ACCOUNT" title={isDetail ? 'Order details' : 'Order history'} />
    <div className="empty-state"><ShoppingBag size={35} /><h2>Order history is not available here yet</h2><p>Orders can be placed at checkout, but customer order history, tracking, cancellations and returns are not connected.</p>{isDetail && <div className="order-actions"><button disabled>Request cancellation</button><button disabled>Request a return</button><span>Order actions require a fulfilment service.</span></div>}<button className="primary-button" onClick={() => navigate('/checkout')}>CONTINUE SHOPPING</button></div>
  </div>
}

function TrackOrderPage({ navigate }: { navigate: Props['navigate'] }) {
  const [reference, setReference] = useState('')
  const [message, setMessage] = useState('')
  return <div className="commerce-page account-page"><PageTitle eyebrow="ORDER SUPPORT" title="Track your order" copy="Order tracking will be available after fulfilment is connected." />
    <form className="account-card" onSubmit={(event)=>{event.preventDefault();setMessage('Tracking is unavailable because no order service is configured.')}}><label>Order number<input required value={reference} onChange={(event)=>setReference(event.target.value)} placeholder="e.g. PF-000001" /></label><label>Email address<input type="email" required /></label><button className="primary-button full-button" type="submit">CHECK STATUS</button>{message && <p className="form-message" role="status">{message}</p>}<button type="button" className="continue-link" onClick={()=>navigate('/account/orders')}>View order history</button></form>
  </div>
}

export default function CommercePage(props: Props) {
  const { path, search, navigate, cart, setCart, wishlist, setWishlist } = props
  const { products } = props
  const parts = path.split('/').filter(Boolean)

  if (parts[0] === 'products' && parts[1]) {
    const product = products.find((item) => item.slug === parts[1])
    return product ? <ProductPage product={product} products={products} navigate={navigate} cart={cart} setCart={setCart} wishlist={wishlist} setWishlist={setWishlist} recentlyViewed={props.recentlyViewed} /> : <NotFound navigate={navigate} />
  }
  if (parts[0] === 'collections' || parts[0] === 'categories') {
    const slug = parts[1] || 'all'
    if (slug === 'sale') return props.siteContent.pages.some((page) => page.slug === slug)
      ? <InfoPage slug={slug} navigate={navigate} siteContent={props.siteContent} />
      : <NotFound navigate={navigate} />
    const products = slug === 'all' || slug === 'collections'
      ? props.products
      : props.products.filter((product) => matchesCollection(product, slug))
    const title = categoryLabels[slug] || (slug === 'all' ? 'Shop All' : slug.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()))
    return <ListingPage products={products} title={title} navigate={navigate} wishlist={wishlist} setWishlist={setWishlist} />
  }
  if (parts[0] === 'search') {
    const query = new URLSearchParams(search).get('q')?.trim() || ''
    const results = query ? products.filter((product) => `${product.name} ${product.category} ${product.collections.join(' ')} ${product.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase())) : []
    return <div className="commerce-page"><PageTitle eyebrow="SEARCH" title={query ? `Results for “${query}”` : 'Search'} copy={query ? `${results.length} matching pieces` : 'Enter a name, category or collection to explore.'} />
      <form className="results-search" onSubmit={(event) => { event.preventDefault(); const value = new FormData(event.currentTarget).get('q'); navigate(`/search?q=${encodeURIComponent(String(value || ''))}`) }}><Search size={18} /><input name="q" defaultValue={query} placeholder="Search collections and essentials" /><button>SEARCH</button></form>
      {results.length ? <div className="catalog-grid">{results.map((product) => <ProductCard key={product.id} product={product} navigate={navigate} wishlist={wishlist} setWishlist={setWishlist} />)}</div> : query ? <div className="empty-state"><p>No matching products found.</p><button className="text-link" onClick={()=>navigate('/collections/all')}>BROWSE ALL PIECES</button></div> : <div className="search-suggestions"><span>Explore</span>{[['Backpacks','backpacks'],['Sling Bags','sling-bags'],["Ladies' Bags",'ladies-bags']].map(([label, slug])=><button key={slug} onClick={()=>navigate(`/collections/${slug}`)}>{label}<ArrowRight size={14}/></button>)}</div>}
    </div>
  }
  if (path === '/cart') return <CartPage cart={cart} setCart={setCart} navigate={navigate} products={products} />
  if (path === '/checkout') return <CheckoutPage cart={cart} setCart={setCart} navigate={navigate} products={products} checkoutReady={props.checkoutReady} catalogNotice={props.catalogNotice} />
  if (path === '/order-confirmation') {
    const orderNumber = new URLSearchParams(search).get('number')
    const paymentStatus = new URLSearchParams(search).get('payment')
    const paymentCopy = paymentStatus === 'paid'
      ? 'Payment confirmed.'
      : paymentStatus === 'cod'
        ? 'Cash on delivery selected.'
        : paymentStatus === 'pending'
          ? 'Payment confirmation is pending.'
          : ''
    return <div className="commerce-page"><PageTitle eyebrow="ORDER STATUS" title={orderNumber ? t('orderPlaced') : t('noOrder')} copy={orderNumber ? `${t('orderReference')} ${orderNumber}. ${paymentCopy}` : t('noOrderConfirmation')} /><div className="empty-state"><p>{paymentCopy || 'Your order status will be updated here.'}</p><button className="primary-button" onClick={() => navigate('/collections/all')}>{t('continueShopping')}</button></div></div>
  }
  if (path === '/wishlist') return <WishlistPage wishlist={wishlist} setWishlist={setWishlist} navigate={navigate} products={products} />
  if (path === '/account' || path.startsWith('/account/login') || path.startsWith('/account/register')) return <AccountPage navigate={navigate} />
  if (path.startsWith('/account/orders') || path.startsWith('/orders/')) return <AccountOrdersPage path={path} navigate={navigate} />
  if (path === '/track-order') return <TrackOrderPage navigate={navigate} />
  const infoSlugRaw = parts[0] === 'pages' ? parts[1] : parts[0]
  const infoAliases: Record<string, string> = { faqs: 'faq', 'returns-refunds': 'returns', 'shipping-policy': 'shipping', 'privacy-policy': 'privacy', 'terms-conditions': 'terms', 'terms-and-conditions': 'terms', 'leather-care-guide': 'leather-care', 'corporate-gifting': 'gifting' }
  const infoSlug = infoAliases[infoSlugRaw] || infoSlugRaw
  if (props.siteContent.pages.some((page) => page.slug === infoSlug)) return <InfoPage slug={infoSlug} navigate={navigate} siteContent={props.siteContent} />
  return <NotFound navigate={navigate} />
}

function InfoPage({ slug, navigate, siteContent }: { slug: string; navigate: Props['navigate']; siteContent: SiteContent }) {
  const page = siteContent.pages.find((entry) => entry.slug === slug)
  if (!page) return <NotFound navigate={navigate} />
  return <div className="commerce-page info-page"><nav className="breadcrumbs"><button onClick={()=>navigate('/')}>{t('home')}</button><ChevronRight size={14}/><span>{page.title}</span></nav><PageTitle eyebrow={page.eyebrow} title={page.title} />
    <div className="info-copy">{page.paragraphs.map((paragraph)=><p key={paragraph}>{paragraph}</p>)}{slug === 'contact' && <p>{siteContent.brand.contactAddress}</p>}<button className="text-link" onClick={()=>navigate('/collections/all')}>CONTINUE EXPLORING <ArrowRight size={15}/></button></div>
  </div>
}

function NotFound({ navigate }: { navigate: Props['navigate'] }) {
  return <div className="commerce-page empty-state not-found"><p className="eyebrow">404 · PAGE NOT FOUND</p><h1>Somewhere else, perhaps.</h1><p>The page you are looking for may have moved or is not available yet.</p><button className="primary-button" onClick={()=>navigate('/')}>RETURN HOME</button></div>
}
