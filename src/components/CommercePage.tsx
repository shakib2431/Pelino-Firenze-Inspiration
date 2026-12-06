import { useMemo, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Check, ChevronRight, Grid2X2, Grid3X3, Heart, List, Minus, Plus,
  Search, ShoppingBag, X, ZoomIn,
} from 'lucide-react'
import { catalog, categoryLabels, productBySlug, type CatalogProduct } from '../data/catalog'
import { swatchColors } from '../data/site'
import { submitOrder, type OrderSubmission } from '../services/commerce'

export type CartLine = { productId: string; quantity: number; color: string; size: string }

type Props = {
  path: string
  search: string
  navigate: (path: string) => void
  cart: CartLine[]
  wishlist: string[]
  recentlyViewed: string[]
  setCart: (cart: CartLine[]) => void
  setWishlist: (wishlist: string[]) => void
}

const money = (value: number | null) => value === null
  ? 'Price to be announced'
  : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value / 100)

const productPath = (product: CatalogProduct) => `/products/${product.slug}`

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
      <p className="catalog-price">{money(product.price)}</p>
      <div className="catalog-swatches" role="group" aria-label={`Preview colours: ${product.colors.join(', ')}`}>
        {product.colors.map((color) => (
          <span key={color} title={color} style={{ backgroundColor: swatchColors[color] ?? '#d8d1c5' }} />
        ))}
      </div>
      <p className="catalog-availability">Availability to be confirmed</p>
    </article>
  )
}

