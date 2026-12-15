import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Plus, Save, Trash2 } from 'lucide-react'
import {
  defaultSiteContent,
  loadSiteContent,
  saveSiteContent,
  type FooterColumn,
  type HomeSection,
  type InformationPage,
  type SiteContent,
} from '../services/site-content'
import { supabase } from '../services/supabase'

type Props = {
  notify: (message: string, isError?: boolean) => void
}

function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const nextIndex = index + direction
  if (nextIndex < 0 || nextIndex >= items.length) return items
  const next = [...items]
  ;[next[index], next[nextIndex]] = [next[nextIndex], next[index]]
  return next
}

function TextField({ label, value, onChange, multiline = false }: {
  label: string
  value: string
  onChange: (value: string) => void
  multiline?: boolean
}) {
  return <label className="website-field">{label}{multiline
    ? <textarea value={value} onChange={(event) => onChange(event.target.value)} rows={4} />
    : <input value={value} onChange={(event) => onChange(event.target.value)} />}</label>
}

function ImageField({ label, value, onChange, onUpload, busy, onError }: {
  label: string
  value: string
  onChange: (value: string) => void
  onUpload: (file: File) => Promise<string>
  busy: boolean
  onError: (error: unknown) => void
}) {
  return <label className="website-field">{label}
    <input value={value} onChange={(event) => onChange(event.target.value)} placeholder="Paste an image URL" />
    <span className="website-upload-control"><input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => {
      const file = event.target.files?.[0]
      if (file) void onUpload(file).then(onChange).catch(onError).finally(() => { event.target.value = '' })
    }} /><span><ImagePlus size={14} /> Upload image</span></span>
    {value && <img className="website-image-preview" src={value} alt="" />}
  </label>
}

