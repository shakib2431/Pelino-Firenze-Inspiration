import { useEffect, useState } from 'react'
import {
  ArrowRight, ChevronDown, ChevronRight, Heart, Menu, Search, ShoppingBag,
  UserRound, X, Gem, Ruler, BriefcaseBusiness, Gift,
  Plus, Minus,
} from 'lucide-react'
import { brand, campaignImageUrl, categories, heroSlides, imageUrl, resolveSwatchColor } from './data/site'
import { catalog, productBySlug } from './data/catalog'
import CommercePage, { type CartLine } from './components/CommercePage'
import AdminPage from './components/AdminPage'
import { loadCatalog } from './services/catalog'
import { supabase } from './services/supabase'
import './App.css'

const announcements = [
  'Premium Leather Craftsmanship.',
  'Complimentary Shipping Across India.',
  'Discover the PELEINO FIRENZE Collection.',
]

const slugify = (value: string) => value.toLowerCase().replace(/['’]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function SocialIcon({ platform }: { platform: 'instagram' | 'facebook' | 'youtube' }) {
  if (platform === 'instagram') {
    return <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r=".75" fill="currentColor" stroke="none" />
    </svg>
  }
  if (platform === 'facebook') {
    return <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="currentColor">
      <path d="M13.5 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.6 1.6-1.6h1.7V3.8c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V10H7.3v3h2.8v8z" />
    </svg>
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7">
    <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
    <path d="m10 9 5.5 3-5.5 3z" fill="currentColor" stroke="none" />
  </svg>
}

function readCart(): CartLine[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem('pelino-cart') || '[]')
    if (!Array.isArray(saved)) throw new Error('Stored cart has an invalid shape.')
    return saved.filter((line): line is CartLine => {
      if (!line || typeof line !== 'object') return false
      const candidate = line as Record<string, unknown>
      return typeof candidate.productId === 'string'
        && typeof candidate.color === 'string'
        && typeof candidate.size === 'string'
        && typeof candidate.quantity === 'number'
        && Number.isInteger(candidate.quantity)
        && candidate.quantity > 0
        && candidate.quantity <= 50
    })
  } catch (error) {
    console.warn('Saved shopping bag could not be read.', error)
    return []
  }
}

function readProductIds(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) || '[]')
    if (!Array.isArray(saved)) throw new Error(`Stored ${key} data has an invalid shape.`)
    return saved.filter((id): id is string => typeof id === 'string')
  } catch (error) {
    console.warn(`Saved ${key} data could not be read.`, error)
    return []
  }
}