function ListingPage({ products, title, copy, navigate, wishlist, setWishlist }: {
  products: CatalogProduct[]
  title: string
  copy: string
  navigate: Props['navigate']
  wishlist: string[]
  setWishlist: Props['setWishlist']
}) {
  const [sort, setSort] = useState('popular')
  const [category, setCategory] = useState('')
  const [color, setColor] = useState('')
  const [columns, setColumns] = useState(4)
  const [page, setPage] = useState(1)
  const pageSize = 8
  const availableColors = [...new Set(products.flatMap((product) => product.colors))]
  const filtered = useMemo(() => {
    const list = products.filter((product) =>
      (!color || product.colors.includes(color)) &&
      (!category || product.category === category),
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
    <div className="commerce-page">
      <nav className="breadcrumbs"><button onClick={() => navigate('/')}>Home</button><ChevronRight size={14} /><span>{title}</span></nav>
      <PageTitle eyebrow="PELINO FIRENZA COLLECTION" title={title} copy={`${copy} Catalogue names and details are illustrative until verified product information is supplied.`} />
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
                  <span style={{ backgroundColor: swatchColors[value] }} />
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
                {Object.entries(categoryLabels).filter(([key]) => products.some((product) => product.category === key)).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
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

function ProductPage({ product, navigate, cart, setCart, wishlist, setWishlist, recentlyViewed }: {
  product: CatalogProduct
  navigate: Props['navigate']
  cart: CartLine[]
  setCart: Props['setCart']
  wishlist: string[]
  setWishlist: Props['setWishlist']
  recentlyViewed: string[]
}) {
  const [imageIndex, setImageIndex] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [color, setColor] = useState(product.colors[0])
  const [size, setSize] = useState(product.sizes[0])
  const [pin, setPin] = useState('')
  const [pinMessage, setPinMessage] = useState('')
  const [added, setAdded] = useState(false)
  const saved = wishlist.includes(product.id)

  const addItem = () => {
    const found = cart.find((line) => line.productId === product.id && line.color === color && line.size === size)
    setCart(found
      ? cart.map((line) => line === found ? { ...line, quantity: line.quantity + quantity } : line)
      : [...cart, { productId: product.id, quantity, color, size }])
    setAdded(true)
    window.setTimeout(() => setAdded(false), 2400)
  }
  const checkPin = (event: React.FormEvent) => {
    event.preventDefault()
    setPinMessage(/^\d{6}$/.test(pin) ? 'Delivery estimates will be available when shipping is configured.' : 'Enter a valid 6-digit PIN code.')
  }

  return (
    <div className="commerce-page product-page">
      <nav className="breadcrumbs"><button onClick={() => navigate('/')}>Home</button><ChevronRight size={14} /><button onClick={() => navigate(`/collections/${product.category}`)}>{categoryLabels[product.category]}</button><ChevronRight size={14} /><span>{product.name}</span></nav>
      <div className="product-detail">
        <div className="product-gallery">
          <div className="gallery-main"><img src={product.images[imageIndex]} alt={product.name} /><button aria-label="Zoom image" onClick={() => setZoomOpen(true)}><ZoomIn size={20} /></button></div>
          <div className="gallery-thumbs">{product.images.map((image, index) => <button className={index === imageIndex ? 'active' : ''} key={image} onClick={() => setImageIndex(index)} aria-label={`Show product image ${index + 1}`}><img src={image} alt="" /></button>)}</div>
        </div>
        <div className="product-info">
          <p className="eyebrow">{product.collection}</p><h1>{product.name}</h1>
          <p className="detail-price">{money(product.price)}</p>
          <p className="availability-note">Preview catalogue item. Product details, availability and final pricing must be verified before orders are enabled.</p>
          <p className="detail-description">{product.description}</p>
          <fieldset className="variant-group">
            <legend>Colour — {color}</legend>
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
                  <span style={{ backgroundColor: swatchColors[value] ?? '#d8d1c5' }} />
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="variant-group"><legend>Size</legend><div className="variant-options">{product.sizes.map((value) => <button className={size === value ? 'selected' : ''} key={value} onClick={() => setSize(value)}>{value}</button>)}</div></fieldset>
          <div className="detail-actions">
            <div className="quantity-control"><button aria-label="Decrease quantity" onClick={() => setQuantity(Math.max(1, quantity - 1))}><Minus size={15} /></button><span>{quantity}</span><button aria-label="Increase quantity" onClick={() => setQuantity(quantity + 1)}><Plus size={15} /></button></div>
            <button className="primary-button" onClick={addItem}>{added ? <><Check size={16} /> ADDED TO BAG</> : 'ADD TO BAG'}</button>
            <button className={`detail-wishlist${saved ? ' is-saved' : ''}`} aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'} onClick={() => setWishlist(saved ? wishlist.filter((id) => id !== product.id) : [...wishlist, product.id])}><Heart fill={saved ? 'currentColor' : 'none'} size={19} /></button>
          </div>
          <button className="buy-button" onClick={() => navigate('/checkout')}>BUY NOW <ArrowRight size={16} /></button>
          <form className="pin-checker" onSubmit={checkPin}><label htmlFor="pin-code">Check delivery availability</label><div><input id="pin-code" inputMode="numeric" maxLength={6} placeholder="6-digit PIN code" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))} /><button type="submit">CHECK</button></div>{pinMessage && <p role="status">{pinMessage}</p>}</form>
          <details className="product-accordion"><summary>Description & details</summary><p>{product.description}</p><p>{product.material}</p><p>Dimensions and care information to be confirmed.</p></details>
          <details className="product-accordion"><summary>Delivery & returns</summary><p>Delivery estimates and return terms will be published when fulfilment is configured.</p></details>
        </div>
      </div>
      <section className="related-section"><PageTitle eyebrow="MORE TO DISCOVER" title="You may also like" level={2} /><div className="catalog-grid">{catalog.filter((item) => item.id !== product.id).slice(0, 4).map((item) => <ProductCard key={item.id} product={item} navigate={navigate} wishlist={wishlist} setWishlist={setWishlist} />)}</div></section>
      <section className="related-section"><PageTitle eyebrow="PICK UP WHERE YOU LEFT OFF" title="Recently viewed" level={2} /><div className="catalog-grid">{recentlyViewed.map((id) => catalog.find((item) => item.id === id)).filter((item): item is CatalogProduct => Boolean(item)).map((item) => <ProductCard key={item.id} product={item} navigate={navigate} wishlist={wishlist} setWishlist={setWishlist} />)}</div></section>
      <section className="reviews-section"><PageTitle eyebrow="COMMUNITY" title="Reviews" level={2} copy="Verified ratings and customer reviews will appear when order and review services are connected." /><p>Reviews are not available for preview catalogue items.</p></section>
      {zoomOpen && <div className="image-zoom" role="dialog" aria-modal="true" aria-label="Product image zoom" onClick={() => setZoomOpen(false)}><button aria-label="Close zoom"><X size={24} /></button><img src={product.images[imageIndex]} alt={product.name} /></div>}
    </div>
  )
}

function CartPage({ cart, setCart, navigate }: Pick<Props, 'cart' | 'setCart' | 'navigate'>) {
  const [coupon, setCoupon] = useState('')
  const [couponMessage, setCouponMessage] = useState('')
  const updateLine = (index: number, quantity: number) => setCart(cart.map((line, i) => i === index ? { ...line, quantity } : line).filter((line) => line.quantity > 0))
  const lookup = (id: string) => catalog.find((product) => product.id === id)
  const validLines = cart.map((line) => ({ line, product: lookup(line.productId) })).filter((item): item is { line: CartLine; product: CatalogProduct } => Boolean(item.product))
  const totalItems = cart.reduce((total, item) => total + item.quantity, 0)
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
    <nav className="breadcrumbs"><button onClick={() => navigate('/')}>Home</button><ChevronRight size={14} /><span>Shopping bag</span></nav>
    <PageTitle eyebrow="YOUR SELECTION" title="Shopping Bag" copy={`${totalItems} ${totalItems === 1 ? 'piece' : 'pieces'} in your bag`} />
    {!validLines.length ? <div className="empty-state"><ShoppingBag size={36} /><h2>Your bag is waiting</h2><p>Discover thoughtfully designed everyday essentials.</p><button className="primary-button" onClick={() => navigate('/collections/all')}>CONTINUE SHOPPING</button></div> :
      <div className="cart-layout"><div className="cart-lines">{validLines.map(({ line, product }, index) => <article className="cart-line" key={`${line.productId}-${line.color}-${line.size}`}>
        <button className="cart-line-image" onClick={() => navigate(productPath(product))}><img src={product.images[0]} alt={product.name} /></button>
        <div className="cart-line-info"><button className="cart-line-name" onClick={() => navigate(productPath(product))}>{product.name}</button><p>{money(product.price)}</p>
          <div className="cart-variants"><label>Colour<select value={line.color} onChange={(event) => updateVariant(index, { color: event.target.value })}>{product.colors.map((color) => <option key={color}>{color}</option>)}</select></label><label>Size<select value={line.size} onChange={(event) => updateVariant(index, { size: event.target.value })}>{product.sizes.map((size) => <option key={size}>{size}</option>)}</select></label></div>
          <div className="quantity-control"><button aria-label="Decrease quantity" onClick={() => updateLine(index, line.quantity - 1)}><Minus size={14} /></button><span>{line.quantity}</span><button aria-label="Increase quantity" onClick={() => updateLine(index, line.quantity + 1)}><Plus size={14} /></button></div>
        </div><button className="remove-line" onClick={() => updateLine(index, 0)}>REMOVE</button>
      </article>)}</div>
      <aside className="order-summary"><h2>Order Summary</h2><div className="summary-row"><span>Subtotal</span><span>To be confirmed</span></div><div className="summary-row"><span>Shipping</span><span>Calculated later</span></div>
        <form className="coupon-form" onSubmit={(event) => { event.preventDefault(); setCouponMessage(coupon.trim() ? 'Coupon validation will be available with the commerce backend.' : 'Enter a coupon code.') }}><label htmlFor="coupon">Promo code</label><div><input id="coupon" value={coupon} onChange={(event) => setCoupon(event.target.value)} placeholder="Enter code" /><button type="submit">APPLY</button></div>{couponMessage && <p role="status">{couponMessage}</p>}</form>
        <p className="summary-note">Final pricing, taxes and delivery charges are not configured yet.</p><button className="primary-button full-button" onClick={() => navigate('/checkout')}>CONTINUE TO CHECKOUT <ArrowRight size={16} /></button>
        <button className="continue-link" onClick={() => navigate('/collections/all')}><ArrowLeft size={15} /> Continue shopping</button>
      </aside></div>}
  </div>
}

function CheckoutPage({ cart, navigate }: Pick<Props, 'cart' | 'navigate'>) {
  const [form, setForm] = useState<OrderSubmission>({ email: '', phone: '', fullName: '', address: '', city: '', state: '', pinCode: '' })
  const [billingSame, setBillingSame] = useState(true)
  const [message, setMessage] = useState('')
  const update = (key: keyof OrderSubmission, value: string) => setForm((current) => ({ ...current, [key]: value }))
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setMessage('')
    try {
      await submitOrder(form)
      setMessage('Order submitted.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Order placement could not be completed.')
    }
  }
  const fields: [keyof OrderSubmission, string, string][] = [
    ['email', 'Email address', 'email'], ['phone', 'Mobile number', 'tel'],
    ['fullName', 'Full name', 'text'], ['address', 'Address', 'text'],
    ['city', 'City', 'text'], ['state', 'State', 'text'], ['pinCode', 'PIN code', 'text'],
  ]
  return <div className="commerce-page">
    <nav className="breadcrumbs"><button onClick={() => navigate('/')}>Home</button><ChevronRight size={14} /><button onClick={() => navigate('/cart')}>Shopping bag</button><ChevronRight size={14} /><span>Checkout</span></nav>
    <PageTitle eyebrow="SECURE CHECKOUT" title="Delivery details" copy="Guest checkout is available. You do not need an account to continue." />
    {cart.length === 0 && <div className="notice-banner">Your shopping bag is empty. <button onClick={() => navigate('/collections/all')}>Browse the collection</button></div>}
    <form className="checkout-layout" onSubmit={submit}>
      <section className="checkout-form">
        <h2>Contact & delivery address</h2><div className="checkout-fields">{fields.map(([key, label, type]) => <label key={key} className={key === 'address' ? 'field-wide' : ''}>{label}<input required type={type} inputMode={key === 'pinCode' ? 'numeric' : undefined} value={form[key]} onChange={(event) => update(key, event.target.value)} autoComplete={key === 'fullName' ? 'name' : key === 'email' ? 'email' : key === 'phone' ? 'tel' : undefined} /></label>)}</div>
        <label className="billing-same"><input type="checkbox" checked={billingSame} onChange={(event) => setBillingSame(event.target.checked)} /> Billing address is the same as delivery</label>
        {!billingSame && <fieldset className="billing-fields"><legend>Billing address</legend>{['Street address', 'City', 'State', 'PIN code'].map((label) => <label key={label}>{label}<input required /></label>)}</fieldset>}
        <h2>Payment</h2><div className="payment-pending"><label><input type="radio" name="payment" disabled /> Online payment <span>Not configured</span></label><label><input type="radio" name="payment" disabled /> Cash on Delivery <span>Backend support required</span></label><p>Payment options will be enabled only when a secure payment or supported cash-on-delivery provider is configured.</p><span>Payment is not enabled. No payment will be collected.</span></div>
        {message && <p className="form-message" role="alert">{message}</p>}
        <button className="primary-button checkout-submit" type="submit">REVIEW ORDER <ArrowRight size={16} /></button>
      </section>
      <aside className="order-summary"><h2>Order Summary</h2>{cart.map((line) => { const product = catalog.find((item) => item.id === line.productId); return product ? <div className="summary-product" key={`${line.productId}-${line.color}-${line.size}`}><img src={product.images[0]} alt="" /><div><p>{product.name}</p><span>{line.color} · Qty {line.quantity}</span></div><span>{money(product.price)}</span></div> : null })}
        <div className="summary-row"><span>Subtotal</span><span>To be confirmed</span></div><div className="summary-row"><span>Taxes & shipping</span><span>To be calculated</span></div><p className="summary-note">No order is created or payment taken by this preview checkout.</p>
      </aside>
    </form>
  </div>
}

const information: Record<string, { title: string; paragraphs: string[] }> = {
  about: { title: 'About PELINO FIRENZA', paragraphs: ['At PELINO FIRENZA, we believe exceptional accessories are defined by thoughtful design, refined materials and attention to every detail.', 'We are building a considered collection of timeless essentials for modern living. Product and company details will be updated as the brand catalogue is finalised.'] },
  contact: { title: 'Contact Us', paragraphs: ['Our customer care contact details are being configured.', 'Please check back soon for verified email, telephone and store information.'] },
  faq: { title: 'Frequently Asked Questions', paragraphs: ['When will orders open? We are preparing the catalogue and checkout experience.', 'How do I check delivery? PIN code estimates will be available after shipping services are configured.', 'Can I return an item? Return terms will be published before orders open.'] },
  privacy: { title: 'Privacy Policy', paragraphs: ['This preview website does not create customer accounts or submit orders. Newsletter signup is a local demonstration only and does not send or retain your email.', 'A complete privacy notice will be published before customer data processing is enabled.'] },
  terms: { title: 'Terms & Conditions', paragraphs: ['This website is a storefront preview. Product availability, prices and order placement are not yet configured.', 'The final terms of sale will be available before commerce is enabled.'] },
  shipping: { title: 'Shipping Policy', paragraphs: ['Shipping partners, delivery estimates and rates are not yet configured.', 'Verified shipping information will be provided before orders can be placed.'] },
  returns: { title: 'Returns & Refunds', paragraphs: ['Returns, exchanges and refunds are not yet available because order fulfilment has not been configured.', 'Full policy details will be published before commerce launches.'] },
  'leather-care': { title: 'Leather Care Guide', paragraphs: ['Keep leather away from prolonged moisture and direct heat. Wipe gently with a soft, dry cloth.', 'Always follow the care instructions supplied with the finished product. Product-specific care guidance will be added when materials are verified.'] },
  gifting: { title: 'Corporate Gifting', paragraphs: ['We are preparing corporate gifting options. Contact and order details will be configured before this service opens.', 'Please revisit this page for verified collection and enquiry information.'] },
  sale: { title: 'Sale', paragraphs: ['No sale products or discount offers are configured. Pricing and promotions will be published only after they are verified.'] },
}

function AccountPage({ navigate }: { navigate: Props['navigate'] }) {
  const [mode, setMode] = useState('login')
  const [submitted, setSubmitted] = useState(false)
  const titles: Record<string, string> = { login: 'Welcome back', register: 'Create an account', forgot: 'Reset your password' }
  return <div className="commerce-page account-page"><PageTitle eyebrow="YOUR ACCOUNT" title={titles[mode]} copy="Customer accounts will be available when secure authentication is configured." />
    <div className="account-card"><div className="account-tabs">{[['login','Log in'],['register','Create account'],['forgot','Forgot password']].map(([key,label])=><button className={mode === key ? 'active' : ''} key={key} onClick={()=>{setMode(key);setSubmitted(false)}}>{label}</button>)}</div>
      {submitted ? <p className="form-message" role="status">Account services are not configured yet. No credentials were sent or stored.</p> : <form onSubmit={(event)=>{event.preventDefault();setSubmitted(true)}}>{mode === 'register' && <label>Full name<input required autoComplete="name" /></label>}<label>Email address<input type="email" required autoComplete="email" /></label>{mode !== 'forgot' && <label>Password<input type="password" required minLength={8} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} /></label>}<button className="primary-button full-button" type="submit">{mode === 'login' ? 'LOG IN' : mode === 'register' ? 'CREATE ACCOUNT' : 'SEND RESET LINK'}</button></form>}
      <p className="account-guest">Prefer not to create an account? <button onClick={()=>navigate('/checkout')}>Continue as a guest</button></p>
    </div>
  </div>
}

