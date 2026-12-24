import { useEffect, useState } from 'react'
import {
  ArrowRight, ChevronDown, ChevronRight, Heart, Menu, Moon, Search, ShoppingBag, Sun,
  UserRound, X, Gem, Ruler, BriefcaseBusiness, Gift,
  Plus, Minus,
} from 'lucide-react'
import { translate as t, localizeSiteText as localize } from './i18n'
import { imageUrl, resolveSwatchColor } from './data/site'
import { catalog, productBySlug } from './data/catalog'
import CommercePage, { type CartLine } from './components/CommercePage'
import AdminPage from './components/AdminPage'
import CustomerAssistant from './components/CustomerAssistant'
import { loadCatalog } from './services/catalog'
import { supabase } from './services/supabase'
import { defaultSiteContent, loadSiteContent, normalizeSiteContent, type HomeSection } from './services/site-content'
import { LocalizationProvider } from './LocalizationProvider'
import { useLocalization } from './localization-context'
import { countryFlag } from './services/localization'
import './App.css'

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

function Storefront() {
  const {
    countryCode, language, currency, rateStatus, displayCurrency,
    countries, languages, setCountryCode, setLanguage, formatMoney,
  } = useLocalization()
  const [currentPath, setCurrentPath] = useState(window.location.pathname)
  const [currentSearch, setCurrentSearch] = useState(window.location.search)
  const [siteContent, setSiteContent] = useState(defaultSiteContent)
  const [siteContentNotice, setSiteContentNotice] = useState('')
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
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const savedTheme = localStorage.getItem('pelino-theme')
      if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme
    } catch (error) {
      console.warn('Saved display theme could not be read.', error)
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  const [email, setEmail] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [subscribed, setSubscribed] = useState(false)
  const [newsletterMessage, setNewsletterMessage] = useState('')
  const { brand, categories, heroSlides } = siteContent
  const activeHeroIndex = Math.min(activeHeroSlide, Math.max(heroSlides.length - 1, 0))

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    try {
      localStorage.setItem('pelino-theme', theme)
    } catch (error) {
      console.warn('Display theme could not be saved.', error)
    }
  }, [theme])

  useEffect(() => {
    let active = true
    loadSiteContent()
      .then((content) => { if (active) setSiteContent(content) })
      .catch((error: unknown) => {
        console.error('Published website content could not be loaded.', error)
        if (active) setSiteContentNotice('Some website content could not be loaded. The built-in storefront content is shown.')
      })
    const onSiteContentUpdated = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail
      setSiteContent(normalizeSiteContent(detail))
      setSiteContentNotice('')
    }
    window.addEventListener('site-content-updated', onSiteContentUpdated)
    return () => {
      active = false
      window.removeEventListener('site-content-updated', onSiteContentUpdated)
    }
  }, [])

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
  }, [currentPath, currentSearch, storeProducts, brand])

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
    if (!siteContent.announcements.length) return
    const timer = window.setInterval(() => {
      setAnnouncement((value) => (value + 1) % siteContent.announcements.length)
    }, 4000)
    return () => window.clearInterval(timer)
  }, [siteContent.announcements.length])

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
  }, [currentPath, prefersReducedMotion, heroSlides.length])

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
  const renderHomeSection = (section: HomeSection) => {
    const sectionEyebrow = localize(section.eyebrow, language)
    const sectionTitle = localize(section.title, language)
    const sectionCopy = localize(section.copy, language)
    const sectionAction = section.action && section.href
      ? <a className="text-link" href={section.href} onClick={(event) => {
        if (section.href.startsWith('/')) {
          event.preventDefault()
          navigate(section.href)
        }
      }}>{localize(section.action, language)} <ArrowRight size={15} /></a>
      : null
    const sectionImage = section.image
    switch (section.kind) {
      case 'categories':
        return <section className="section category-section" id="shop" key={section.id}>
          <div className="section-heading"><p>{sectionEyebrow}</p><h2 className="sr-only">{sectionTitle}</h2></div>
          <nav className="category-grid" aria-label={sectionTitle}>{categories.map((category, index) => <a className="category-card" href={`/collections/${slugify(category.name)}`} key={`${category.name}-${index}`} onClick={(event) => { event.preventDefault(); navigate(`/collections/${slugify(category.name)}`) }}><div className="category-image"><img src={category.image} alt="" loading="lazy" /></div><h3>{localize(category.name, language)}</h3></a>)}</nav>
        </section>
      case 'products':
        return <section className="section loved-section" key={section.id}>
          <div className="loved-heading"><p className="eyebrow">{sectionEyebrow}</p><h2>{sectionTitle}</h2></div>
          <div className="loved-products"><div className="product-grid">
            {storeProducts.filter((product) => ['men', 'women'].includes(product.category) || product.tags.some((tag) => ['backpacks', 'handbags', 'shoulder-bags', 'sling-bags', 'tote-bags'].includes(tag))).slice(0, 4).map((product) => (
              <article className="product-card" key={product.name}>
                <div className="product-image"><button className="product-image-link" onClick={() => navigate(`/products/${product.slug}`)} aria-label={`View ${product.name}`}><img src={product.images[0]} alt={product.name} loading="lazy" /></button><button className="wishlist" aria-label={`Add ${product.name} to wishlist`} onClick={(event) => { event.stopPropagation(); setWishlist(wishlist.includes(product.id) ? wishlist.filter((id) => id !== product.id) : [...wishlist, product.id]) }}><Heart size={18} fill={wishlist.includes(product.id) ? 'currentColor' : 'none'} /></button><button className="quick-view" onClick={(event) => { event.stopPropagation(); navigate(`/products/${product.slug}`) }}>VIEW DETAILS</button></div>
                <h3>{product.name}</h3><p className="price">{product.price === null ? t('pricePending') : formatMoney(product.price / 100)}</p><div className="loved-swatches" role="group" aria-label={`Preview colours: ${product.colors.join(', ')}`}>{product.colors.map((color) => <span key={color} title={color} style={{ backgroundColor: resolveSwatchColor(color) }} />)}</div>
              </article>
            ))}
          </div><a className="loved-view-all" href={section.href || '/collections/all'} onClick={(event) => {
            if ((section.href || '/collections/all').startsWith('/')) {
              event.preventDefault()
              navigate(section.href || '/collections/all')
            }
          }}>{localize(section.action || 'SHOP ALL BAGS', language)} <ArrowRight size={15} /></a></div>
        </section>
      case 'collections':
        return <section className="section collections-section" id="collections" key={section.id}><div className="section-heading"><p>{sectionEyebrow}</p><h2>{sectionTitle}</h2></div><div className="collection-grid">{categories.map((category, index) => <a className="collection-card" href={`/collections/${slugify(category.name)}`} key={`${category.name}-${index}`} onClick={(event) => { event.preventDefault(); navigate(`/collections/${slugify(category.name)}`) }}><img src={category.image} alt={localize(category.name, language)} loading="lazy" /><div className="collection-overlay"><h3>{localize(category.name, language)}</h3></div></a>)}</div></section>
      case 'editorial':
        return <section className="gifting-section" key={section.id}><div className="gifting-copy"><p className="eyebrow">{sectionEyebrow}</p><h2>{sectionTitle}</h2><p className="gifting-intro">{sectionCopy}</p><div className="gifting-links">{section.items.map((item) => <a href={item.href} key={item.number + item.title} onClick={(event) => { if (item.href.startsWith('/')) { event.preventDefault(); navigate(item.href) } }}><span className="gift-number">{item.number}</span><span className="gift-link-copy"><strong>{localize(item.title, language)}</strong><small>{localize(item.copy, language)}</small></span><ChevronRight size={17} /></a>)}</div><a className="gifting-cta" href={section.href || '/collections/all'} onClick={(event) => { if ((section.href || '/collections/all').startsWith('/')) { event.preventDefault(); navigate(section.href || '/collections/all') } }}>{localize(section.action, language)} <ArrowRight size={15} /></a></div><div className="gifting-visual"><picture>{section.mobileImage && <source media="(max-width: 820px)" srcSet={section.mobileImage} />}<img src={sectionImage} alt={section.imageAlt} loading="lazy" /></picture><div className="gifting-image-caption"><span>{sectionEyebrow}</span><strong>{sectionTitle}</strong></div></div></section>
      case 'features':
        return <section className="section promise-section" key={section.id}><div className="section-heading"><p>{sectionEyebrow}</p><h2>{sectionTitle}</h2></div><div className="promise-grid">{section.items.map((item) => <article key={item.number + item.title}><span>{item.number}</span><h3>{localize(item.title, language)}</h3><p>{localize(item.copy, language)}</p></article>)}</div></section>
      case 'store':
        return <section className="store-section" key={section.id}><picture>{section.mobileImage && <source media="(max-width: 820px)" srcSet={section.mobileImage} />}<img src={sectionImage} alt={section.imageAlt} loading="lazy" /></picture><div className="store-card"><p className="eyebrow">{sectionEyebrow}</p><h2>{sectionTitle}</h2><p>{sectionCopy}</p>{sectionAction}</div></section>
      case 'story':
        return <section className="story-section" id="story" key={section.id}><div className="story-image"><img src={sectionImage} alt={section.imageAlt} loading="lazy" /></div><div className="story-copy"><p className="eyebrow">{sectionEyebrow}</p><h2>{sectionTitle}</h2><p>{sectionCopy}</p>{sectionAction}</div></section>
      case 'benefits': {
        const icons = { gem: Gem, ruler: Ruler, briefcase: BriefcaseBusiness, gift: Gift, heart: Heart }
        return <section className="benefits-section" aria-label={sectionEyebrow} key={section.id}>{section.items.map((item) => {
          const Icon = icons[item.number as keyof typeof icons] ?? Gem
          return <article key={item.number + item.title}><Icon size={25} strokeWidth={1.3} aria-hidden="true" /><h3>{localize(item.title, language)}</h3><p>{localize(item.copy, language)}</p></article>
        })}</section>
      }
      case 'newsletter':
        return <section className="newsletter-section" key={section.id}><p className="eyebrow">{sectionEyebrow}</p><h2>{sectionTitle}</h2>{subscribed ? <p className="success-message" role="status">{newsletterMessage}</p> : <form onSubmit={submitNewsletter} noValidate><label className="sr-only" htmlFor="newsletter-email">{t('email')}</label><input id="newsletter-email" type="email" required placeholder={t('email')} value={email} onChange={(event) => setEmail(event.target.value)} /><button type="submit">{localize(section.action || 'SUBSCRIBE', language)} <ArrowRight size={15} /></button></form>}{!subscribed && newsletterMessage && <p className="success-message" role="status">{newsletterMessage}</p>}</section>
      case 'custom':
        return <section className="website-custom-section" key={section.id}>{sectionImage && <picture>{section.mobileImage && <source media="(max-width: 820px)" srcSet={section.mobileImage} />}<img src={sectionImage} alt={section.imageAlt} loading="lazy" /></picture>}<div><p className="eyebrow">{sectionEyebrow}</p><h2>{sectionTitle}</h2><p>{sectionCopy}</p>{sectionAction}</div></section>
    }
  }

  if (currentPath === '/admin' || currentPath.startsWith('/admin/')) {
    return <AdminPage />
  }

  return (
    <>
      <div className="announcement" role="region" aria-label="Announcements">
        <p key={announcement}>{localize(siteContent.announcements[announcement % siteContent.announcements.length], language)}</p>
      </div>
      <div className="localization-strip">
        <p>{t('indicativePrices')} {rateStatus === 'loading' ? t('ratesLoading') : rateStatus === 'fallback' ? t('ratesFallback') : rateStatus === 'unavailable' ? t('ratesUnavailable') : ''}</p>
        <div className="locale-selectors">
          <label>
            <span className="country-flag" aria-hidden="true">{countryFlag(countryCode)}</span>
            <span className="sr-only">{t('country')}</span>
            <select aria-label={t('country')} value={countryCode} onChange={(event) => setCountryCode(event.target.value as typeof countryCode)}>
              {countries.map((country) => <option value={country.code} key={country.code}>{countryFlag(country.code)} {country.name} · {country.currency}</option>)}
            </select>
          </label>
          <label><span className="sr-only">{t('language')}</span>
            <select aria-label={t('language')} value={language} onChange={(event) => setLanguage(event.target.value as typeof language)}>
              {languages.map((option) => <option value={option.code} key={option.code}>{option.name}</option>)}
            </select>
          </label>
          {displayCurrency !== currency && <span className="currency-fallback" role="status">{t('ratesUnavailable')}</span>}
        </div>
      </div>
      {catalogNotice && <div className="storefront-status" role="status">{catalogNotice}</div>}
      {siteContentNotice && <div className="storefront-status" role="status">{siteContentNotice}</div>}

      <header className="header">
        <button className="icon-button mobile-only" aria-label="Open menu" onClick={() => { setMobileGroup(t('shop')); setMobileOpen(true) }}>
          <Menu size={22} strokeWidth={1.5} />
        </button>
        <a className="wordmark" href="/" aria-label={`${brand.name} home`} onClick={(event) => { event.preventDefault(); navigate('/') }}>
          <img className="brand-logo" src={brand.logo} alt="" />
        </a>
        <nav className="desktop-nav" aria-label="Primary navigation">
          {[
            { key: 'shop', path: 'all' },
            { key: 'backpacks', path: 'backpacks' },
            { key: 'slingBags', path: 'sling-bags' },
            { key: 'ladiesBags', path: 'ladies-bags' },
          ].map(({ key, path }) => (
            <button
              key={key}
              className="nav-link"
              onMouseEnter={() => setMegaOpen(key === 'shop')}
              aria-expanded={key === 'shop' ? megaOpen : undefined}
              onClick={() => key === 'shop' ? setMegaOpen(true) : navigate(`/collections/${path}`)}
            >
              {t(key)}{key === 'shop' && <ChevronDown size={12} />}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <button className="icon-button desktop-theme-toggle" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Sun size={19} strokeWidth={1.5} /> : <Moon size={19} strokeWidth={1.5} />}
          </button>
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
            <div className="mega-column">
              <h3>THE PELEINO COLLECTION</h3>
              {[['backpacks', 'backpacks'], ['slingBags', 'sling-bags'], ['ladiesBags', 'ladies-bags']].map(([key, path]) => (
                <a href={`/collections/${path}`} key={path} onClick={(event) => { event.preventDefault(); navigate(`/collections/${path}`) }}>{t(key)}</a>
              ))}
            </div>
            <a className="mega-feature" href="/collections/all" onClick={(event) => { event.preventDefault(); navigate('/collections/all') }}>
              <img src={imageUrl('photo-1590874103328-eac38a683ce7', 700)} alt="A PELEINO FIRENZE bag" />
              <span>Discover PELEINO FIRENZE <ArrowRight size={16} /></span>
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
              className={`hero-slide${index === activeHeroIndex ? ' is-active' : ''}`}
              key={`${slide.eyebrow}-${index}`}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${heroSlides.length}: ${slide.eyebrow}`}
              aria-hidden={index !== activeHeroIndex}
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
                <p className="eyebrow">{localize(slide.eyebrow, language)}</p>
                <h1>{localize(slide.title, language)}</h1>
                <p className="hero-copy">{localize(slide.copy, language)}</p>
                <div className="hero-buttons">
                  <a
                    className="button button-dark"
                    href={slide.href}
                    onClick={(event) => { event.preventDefault(); navigate(slide.href) }}
                    tabIndex={index === activeHeroIndex ? 0 : -1}
                  >
                    {localize(slide.action, language)} <ArrowRight size={15} />
                  </a>
                </div>
              </div>
            </div>
          ))}
        </section>

        <div className="homepage-sections">
          {siteContent.homeSections.filter((section) => section.enabled).map(renderHomeSection)}
        </div>
      </main> : <CommercePage path={currentPath} search={currentSearch} navigate={navigate} cart={cart} wishlist={wishlist} setCart={setCart} setWishlist={setWishlist} recentlyViewed={recentlyViewed} products={storeProducts} checkoutReady={checkoutReady} catalogNotice={catalogNotice} siteContent={siteContent} />}

      <footer className="footer" id="footer">
        <div className="footer-main">
          <div className="footer-brand">
            <a className="wordmark footer-wordmark" href="/" aria-label={`${brand.name} home`} onClick={(event) => { event.preventDefault(); navigate('/') }}><img className="brand-logo" src={brand.logo} alt="" /></a>
            <p>{localize(brand.description, language)}</p>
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
          {siteContent.footer.columns.map((column) => <div className="footer-links" key={column.heading}>
            <h3>{localize(column.heading, language)}</h3>{column.links.map(({ label, path }) => <a href={path} key={`${label}-${path}`} onClick={(event) => {
              if (path.startsWith('/')) {
                event.preventDefault()
                navigate(path)
              }
            }}>{localize(label, language)}</a>)}
          </div>)}
        </div>
        <div className="footer-bottom"><p>{localize(siteContent.footer.copyright, language)}</p><p>{localize(brand.contactAddress, language)} · {localize(brand.contactPhone, language)}</p></div>
      </footer>

      {searchOpen && (
        <div className="overlay search-overlay" role="dialog" aria-modal="true" aria-label="Search">
          <button className="overlay-close" aria-label="Close search" onClick={() => setSearchOpen(false)}><X size={24} /></button>
          <div className="search-content">
            <p className="eyebrow">SEARCH PELEINO FIRENZE</p>
            <form className="search-input-wrap" onSubmit={(event) => { event.preventDefault(); navigate(`/search?q=${encodeURIComponent(searchQuery)}`) }}><Search size={22} /><input autoFocus placeholder="What are you looking for?" aria-label="Search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} /><button type="button" onClick={() => setSearchQuery('')}>CLEAR</button><button type="submit" className="search-submit">SEARCH</button></form>
            <div className="suggested"><p>{searchQuery.trim() ? 'SUGGESTED PRODUCTS' : 'POPULAR SEARCHES'}</p>{searchQuery.trim()
              ? storeProducts.filter((product) => `${product.name} ${product.category} ${product.collections.join(' ')} ${product.tags.join(' ')}`.toLowerCase().includes(searchQuery.toLowerCase())).slice(0, 5).map((product) => <button key={product.id} onClick={() => navigate(`/products/${product.slug}`)}>{product.name}</button>)
              : ['Backpacks','Sling Bags',"Ladies' Bags"].map((item)=><button key={item} onClick={() => navigate(`/search?q=${encodeURIComponent(item)}`)}>{item}</button>)}</div>
          </div>
        </div>
      )}

      {cartOpen && (
        <>
          <button className="drawer-backdrop" aria-label="Close cart" onClick={() => setCartOpen(false)} />
          <aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Shopping bag">
            <div className="drawer-header"><h2>{t('shoppingBag')} <span>({cart.reduce((sum, item) => sum + item.quantity, 0)})</span></h2><button aria-label="Close cart" onClick={() => setCartOpen(false)}><X size={22} /></button></div>
            {cart.length ? <div className="drawer-cart-content">{cart.map((line, index) => { const product = storeProducts.find((item) => item.id === line.productId); return product ? <div className="drawer-cart-line" key={`${line.productId}-${index}`}><img src={product.images[0]} alt="" /><div><strong>{product.name}</strong><span>{line.color} · Qty {line.quantity}</span><span>{product.price === null ? t('pricePending') : formatMoney(product.price / 100)}</span></div><button aria-label={`Remove ${product.name}`} onClick={() => setCart(cart.filter((_, lineIndex) => lineIndex !== index))}><X size={16}/></button></div> : null })}<p className="drawer-note">{t('indicativePrices')}</p><button className="primary-button full-button" onClick={() => navigate('/cart')}>{t('viewBag')}</button><button className="continue-link" onClick={() => navigate('/collections/all')}>{t('continueShopping')}</button></div>
              : <div className="empty-cart"><ShoppingBag size={38} strokeWidth={1} /><h3>{t('emptyBag')}</h3><p>Discover accessories designed for every journey.</p><button onClick={() => navigate('/collections/all')}>{t('continueShopping')}</button></div>}
          </aside>
        </>
      )}

      {mobileOpen && (
        <>
          <button className="drawer-backdrop" aria-label="Close menu" onClick={() => setMobileOpen(false)} />
          <aside className="mobile-drawer" role="dialog" aria-modal="true" aria-label="Mobile navigation">
            <div className="mobile-drawer-main">
              <div className="drawer-header">
                <a className="wordmark" href="/" aria-label={`${brand.name} home`} onClick={(event) => { event.preventDefault(); navigate('/') }}><img className="brand-logo" src={brand.logo} alt="" /></a>
                <button aria-label="Close menu" onClick={() => setMobileOpen(false)}><X size={21} /></button>
              </div>
              <div className="mobile-drawer-heading">
                <p>PELEINO FIRENZE</p>
                <h2>Carry your day beautifully.</h2>
              </div>
              <button className="mobile-search" onClick={() => { setMobileOpen(false); setSearchOpen(true) }}>
                <Search size={18} /><span>Search the collection</span><ChevronRight size={16} />
              </button>
              <nav className="mobile-nav" aria-label="Mobile collections">
                <p className="mobile-nav-label">Explore</p>
              {[t('shop')].map((title) => (
                <div className="mobile-group" key={title}>
                  <button aria-expanded={mobileGroup === title} aria-controls="mobile-collection-links" onClick={() => setMobileGroup(mobileGroup === title ? null : title)}>
                    <span>{title}</span>{mobileGroup === title ? <Minus size={17} /> : <Plus size={17} />}
                  </button>
                  {mobileGroup === title && <div className="mobile-links" id="mobile-collection-links">{[['backpacks', 'backpacks'], ['slingBags', 'sling-bags'], ['ladiesBags', 'ladies-bags']].map(([key, path]) => <a href={`/collections/${path}`} key={path} onClick={(event) => { event.preventDefault(); navigate(`/collections/${path}`) }}>{t(key)}<ChevronRight size={15} /></a>)}</div>}
                </div>
              ))}
                <button className="mobile-sale-link" onClick={() => navigate('/collections/sale')}>Sale<ArrowRight size={16} /></button>
              </nav>
              <div className="mobile-account-links">
                <p className="mobile-nav-label">Your account</p>
                <button onClick={() => navigate('/account')}><UserRound size={17} /><span>My account</span><ChevronRight size={15} /></button>
                <button onClick={() => navigate('/account/orders')}><ShoppingBag size={17} /><span>Order history</span><ChevronRight size={15} /></button>
                <button onClick={() => navigate('/wishlist')}><Heart size={17} /><span>Wishlist</span><span className="mobile-wishlist-count">{wishlist.length}</span></button>
              </div>
            </div>
            <div className="mobile-drawer-footer">
              <div className="mobile-drawer-region"><span>{countryFlag(countryCode)} {countries.find((country) => country.code === countryCode)?.name ?? countryCode}</span><span>{currency}</span></div>
              <button className="mobile-theme-toggle" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                <span>{theme === 'dark' ? 'Light appearance' : 'Dark appearance'}</span>
                <span className="theme-toggle-state">{theme === 'dark' ? 'On' : 'Off'}</span>
              </button>
            </div>
          </aside>
        </>
      )}

      <div className="site-snow" aria-hidden="true">
        {Array.from({ length: 12 }, (_, flakeIndex) => (
          <span className="site-snowflake" key={flakeIndex}>❄</span>
        ))}
      </div>
      <CustomerAssistant products={storeProducts} formatMoney={formatMoney} />
    </>
  )
}

export default function App() {
  return <LocalizationProvider><Storefront /></LocalizationProvider>
}