function App() {
  const [currentPath, setCurrentPath] = useState(window.location.pathname)
  const [currentSearch, setCurrentSearch] = useState(window.location.search)
  const [storeProducts, setStoreProducts] = useState(catalog)
  const [catalogSource, setCatalogSource] = useState<'preview' | 'supabase'>('preview')
  const [catalogError, setCatalogError] = useState('')
  const [cart, setCart] = useState<CartLine[]>(readCart)
  const [wishlist, setWishlist] = useState<string[]>(() => readProductIds('pelino-wishlist'))
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(() => {
    const saved = readProductIds('pelino-recent')
    const initialProduct = productBySlug(window.location.pathname.split('/')[2] || '')
    return initialProduct ? [initialProduct.id, ...saved.filter((id) => id !== initialProduct.id)].slice(0, 6) : saved
  })
  const [announcement, setAnnouncement] = useState(0)
  const [activeHeroSlide, setActiveHeroSlide] = useState(0)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [megaOpen, setMegaOpen] = useState(false)
  const [mobileGroup, setMobileGroup] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [subscribed, setSubscribed] = useState(false)
  const [newsletterMessage, setNewsletterMessage] = useState('')

  useEffect(() => {
    let active = true
    loadCatalog()
      .then(({ products, source }) => {
        if (!active) return
        setStoreProducts(products)
        setCatalogSource(source)
        setCatalogError('')
        if (source === 'supabase') {
          const productIds = new Set(products.map((product) => product.id))
          setWishlist((current) => current.filter((id) => productIds.has(id)))
          setRecentlyViewed((current) => current.filter((id) => productIds.has(id)))
          setCart((current) => current.filter((line) => {
            const product = products.find((item) => item.id === line.productId)
            return Boolean(product && product.colors.includes(line.color) && product.sizes.includes(line.size))
          }))
        }
      })
      .catch((error: unknown) => {
        console.error('Live product catalogue could not be loaded.', error)
        if (!active) return
        setCatalogError(error instanceof Error
          ? error.message
          : 'The live product catalogue could not be loaded.')
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const slug = currentPath.split('/')[2]
    const product = currentPath.startsWith('/products/') && slug
      ? storeProducts.find((item) => item.slug === slug)
      : undefined
    const query = new URLSearchParams(currentSearch).get('q')
    const pageTitle = product
      ? `${product.name} | ${brand.name}`
      : currentPath === '/'
        ? `${brand.name} — Elegance in Every Detail`
        : currentPath === '/search' && query
          ? `Search: ${query} | ${brand.name}`
          : `${(currentPath.split('/').filter(Boolean).pop() || 'Shop').replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())} | ${brand.name}`
    document.title = pageTitle
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    if (description) description.content = product?.description || brand.description
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (brand.siteUrl) {
      if (!canonical) {
        canonical = document.createElement('link')
        canonical.rel = 'canonical'
        document.head.append(canonical)
      }
      canonical.href = new URL(currentPath, brand.siteUrl).toString()
    } else {
      canonical?.remove()
    }
  }, [currentPath, currentSearch, storeProducts])

  const navigate = (path: string) => {
    const product = path.startsWith('/products/')
      ? storeProducts.find((item) => item.slug === path.split('/')[2])
      : undefined
    if (product) setRecentlyViewed((current) => [product.id, ...current.filter((id) => id !== product.id)].slice(0, 6))
    window.history.pushState({}, '', path)
    setCurrentPath(window.location.pathname)
    setCurrentSearch(window.location.search)
    setSearchOpen(false)
    setCartOpen(false)
    setMobileOpen(false)
    setMegaOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname)
      setCurrentSearch(window.location.search)
      const product = window.location.pathname.startsWith('/products/')
        ? storeProducts.find((item) => item.slug === window.location.pathname.split('/')[2])
        : undefined
      if (product) setRecentlyViewed((current) => [product.id, ...current.filter((id) => id !== product.id)].slice(0, 6))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [storeProducts])

  useEffect(() => { try { localStorage.setItem('pelino-cart', JSON.stringify(cart)) } catch (error) { console.warn('Shopping bag could not be saved.', error) } }, [cart])
  useEffect(() => { try { localStorage.setItem('pelino-wishlist', JSON.stringify(wishlist)) } catch (error) { console.warn('Wishlist could not be saved.', error) } }, [wishlist])
  useEffect(() => { try { localStorage.setItem('pelino-recent', JSON.stringify(recentlyViewed)) } catch (error) { console.warn('Recently viewed products could not be saved.', error) } }, [recentlyViewed])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setAnnouncement((value) => (value + 1) % announcements.length)
    }, 4000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches)
    updatePreference()
    mediaQuery.addEventListener('change', updatePreference)
    return () => mediaQuery.removeEventListener('change', updatePreference)
  }, [])

  useEffect(() => {
    if (prefersReducedMotion || currentPath !== '/') return
    const timer = window.setInterval(() => {
      setActiveHeroSlide((slide) => (slide + 1) % heroSlides.length)
    }, 5500)
    return () => window.clearInterval(timer)
  }, [currentPath, prefersReducedMotion])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSearchOpen(false)
        setCartOpen(false)
        setMobileOpen(false)
        setMegaOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    document.body.style.overflow = searchOpen || cartOpen || mobileOpen ? 'hidden' : ''
  }, [searchOpen, cartOpen, mobileOpen])

  const submitNewsletter = (event: React.FormEvent) => {
    event.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setNewsletterMessage('Enter a valid email address.')
      return
    }
    setSubscribed(true)
    setNewsletterMessage('Newsletter signup is not connected yet. Your email was not sent or stored.')
  }

  const checkoutReady = Boolean(supabase && catalogSource === 'supabase' && !catalogError)
  const catalogNotice = catalogError
    ? 'The live catalogue is unavailable. Preview products are shown and checkout is disabled.'
    : !supabase
      ? 'Preview mode: Supabase is not configured, so checkout is disabled.'
      : ''

  if (currentPath === '/admin' || currentPath.startsWith('/admin/')) {
    return <AdminPage />
  }

  return (
    <>
      <div className="announcement" role="region" aria-label="Announcements">
        <p key={announcement}>{announcements[announcement]}</p>
      </div>
      {catalogNotice && <div className="storefront-status" role="status">{catalogNotice}</div>}

      <header className="header">
        <button className="icon-button mobile-only" aria-label="Open menu" onClick={() => setMobileOpen(true)}>
          <Menu size={22} strokeWidth={1.5} />
        </button>
        <a className="wordmark" href="/" aria-label={`${brand.name} home`} onClick={(event) => { event.preventDefault(); navigate('/') }}>
          <img className="brand-logo" src="/pelino-logo.png" alt="" />
        </a>
        <nav className="desktop-nav" aria-label="Primary navigation">
          {['Shop', 'Men', 'Women', 'Accessories', 'Travel', 'Collections', 'Sale', 'Best Sellers'].map((item) => (
            <button
              key={item}
              className={`nav-link${item === 'Sale' ? ' nav-link-sale' : ''}`}
              onMouseEnter={() => setMegaOpen(item === 'Shop' || item === 'Men' || item === 'Women')}
              aria-expanded={item === 'Shop' ? megaOpen : undefined}
              onClick={() => item === 'Shop' ? setMegaOpen(true) : navigate(`/collections/${item.toLowerCase().replaceAll(' ', '-')}`)}
            >
              {item}{item === 'Shop' && <ChevronDown size={12} />}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <button className="icon-button" aria-label="Search" onClick={() => setSearchOpen(true)}><Search size={20} strokeWidth={1.5} /></button>
          <button className="icon-button wishlist-header" aria-label="Wishlist" onClick={() => navigate('/wishlist')}><Heart size={20} strokeWidth={1.5} /><span className="bag-dot">{wishlist.length}</span></button>
          <button className="icon-button desktop-action" aria-label="Account" onClick={() => navigate('/account')}><UserRound size={20} strokeWidth={1.5} /></button>
          <button className="icon-button" aria-label="Shopping bag" onClick={() => setCartOpen(true)}>
            <ShoppingBag size={20} strokeWidth={1.5} /><span className="bag-dot">{cart.reduce((sum, item) => sum + item.quantity, 0)}</span>
          </button>
        </div>
      </header>

      {megaOpen && (
        <div className="mega-menu" onMouseLeave={() => setMegaOpen(false)}>
          <button className="mega-close" aria-label="Close shop menu" onClick={() => setMegaOpen(false)}><X size={17} /></button>
          <div className="mega-grid">
            {[
              ['MEN', ['Wallets', 'Crossbody Bags', 'Laptop Bags', 'Backpacks', 'Belts', 'Bundles', 'Pouches']],
              ['WOMEN', ['Wallets', 'Handbags', 'Sling Bags', 'Shoulder Bags', 'Backpacks', 'Coin Cases', 'Bundles', 'Bag Charms', 'Tote Bags', 'Beauty Organisers']],
              ['CASES', ['Watch Cases', 'Pen Cases', 'Card Cases', 'Key Cases', 'Key Rings', 'Lipstick Cases', 'Sunglass Cases']],
              ['ACCESSORIES', ['Chest Harness Bags', 'Laptop & iPad Covers', 'Waist Pouches', 'Portfolio Bags', 'Living Essentials', 'Gift Hampers', 'Mesh Pouches']],
              ['TRAVEL', ['Duffel Bags', 'Toiletry Bags', 'Passport Wallets', 'Makeup & Jewellery Organisers']],
              ['COLLECTIONS', ['Suede Stories', 'Darling', 'Her Vanity', 'Botanica', '9 to 9', 'Transit', 'Luxury Essentials']],
            ].map(([title, links]) => (
              <div className="mega-column" key={title as string}>
                <h3>{title as string}</h3>
                {(links as string[]).map((link) => <a href={`/collections/${slugify(link)}`} key={link} onClick={(event) => { event.preventDefault(); navigate(`/collections/${slugify(link)}`) }}>{link}</a>)}
              </div>
            ))}
            <a className="mega-feature" href="/collections/collections" onClick={(event) => { event.preventDefault(); navigate('/collections/collections') }}>
              <img src={imageUrl('photo-1590874103328-eac38a683ce7', 700)} alt="PELEINO FIRENZE collection" />
              <span>New Collection <ArrowRight size={16} /></span>
            </a>
          </div>
        </div>
      )}

      {currentPath === '/' ? <main>
        <section
          className="hero"
          aria-label="Featured collections"
          aria-roledescription="carousel"
        >
          {heroSlides.map((slide, index) => (
            <div
              className={`hero-slide${index === activeHeroSlide ? ' is-active' : ''}`}
              key={slide.eyebrow}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${heroSlides.length}: ${slide.eyebrow}`}
              aria-hidden={index !== activeHeroSlide}
            >
              <picture>
                <source media="(max-width: 820px)" srcSet={slide.mobileImage} />
                <img
                  className="hero-image"
                  src={slide.image}
                  alt={slide.imageAlt}
                  style={{ objectPosition: slide.position }}
                  fetchPriority={index === 0 ? 'high' : 'auto'}
                  loading={index === 0 ? 'eager' : 'lazy'}
                />
              </picture>
              <div className="hero-shade" />
              <div className="hero-content">
                <p className="eyebrow">{slide.eyebrow}</p>
                <h1>{slide.title}</h1>
                <p className="hero-copy">{slide.copy}</p>
                <div className="hero-buttons">
                  <a
                    className="button button-dark"
                    href={slide.href}
                    onClick={(event) => { event.preventDefault(); navigate(slide.href) }}
                    tabIndex={index === activeHeroSlide ? 0 : -1}
                  >
                    {slide.action} <ArrowRight size={15} />
                  </a>
                </div>
              </div>
            </div>
          ))}
        </section>

        <section className="section category-section" id="shop">
          <div className="section-heading"><p>DISCOVER YOUR ESSENTIALS</p><h2>Shop by Category</h2></div>
          <nav className="category-grid" aria-label="Shop by category">
            {categories.map((category) => (
              <a className="category-card" href={`/collections/${slugify(category.name)}`} key={category.name} onClick={(event) => { event.preventDefault(); navigate(`/collections/${slugify(category.name)}`) }}>
                <div className="category-image"><img src={category.image} alt={category.name} loading="lazy" /></div>
                <h3>{category.name}</h3>
              </a>
            ))}
          </nav>
        </section>

        <section className="section loved-section">
          <div className="loved-heading">
            <p className="eyebrow">CUSTOMER FAVOURITES</p>
            <h2>Most-Loved PELEINO FIRENZE Pieces</h2>
          </div>
          <div className="loved-products">
            <div className="product-grid">
              {storeProducts.slice(0, 4).map((product) => (
                <article className="product-card" key={product.name}>
                  <div className="product-image">
                    <button className="product-image-link" onClick={() => navigate(`/products/${product.slug}`)} aria-label={`View ${product.name}`}><img src={product.images[0]} alt={product.name} loading="lazy" /></button>
                    <button className="wishlist" aria-label={`Add ${product.name} to wishlist`} onClick={(event) => { event.stopPropagation(); setWishlist(wishlist.includes(product.id) ? wishlist.filter((id) => id !== product.id) : [...wishlist, product.id]) }}><Heart size={18} fill={wishlist.includes(product.id) ? 'currentColor' : 'none'} /></button>
                    <button className="quick-view" onClick={(event) => { event.stopPropagation(); navigate(`/products/${product.slug}`) }}>VIEW DETAILS</button>
                  </div>
                  <h3>{product.name}</h3>
                  <p className="price">{product.price === null ? 'Price to be announced' : `₹${product.price / 100}`}</p>
                  <div className="loved-swatches" role="group" aria-label={`Preview colours: ${product.colors.join(', ')}`}>
                    {product.colors.map((color) => <span key={color} title={color} style={{ backgroundColor: resolveSwatchColor(color) }} />)}
                  </div>
                </article>
              ))}
            </div>
            <button className="loved-view-all" onClick={() => navigate('/collections/all')}>VIEW ALL FAVOURITES <ArrowRight size={15} /></button>
          </div>
        </section>

        <section className="section collections-section" id="collections">
          <div className="section-heading"><p>CURATED WORLDS</p><h2>Explore Collections</h2></div>
          <div className="collection-grid">
            {[
              ['New Arrivals', 'photo-1584917865442-de89df76afd3'],
              ["Men's Collection", 'photo-1553062407-98eeb64c6a62'],
              ["Women's Collection", 'photo-1590874103328-eac38a683ce7'],
              ['Travel Collection', 'photo-1553531384-cc64ac80f931'],
              ['Everyday Essentials', 'photo-1627123424574-724758594e93'],
            ].map(([title, photo], index) => (
              <a className={`collection-card collection-${index + 1}`} href={`/collections/${title === 'Travel Collection' ? 'travel' : title === "Men's Collection" ? 'men' : title === "Women's Collection" ? 'women' : 'collections'}`} key={title} onClick={(event) => { event.preventDefault(); navigate(`/collections/${title === 'Travel Collection' ? 'travel' : title === "Men's Collection" ? 'men' : title === "Women's Collection" ? 'women' : 'collections'}`) }}>
                <img src={imageUrl(photo, 1000)} alt={title} loading="lazy" />
                <div className="collection-overlay"><h3>{title}</h3></div>
              </a>
            ))}
          </div>
        </section>

        <section className="gifting-section">
          <div className="gifting-copy">
            <p className="eyebrow">THE PELINO GIFTING EDIT</p>
            <h2>Give something they’ll keep close.</h2>
            <p className="gifting-intro">Considered pieces for milestones, gestures and everyday moments.</p>
            <div className="gifting-links">
              {[
                ['01', 'Gifts for Him', 'Everyday pieces, thoughtfully chosen.', '/collections/men'],
                ['02', 'Gifts for Her', 'Considered details for her daily edit.', '/collections/women'],
                ['03', 'Corporate Gifting', 'A considered gesture for your team.', '/pages/gifting'],
                ['04', 'Curated Gift Sets', 'A collection of pieces to make it personal.', '/collections/all'],
              ].map(([number, gift, copy, path]) => (
                <a href={path} key={gift} onClick={(event) => { event.preventDefault(); navigate(path) }}>
                  <span className="gift-number">{number}</span>
                  <span className="gift-link-copy"><strong>{gift}</strong><small>{copy}</small></span>
                  <ChevronRight size={17} />
                </a>
              ))}
            </div>
            <button className="gifting-cta" onClick={() => navigate('/pages/gifting')}>EXPLORE GIFTING <ArrowRight size={15} /></button>
          </div>
          <div className="gifting-visual">
            <picture>
              <source media="(max-width: 820px)" srcSet={campaignImageUrl('20380721', 900, 1100)} />
              <img src={campaignImageUrl('20380721', 1400, 1200)} alt="A woman reaching into a cognac leather handbag" loading="lazy" />
            </picture>
            <div className="gifting-image-caption"><span>THE ART OF GIVING</span><strong>Made meaningful, one detail at a time.</strong></div>
          </div>
        </section>

        <section className="section promise-section">
          <div className="section-heading"><p>THE PELEINO FIRENZE PROMISE</p><h2>Made for a life well lived</h2></div>
          <div className="promise-grid">
            {[
              ['01', 'PREMIUM MATERIALS', 'Thoughtfully selected materials and refined finishing.'],
              ['02', 'CRAFTED WITH PRECISION', 'Attention to detail, functionality and timeless design.'],
              ['03', 'DESIGNED FOR EVERYDAY', 'Functional essentials that complement modern lifestyles.'],
            ].map(([number, title, copy]) => (
              <article key={title}><span>{number}</span><h3>{title}</h3><p>{copy}</p></article>
            ))}
          </div>
        </section>

        <section className="store-section">
          <picture>
            <source media="(max-width: 820px)" srcSet={campaignImageUrl('35989689', 900, 1100)} />
            <img src={campaignImageUrl('35989689', 1800, 1000)} alt="Leather bags and accessories displayed in a boutique" loading="lazy" />
          </picture>
          <div className="store-card">
            <p className="eyebrow">THE LEATHER COLLECTION</p>
            <h2>A piece for every journey.</h2>
            <p>Discover leather bags and everyday essentials, made to move with you.</p>
            <a className="text-link" href="/collections/all" onClick={(event) => { event.preventDefault(); navigate('/collections/all') }}>SHOP ALL BAGS <ArrowRight size={15} /></a>
          </div>
        </section>

        <section className="story-section" id="story">
          <div className="story-image"><img src={campaignImageUrl('4452603', 1200, 900)} alt="Leather wallet being stitched by hand on a craft table" loading="lazy" /></div>
          <div className="story-copy">
            <p className="eyebrow">OUR STORY</p>
            <h2>Crafted to Become Timeless.</h2>
            <p>At PELEINO FIRENZE, we believe exceptional accessories are defined by thoughtful design, refined materials and attention to every detail.</p>
            <a className="text-link" href="#footer">DISCOVER OUR PHILOSOPHY <ArrowRight size={15} /></a>
          </div>
        </section>

        <section className="benefits-section" aria-label="The PELEINO FIRENZE difference">
          {[
            [Gem, 'CONSIDERED MATERIALS', 'Refined textures and thoughtful finishes.'],
            [Ruler, 'TIMELESS DESIGN', 'Clean silhouettes with lasting appeal.'],
            [BriefcaseBusiness, 'EVERYDAY FUNCTION', 'Thoughtful details for modern routines.'],
            [Gift, 'THE GIFTING EDIT', 'Pieces for personal and meaningful moments.'],
            [Heart, 'THE PELINO FEEL', 'Warm neutrals with a quietly distinctive finish.'],
          ].map(([Icon, title, copy]) => (
            <article key={title as string}><Icon size={25} strokeWidth={1.3} aria-hidden="true" /><h3>{title as string}</h3><p>{copy as string}</p></article>
          ))}
        </section>

        <section className="newsletter-section">
          <p className="eyebrow">THE PELEINO FIRENZE WORLD</p>
          <h2>Be Part of Something Timeless.</h2>
          {subscribed ? (
            <p className="success-message" role="status">{newsletterMessage}</p>
          ) : (
            <form onSubmit={submitNewsletter} noValidate>
              <label className="sr-only" htmlFor="newsletter-email">Email address</label>
              <input id="newsletter-email" type="email" required placeholder="Email address" value={email} onChange={(event) => setEmail(event.target.value)} />
              <button type="submit">SUBSCRIBE <ArrowRight size={15} /></button>
            </form>
          )}
          {!subscribed && newsletterMessage && <p className="success-message" role="status">{newsletterMessage}</p>}
        </section>
      </main> : <CommercePage path={currentPath} search={currentSearch} navigate={navigate} cart={cart} wishlist={wishlist} setCart={setCart} setWishlist={setWishlist} recentlyViewed={recentlyViewed} products={storeProducts} checkoutReady={checkoutReady} catalogNotice={catalogNotice} />}

      <footer className="footer" id="footer">
        <div className="footer-main">
          <div className="footer-brand">
            <a className="wordmark footer-wordmark" href="/" aria-label={`${brand.name} home`} onClick={(event) => { event.preventDefault(); navigate('/') }}><img className="brand-logo" src="/pelino-logo.png" alt="" /></a>
            <p>{brand.description}</p>
            <div className="socials">
              {[
                { name: 'Instagram', platform: 'instagram' as const, href: brand.socialLinks.instagram },
                { name: 'Facebook', platform: 'facebook' as const, href: brand.socialLinks.facebook },
                { name: 'YouTube', platform: 'youtube' as const, href: brand.socialLinks.youtube },
              ].map(({ name, platform, href }) => href ? (
                <a href={href} key={name} aria-label={name} target="_blank" rel="noreferrer"><SocialIcon platform={platform} /></a>
              ) : (
                <span key={name} aria-label={`${name} profile link not configured`} title={`${name} profile link not configured`}><SocialIcon platform={platform} /></span>
              ))}
            </div>
          </div>
          <div className="footer-links">
            <h3>SHOP</h3>{['Men','Women','Accessories','Travel','Best Sellers','New Arrivals'].map((link)=><a href={`/collections/${slugify(link)}`} key={link} onClick={(event)=>{event.preventDefault();navigate(`/collections/${slugify(link)}`)}}>{link}</a>)}
          </div>
          <div className="footer-links">
            <h3>CUSTOMER SUPPORT</h3>{[['About Us','/pages/about'],['Contact Us','/pages/contact'],['FAQs','/pages/faq'],['Track Order','/track-order'],['Corporate Gifting','/pages/gifting'],['My Account','/account'],['Order History','/account/orders']].map(([link,path])=><a href={path} key={link} onClick={(event)=>{event.preventDefault();navigate(path)}}>{link}</a>)}
          </div>
          <div className="footer-links">
            <h3>POLICIES</h3>{[['Shipping Policy','/pages/shipping'],['Returns & Refunds','/pages/returns'],['Privacy Policy','/pages/privacy'],['Terms & Conditions','/pages/terms'],['Leather Care Guide','/pages/leather-care']].map(([link,path])=><a href={path} key={link} onClick={(event)=>{event.preventDefault();navigate(path)}}>{link}</a>)}
          </div>
        </div>
        <div className="footer-bottom"><p>© 2026 PELEINO FIRENZE. All rights reserved.</p><p>{brand.contactEmail} · {brand.contactPhone}</p></div>
      </footer>

      {searchOpen && (
        <div className="overlay search-overlay" role="dialog" aria-modal="true" aria-label="Search">
          <button className="overlay-close" aria-label="Close search" onClick={() => setSearchOpen(false)}><X size={24} /></button>
          <div className="search-content">
            <p className="eyebrow">SEARCH PELEINO FIRENZE</p>
            <form className="search-input-wrap" onSubmit={(event) => { event.preventDefault(); navigate(`/search?q=${encodeURIComponent(searchQuery)}`) }}><Search size={22} /><input autoFocus placeholder="What are you looking for?" aria-label="Search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} /><button type="button" onClick={() => setSearchQuery('')}>CLEAR</button><button type="submit" className="search-submit">SEARCH</button></form>
            <div className="suggested"><p>{searchQuery.trim() ? 'SUGGESTED PRODUCTS' : 'POPULAR SEARCHES'}</p>{searchQuery.trim()
              ? storeProducts.filter((product) => `${product.name} ${product.category} ${product.collections.join(' ')} ${product.tags.join(' ')}`.toLowerCase().includes(searchQuery.toLowerCase())).slice(0, 5).map((product) => <button key={product.id} onClick={() => navigate(`/products/${product.slug}`)}>{product.name}</button>)
              : ['Shoulder Bags','Wallets','Laptop Bags','Travel','New Arrivals'].map((item)=><button key={item} onClick={() => navigate(`/search?q=${encodeURIComponent(item)}`)}>{item}</button>)}</div>
          </div>
        </div>
      )}

      {cartOpen && (
        <>
          <button className="drawer-backdrop" aria-label="Close cart" onClick={() => setCartOpen(false)} />
          <aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Shopping bag">
            <div className="drawer-header"><h2>Shopping Bag <span>({cart.reduce((sum, item) => sum + item.quantity, 0)})</span></h2><button aria-label="Close cart" onClick={() => setCartOpen(false)}><X size={22} /></button></div>
            {cart.length ? <div className="drawer-cart-content">{cart.map((line, index) => { const product = storeProducts.find((item) => item.id === line.productId); return product ? <div className="drawer-cart-line" key={`${line.productId}-${index}`}><img src={product.images[0]} alt="" /><div><strong>{product.name}</strong><span>{line.color} · Qty {line.quantity}</span><span>{product.price === null ? 'Price to be announced' : `₹${(product.price / 100).toLocaleString('en-IN')}`}</span></div><button aria-label={`Remove ${product.name}`} onClick={() => setCart(cart.filter((_, lineIndex) => lineIndex !== index))}><X size={16}/></button></div> : null })}<p className="drawer-note">Prices and availability will be confirmed before orders are enabled.</p><button className="primary-button full-button" onClick={() => navigate('/cart')}>VIEW BAG</button><button className="continue-link" onClick={() => navigate('/collections/all')}>CONTINUE SHOPPING</button></div>
              : <div className="empty-cart"><ShoppingBag size={38} strokeWidth={1} /><h3>Your bag is empty</h3><p>Discover accessories designed for every journey.</p><button onClick={() => navigate('/collections/all')}>CONTINUE SHOPPING</button></div>}
          </aside>
        </>
      )}

      {mobileOpen && (
        <>
          <button className="drawer-backdrop" aria-label="Close menu" onClick={() => setMobileOpen(false)} />
          <aside className="mobile-drawer" role="dialog" aria-modal="true" aria-label="Mobile navigation">
            <div className="drawer-header"><a className="wordmark" href="/" aria-label={`${brand.name} home`} onClick={(event) => { event.preventDefault(); navigate('/') }}><img className="brand-logo" src="/pelino-logo.png" alt="" /></a><button aria-label="Close menu" onClick={() => setMobileOpen(false)}><X size={22} /></button></div>
            <button className="mobile-search" onClick={() => { setMobileOpen(false); setSearchOpen(true) }}><Search size={18} /> Search</button>
            <nav className="mobile-nav">
              {[
                ['Shop', ['Women', 'Men', 'Accessories', 'Travel', 'Collections']],
                ['Men', ['Wallets', 'Crossbody Bags', 'Laptop Bags', 'Backpacks', 'Belts']],
                ['Women', ['Wallets', 'Handbags', 'Sling Bags', 'Shoulder Bags', 'Tote Bags']],
                ['Accessories', ['Watch Cases', 'Key Cases', 'Laptop Covers', 'Gift Hampers']],
                ['Travel', ['Duffel Bags', 'Toiletry Bags', 'Passport Wallets']],
                ['Collections', ['Suede Stories', 'Darling', 'Botanica', 'Transit']],
              ].map(([title, links]) => (
                <div className="mobile-group" key={title as string}>
                  <button onClick={() => setMobileGroup(mobileGroup === title ? null : title as string)}><span>{title as string}</span>{mobileGroup === title ? <Minus size={18}/> : <Plus size={18}/>}</button>
                  {mobileGroup === title && <div className="mobile-links">{(links as string[]).map((link)=><a href={`/collections/${slugify(link)}`} key={link} onClick={(event)=>{event.preventDefault();navigate(`/collections/${slugify(link)}`)}}>{link}</a>)}</div>}
                </div>
              ))}
              <button className="mobile-sale-link" onClick={() => navigate('/collections/sale')}>Sale</button>
            </nav>
            <div className="mobile-account-links"><button onClick={()=>navigate('/account')}>My Account</button><button onClick={()=>navigate('/account/orders')}>Order History</button><button onClick={()=>navigate('/wishlist')}>Wishlist ({wishlist.length})</button></div>
          </aside>
        </>
      )}

      <div className="site-snow" aria-hidden="true">
        {Array.from({ length: 12 }, (_, flakeIndex) => (
          <span className="site-snowflake" key={flakeIndex}>❄</span>
        ))}
      </div>
    </>
  )
}

export default App