function WishlistPage({ wishlist, setWishlist, navigate }: Pick<Props, 'wishlist' | 'setWishlist' | 'navigate'>) {
  const items = catalog.filter((product) => wishlist.includes(product.id))
  return <div className="commerce-page"><nav className="breadcrumbs"><button onClick={() => navigate('/')}>Home</button><ChevronRight size={14} /><span>Wishlist</span></nav><PageTitle eyebrow="SAVED FOR LATER" title="Your Wishlist" />
    {items.length ? <div className="catalog-grid">{items.map((product) => <ProductCard key={product.id} product={product} navigate={navigate} wishlist={wishlist} setWishlist={setWishlist} />)}</div> : <div className="empty-state"><Heart size={35} /><h2>Your wishlist is empty</h2><p>Save the pieces you love and find them here.</p><button className="primary-button" onClick={() => navigate('/collections/all')}>EXPLORE THE COLLECTION</button></div>}
  </div>
}

function AccountOrdersPage({ path, navigate }: { path: string; navigate: Props['navigate'] }) {
  const isDetail = path.startsWith('/orders/')
  return <div className="commerce-page"><nav className="breadcrumbs"><button onClick={() => navigate('/')}>Home</button><ChevronRight size={14} /><span>Orders</span></nav><PageTitle eyebrow="YOUR ACCOUNT" title={isDetail ? 'Order details' : 'Order history'} />
    <div className="empty-state"><ShoppingBag size={35} /><h2>Orders are not connected</h2><p>Order history and tracking become available when customer accounts and order services are configured. No orders have been created.</p>{isDetail && <div className="order-actions"><button disabled>Request cancellation</button><button disabled>Request a return</button><span>Order actions require a verified order service.</span></div>}<button className="primary-button" onClick={() => navigate('/account')}>ACCOUNT OPTIONS</button></div>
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
  const parts = path.split('/').filter(Boolean)

  if (parts[0] === 'products' && parts[1]) {
    const product = productBySlug(parts[1])
    return product ? <ProductPage product={product} navigate={navigate} cart={cart} setCart={setCart} wishlist={wishlist} setWishlist={setWishlist} recentlyViewed={props.recentlyViewed} /> : <NotFound navigate={navigate} />
  }
  if (parts[0] === 'collections' || parts[0] === 'categories') {
    const slug = parts[1] || 'all'
    if (slug === 'sale') return <InfoPage slug="sale" navigate={navigate} />
    const products = slug === 'all' || slug === 'collections'
      ? catalog
      : catalog.filter((product) => product.category === slug || product.tags.includes(slug) || product.collection.toLowerCase().replaceAll(' ', '-') === slug)
    const title = categoryLabels[slug] || (slug === 'all' ? 'Shop All' : slug.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()))
    return <ListingPage products={products} title={title} copy="Explore thoughtfully designed pieces for every day and every journey." navigate={navigate} wishlist={wishlist} setWishlist={setWishlist} />
  }
  if (parts[0] === 'search') {
    const query = new URLSearchParams(search).get('q')?.trim() || ''
    const results = query ? catalog.filter((product) => `${product.name} ${product.category} ${product.collection} ${product.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase())) : []
    return <div className="commerce-page"><PageTitle eyebrow="SEARCH" title={query ? `Results for “${query}”` : 'Search'} copy={query ? `${results.length} matching pieces` : 'Enter a name, category or collection to explore.'} />
      <form className="results-search" onSubmit={(event) => { event.preventDefault(); const value = new FormData(event.currentTarget).get('q'); navigate(`/search?q=${encodeURIComponent(String(value || ''))}`) }}><Search size={18} /><input name="q" defaultValue={query} placeholder="Search collections and essentials" /><button>SEARCH</button></form>
      {results.length ? <div className="catalog-grid">{results.map((product) => <ProductCard key={product.id} product={product} navigate={navigate} wishlist={wishlist} setWishlist={setWishlist} />)}</div> : query ? <div className="empty-state"><p>No matching products found.</p><button className="text-link" onClick={()=>navigate('/collections/all')}>BROWSE ALL PIECES</button></div> : <div className="search-suggestions"><span>Explore</span>{['Men','Women','Accessories','Travel'].map((item)=><button key={item} onClick={()=>navigate(`/collections/${item.toLowerCase()}`)}>{item}<ArrowRight size={14}/></button>)}</div>}
    </div>
  }
  if (path === '/cart') return <CartPage cart={cart} setCart={setCart} navigate={navigate} />
  if (path === '/checkout') return <CheckoutPage cart={cart} navigate={navigate} />
  if (path === '/order-confirmation') return <div className="commerce-page"><PageTitle eyebrow="ORDER STATUS" title="No order has been placed" copy="Order placement is currently unavailable. No payment or order confirmation has been created." /><div className="empty-state"><button className="primary-button" onClick={() => navigate('/cart')}>RETURN TO YOUR BAG</button></div></div>
  if (path === '/wishlist') return <WishlistPage wishlist={wishlist} setWishlist={setWishlist} navigate={navigate} />
  if (path === '/account' || path.startsWith('/account/login') || path.startsWith('/account/register')) return <AccountPage navigate={navigate} />
  if (path.startsWith('/account/orders') || path.startsWith('/orders/')) return <AccountOrdersPage path={path} navigate={navigate} />
  if (path === '/track-order') return <TrackOrderPage navigate={navigate} />
  const infoSlugRaw = parts[0] === 'pages' ? parts[1] : parts[0]
  const infoAliases: Record<string, string> = { faqs: 'faq', 'returns-refunds': 'returns', 'shipping-policy': 'shipping', 'privacy-policy': 'privacy', 'terms-conditions': 'terms', 'terms-and-conditions': 'terms', 'leather-care-guide': 'leather-care', 'corporate-gifting': 'gifting' }
  const infoSlug = infoAliases[infoSlugRaw] || infoSlugRaw
  if (information[infoSlug]) return <InfoPage slug={infoSlug} navigate={navigate} />
  return <NotFound navigate={navigate} />
}

function InfoPage({ slug, navigate }: { slug: string; navigate: Props['navigate'] }) {
  const page = information[slug]
  return <div className="commerce-page info-page"><nav className="breadcrumbs"><button onClick={()=>navigate('/')}>Home</button><ChevronRight size={14}/><span>{page.title}</span></nav><PageTitle eyebrow="PELINO FIRENZA" title={page.title} />
    <div className="info-copy">{page.paragraphs.map((paragraph)=><p key={paragraph}>{paragraph}</p>)}{slug === 'contact' && <p>Contact: details to be configured.</p>}<button className="text-link" onClick={()=>navigate('/collections/all')}>CONTINUE EXPLORING <ArrowRight size={15}/></button></div>
  </div>
}

function NotFound({ navigate }: { navigate: Props['navigate'] }) {
  return <div className="commerce-page empty-state not-found"><p className="eyebrow">404 · PAGE NOT FOUND</p><h1>Somewhere else, perhaps.</h1><p>The page you are looking for may have moved or is not available yet.</p><button className="primary-button" onClick={()=>navigate('/')}>RETURN HOME</button></div>
}