export default function WebsiteContentEditor({ notify }: Props) {
  const [content, setContent] = useState<SiteContent>(defaultSiteContent)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [itemJson, setItemJson] = useState<Record<string, string>>({})
  const [pageSlug, setPageSlug] = useState('')
  const [sectionType, setSectionType] = useState('')

  useEffect(() => {
    let active = true
    loadSiteContent()
      .then((saved) => { if (active) setContent(saved) })
      .catch((error: unknown) => {
        console.error('Website content could not be loaded.', error)
        if (active) setLoadError(error instanceof Error ? error.message : 'Website content could not be loaded.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const updateBrand = (key: string, value: string) => setContent((current) => ({
    ...current,
    brand: { ...current.brand, [key]: value },
  }))

  const uploadImage = async (file: File): Promise<string> => {
    if (!supabase) throw new Error('Supabase is not configured.')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      throw new Error('Choose a JPG, PNG or WebP image smaller than 10 MB.')
    }
    setUploading(true)
    try {
      const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const storagePath = `website/${crypto.randomUUID()}.${extension}`
      const { error } = await supabase.storage.from('product-images').upload(storagePath, file, {
        upsert: false,
        contentType: file.type,
      })
      if (error) throw error
      return supabase.storage.from('product-images').getPublicUrl(storagePath).data.publicUrl
    } finally {
      setUploading(false)
    }
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (Object.keys(itemJson).length) {
      notify('Fix or discard invalid section items JSON before saving.', true)
      return
    }
    setSaving(true)
    notify('')
    try {
      await saveSiteContent(content)
      window.dispatchEvent(new CustomEvent('site-content-updated', { detail: content }))
      notify('Website content saved and published.')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Website content could not be saved.', true)
    } finally {
      setSaving(false)
    }
  }

  const updateHero = (index: number, key: string, value: string) => setContent((current) => ({
    ...current,
    heroSlides: current.heroSlides.map((slide, slideIndex) => slideIndex === index ? { ...slide, [key]: value } : slide),
  }))

  const updateCategory = (index: number, key: 'name' | 'image', value: string) => setContent((current) => ({
    ...current,
    categories: current.categories.map((category, categoryIndex) => categoryIndex === index ? { ...category, [key]: value } : category),
  }))

  const updateSection = (index: number, changes: Partial<HomeSection>) => setContent((current) => ({
    ...current,
    homeSections: current.homeSections.map((section, sectionIndex) => sectionIndex === index ? { ...section, ...changes } : section),
  }))

  const updatePage = (index: number, changes: Partial<InformationPage>) => setContent((current) => ({
    ...current,
    pages: current.pages.map((page, pageIndex) => pageIndex === index ? { ...page, ...changes } : page),
  }))

  const updateFooterColumn = (index: number, changes: Partial<FooterColumn>) => setContent((current) => ({
    ...current,
    footer: { ...current.footer, columns: current.footer.columns.map((column, columnIndex) => columnIndex === index ? { ...column, ...changes } : column) },
  }))

  const addPage = () => {
    const slug = pageSlug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '')
    if (!slug || content.pages.some((page) => page.slug === slug)) {
      notify('Enter a unique page slug using letters, numbers, and hyphens.', true)
      return
    }
    setContent((current) => ({ ...current, pages: [...current.pages, { slug, title: 'New page', eyebrow: current.brand.name, paragraphs: ['Add page content here.'] }] }))
    setPageSlug('')
  }

  const addSection = () => {
    if (sectionType === 'custom') {
      const id = `custom-${crypto.randomUUID()}`
      setContent((current) => ({ ...current, homeSections: [...current.homeSections, {
        id, kind: 'custom', enabled: true, eyebrow: '', title: 'New section', copy: '',
        image: '', mobileImage: '', imageAlt: '', action: '', href: '', items: [],
      }] }))
      return
    }
    const template = defaultSiteContent.homeSections.find((section) => section.id === sectionType)
    if (template && !content.homeSections.some((section) => section.id === template.id)) {
      setContent((current) => ({ ...current, homeSections: [...current.homeSections, { ...template }] }))
    }
  }

  const availableSections = defaultSiteContent.homeSections.filter((template) => !content.homeSections.some((section) => section.id === template.id))
  const updateSectionItems = (index: number, raw: string) => {
    const key = content.homeSections[index].id
    setItemJson((current) => ({ ...current, [key]: raw }))
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed) || parsed.some((item) => !item || typeof item !== 'object')) throw new Error('Items must be a JSON array of objects.')
      updateSection(index, { items: parsed as HomeSection['items'] })
      setItemJson((current) => { const next = { ...current }; delete next[key]; return next })
    } catch {
      // Keep invalid text visible and prevent publishing until it is corrected.
    }
  }

  return <form className="admin-section website-editor" onSubmit={save}>
    {loadError && <p className="admin-alert is-error" role="alert">Could not load persisted website content: {loadError}. Apply the site content migration, then reload this page.</p>}
    {loading ? <p className="admin-empty">Loading website content…</p> : <>
      <div className="admin-panel-heading">
        <div><p className="admin-eyebrow">STOREFRONT CONTENT</p><h2>Website editor</h2><p className="admin-subtitle">Changes are published to the storefront after saving. Products, stock, collections and orders remain in their existing sections.</p></div>
        <button className="admin-primary-button" type="submit" disabled={saving || uploading}><Save size={16} />{saving ? 'Publishing…' : 'Save & publish'}</button>
      </div>

      <section className="admin-panel website-panel">
        <div className="admin-panel-heading"><div><p className="admin-eyebrow">IDENTITY</p><h2>Brand and announcements</h2></div></div>
        <div className="website-grid">
          <TextField label="Brand name" value={content.brand.name} onChange={(value) => updateBrand('name', value)} />
          <ImageField label="Brand logo" value={content.brand.logo} onChange={(value) => updateBrand('logo', value)} onUpload={uploadImage} busy={uploading} onError={(error) => notify(error instanceof Error ? error.message : 'Image upload failed.', true)} />
          <TextField label="Brand description" value={content.brand.description} onChange={(value) => updateBrand('description', value)} multiline />
          <TextField label="Store website URL" value={content.brand.siteUrl} onChange={(value) => updateBrand('siteUrl', value)} />
          <TextField label="Contact address" value={content.brand.contactAddress} onChange={(value) => updateBrand('contactAddress', value)} />
          <TextField label="Contact phone" value={content.brand.contactPhone} onChange={(value) => updateBrand('contactPhone', value)} />
          <TextField label="Instagram URL" value={content.brand.socialLinks.instagram} onChange={(value) => setContent((current) => ({ ...current, brand: { ...current.brand, socialLinks: { ...current.brand.socialLinks, instagram: value } } }))} />
          <TextField label="Facebook URL" value={content.brand.socialLinks.facebook} onChange={(value) => setContent((current) => ({ ...current, brand: { ...current.brand, socialLinks: { ...current.brand.socialLinks, facebook: value } } }))} />
          <TextField label="YouTube URL" value={content.brand.socialLinks.youtube} onChange={(value) => setContent((current) => ({ ...current, brand: { ...current.brand, socialLinks: { ...current.brand.socialLinks, youtube: value } } }))} />
          <TextField label="Announcement bar (one message per line)" value={content.announcements.join('\n')} onChange={(value) => setContent((current) => ({ ...current, announcements: value.split('\n') }))} multiline />
        </div>
      </section>

      <section className="admin-panel website-panel">
        <div className="admin-panel-heading"><div><p className="admin-eyebrow">CAMPAIGNS</p><h2>Hero slides</h2><p className="admin-subtitle">Edit slide copy, calls to action and desktop/mobile artwork.</p></div><button type="button" className="admin-outline-button" onClick={() => setContent((current) => ({ ...current, heroSlides: [...current.heroSlides, { ...defaultSiteContent.heroSlides[0] }] }))}><Plus size={15} /> Add slide</button></div>
        {content.heroSlides.map((slide, index) => <article className="website-card" key={`${index}-${slide.eyebrow}`}>
          <div className="website-card-heading"><strong>Slide {index + 1}</strong><div className="website-card-actions"><button type="button" aria-label="Move slide up" disabled={index === 0} onClick={() => setContent((current) => ({ ...current, heroSlides: moveItem(current.heroSlides, index, -1) }))}><ArrowUp size={15} /></button><button type="button" aria-label="Move slide down" disabled={index === content.heroSlides.length - 1} onClick={() => setContent((current) => ({ ...current, heroSlides: moveItem(current.heroSlides, index, 1) }))}><ArrowDown size={15} /></button><button type="button" aria-label="Delete slide" disabled={content.heroSlides.length <= 1} onClick={() => setContent((current) => ({ ...current, heroSlides: current.heroSlides.filter((_, slideIndex) => slideIndex !== index) }))}><Trash2 size={15} /></button></div></div>
          <div className="website-grid">
            {(['eyebrow', 'title', 'copy', 'action', 'href', 'imageAlt', 'position'] as const).map((field) => <TextField key={field} label={field === 'href' ? 'Button link' : field === 'imageAlt' ? 'Image description' : field} value={slide[field]} onChange={(value) => updateHero(index, field, value)} multiline={field === 'copy'} />)}
            <ImageField label="Desktop image" value={slide.image} onChange={(value) => updateHero(index, 'image', value)} onUpload={uploadImage} busy={uploading} onError={(error) => notify(error instanceof Error ? error.message : 'Image upload failed.', true)} />
            <ImageField label="Mobile image" value={slide.mobileImage} onChange={(value) => updateHero(index, 'mobileImage', value)} onUpload={uploadImage} busy={uploading} onError={(error) => notify(error instanceof Error ? error.message : 'Image upload failed.', true)} />
          </div>
        </article>)}
      </section>

      <section className="admin-panel website-panel">
        <div className="admin-panel-heading"><div><p className="admin-eyebrow">SHOP BY CATEGORY</p><h2>Categories and imagery</h2></div><button type="button" className="admin-outline-button" onClick={() => setContent((current) => ({ ...current, categories: [...current.categories, { name: 'New category', image: '' }] }))}><Plus size={15} /> Add category</button></div>
        {content.categories.map((category, index) => <article className="website-card" key={`${index}-${category.name}`}><div className="website-card-heading"><strong>Category {index + 1}</strong><button type="button" aria-label={`Delete ${category.name}`} onClick={() => setContent((current) => ({ ...current, categories: current.categories.filter((_, categoryIndex) => categoryIndex !== index) }))}><Trash2 size={15} /></button></div><div className="website-grid"><TextField label="Category name" value={category.name} onChange={(value) => updateCategory(index, 'name', value)} /><ImageField label="Category image" value={category.image} onChange={(value) => updateCategory(index, 'image', value)} onUpload={uploadImage} busy={uploading} onError={(error) => notify(error instanceof Error ? error.message : 'Image upload failed.', true)} /></div></article>)}
      </section>

      <section className="admin-panel website-panel">
        <div className="admin-panel-heading"><div><p className="admin-eyebrow">HOMEPAGE BUILDER</p><h2>Sections</h2><p className="admin-subtitle">Reorder, remove, restore, or add content sections. Disabled sections are not shown on the homepage.</p></div>
          <div className="website-add-section"><select value={sectionType} onChange={(event) => setSectionType(event.target.value)} aria-label="Section to add"><option value="">Choose a section</option>{availableSections.map((template) => <option key={template.id} value={template.id}>{template.title || template.eyebrow}</option>)}<option value="custom">Custom image and text</option></select><button type="button" className="admin-outline-button" disabled={!sectionType} onClick={addSection}><Plus size={15} /> Add section</button></div>
        </div>
        {content.homeSections.map((homeSection, index) => <article className="website-card" key={homeSection.id}>
          <div className="website-card-heading"><div><strong>{homeSection.title || homeSection.eyebrow || homeSection.id}</strong><small>{homeSection.kind}</small></div><div className="website-card-actions"><label className="website-enabled"><input type="checkbox" checked={homeSection.enabled} onChange={(event) => updateSection(index, { enabled: event.target.checked })} /> Visible</label><button type="button" aria-label="Move section up" disabled={index === 0} onClick={() => setContent((current) => ({ ...current, homeSections: moveItem(current.homeSections, index, -1) }))}><ArrowUp size={15} /></button><button type="button" aria-label="Move section down" disabled={index === content.homeSections.length - 1} onClick={() => setContent((current) => ({ ...current, homeSections: moveItem(current.homeSections, index, 1) }))}><ArrowDown size={15} /></button><button type="button" aria-label="Delete section" onClick={() => setContent((current) => ({ ...current, homeSections: current.homeSections.filter((_, sectionIndex) => sectionIndex !== index) }))}><Trash2 size={15} /></button></div></div>
          <div className="website-grid">
            {(['eyebrow', 'title', 'copy', 'action', 'href', 'imageAlt'] as const).map((field) => <TextField key={field} label={field === 'href' ? 'Button link' : field === 'imageAlt' ? 'Image description' : field} value={homeSection[field]} onChange={(value) => updateSection(index, { [field]: value })} multiline={field === 'copy'} />)}
            {['editorial', 'store', 'story', 'custom'].includes(homeSection.kind) && <>
              <ImageField label="Section image" value={homeSection.image} onChange={(value) => updateSection(index, { image: value })} onUpload={uploadImage} busy={uploading} onError={(error) => notify(error instanceof Error ? error.message : 'Image upload failed.', true)} />
              <ImageField label="Mobile image" value={homeSection.mobileImage} onChange={(value) => updateSection(index, { mobileImage: value })} onUpload={uploadImage} busy={uploading} onError={(error) => notify(error instanceof Error ? error.message : 'Image upload failed.', true)} />
            </>}
            {homeSection.items.length > 0 && <TextField label="Section items (JSON array)" value={itemJson[homeSection.id] ?? JSON.stringify(homeSection.items, null, 2)} onChange={(value) => updateSectionItems(index, value)} multiline />}
          </div>
          {itemJson[homeSection.id] && <p className="admin-alert is-error">Items must be valid JSON containing an array of objects with number, title, copy and href fields.</p>}
        </article>)}
      </section>

      <section className="admin-panel website-panel">
        <div className="admin-panel-heading"><div><p className="admin-eyebrow">INFORMATION PAGES</p><h2>Page content</h2></div><div className="website-add-section"><input aria-label="New page slug" value={pageSlug} onChange={(event) => setPageSlug(event.target.value)} placeholder="new-page-slug" /><button type="button" className="admin-outline-button" onClick={addPage}><Plus size={15} /> Add page</button></div></div>
        {content.pages.map((page, index) => <article className="website-card" key={page.slug}>
          <div className="website-card-heading"><div><strong>/{page.slug}</strong></div><button type="button" aria-label={`Delete ${page.title} page`} onClick={() => setContent((current) => ({ ...current, pages: current.pages.filter((_, pageIndex) => pageIndex !== index) }))}><Trash2 size={15} /></button></div>
          <div className="website-grid"><TextField label="Page title" value={page.title} onChange={(value) => updatePage(index, { title: value })} /><TextField label="Eyebrow" value={page.eyebrow} onChange={(value) => updatePage(index, { eyebrow: value })} /><TextField label="Paragraphs (one per line)" value={page.paragraphs.join('\n')} onChange={(value) => updatePage(index, { paragraphs: value.split('\n') })} multiline /></div>
        </article>)}
      </section>

      <section className="admin-panel website-panel">
        <div className="admin-panel-heading"><div><p className="admin-eyebrow">SITE FOOTER</p><h2>Footer links</h2></div><button type="button" className="admin-outline-button" onClick={() => setContent((current) => ({ ...current, footer: { ...current.footer, columns: [...current.footer.columns, { heading: 'NEW COLUMN', links: [] }] } }))}><Plus size={15} /> Add column</button></div>
        <div className="website-grid">{content.footer.columns.map((column, columnIndex) => <article className="website-card" key={`${columnIndex}-${column.heading}`}>
          <div className="website-card-heading"><strong>Footer column {columnIndex + 1}</strong><button type="button" aria-label={`Delete ${column.heading} footer column`} onClick={() => setContent((current) => ({ ...current, footer: { ...current.footer, columns: current.footer.columns.filter((_, index) => index !== columnIndex) } }))}><Trash2 size={15} /></button></div>
          <TextField label="Heading" value={column.heading} onChange={(value) => updateFooterColumn(columnIndex, { heading: value })} />
          {column.links.map((link, linkIndex) => <div className="website-link-row" key={`${linkIndex}-${link.label}`}><TextField label="Link label" value={link.label} onChange={(value) => updateFooterColumn(columnIndex, { links: column.links.map((item, index) => index === linkIndex ? { ...item, label: value } : item) })} /><TextField label="Path" value={link.path} onChange={(value) => updateFooterColumn(columnIndex, { links: column.links.map((item, index) => index === linkIndex ? { ...item, path: value } : item) })} /><button type="button" aria-label={`Delete ${link.label} link`} onClick={() => updateFooterColumn(columnIndex, { links: column.links.filter((_, index) => index !== linkIndex) })}><Trash2 size={15} /></button></div>)}
          <button type="button" className="admin-text-button" onClick={() => updateFooterColumn(columnIndex, { links: [...column.links, { label: 'New link', path: '/' }] })}><Plus size={14} /> Add link</button>
        </article>)}</div>
        <TextField label="Copyright line" value={content.footer.copyright} onChange={(value) => setContent((current) => ({ ...current, footer: { ...current.footer, copyright: value } }))} />
      </section>

      <div className="website-save-bottom"><button className="admin-primary-button" type="submit" disabled={saving || uploading}><Save size={16} />{saving ? 'Publishing…' : 'Save & publish'}</button></div>
    </>}
  </form>
}
