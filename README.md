# PELINO FIRENZA

Premium editorial storefront built with React, TypeScript, and Vite.

## Development

```sh
npm install
npm run dev
npm run lint
npm run build
```

## Storefront data and integrations

- `src/data/catalog.ts` contains preview catalogue entries. Replace names, descriptions, materials, variants, images, availability, and prices with verified brand data before accepting orders.
- `src/data/site.ts` contains brand copy, contact placeholders, image URL construction, and the optional canonical site URL.
- Homepage hero, category, and gifting imagery use Pexels stock photos as illustrative placeholders, not official PELINO FIRENZA product photography. Replace them with brand-approved images before launch.
- Cart, wishlist, and recently viewed items use browser local storage. This is browser-local convenience state, not a server-side cart or account.
- `src/services/commerce.ts` defines checkout, payment, shipping, and customer-auth provider interfaces. No provider or backend is configured.
- Checkout intentionally does not create orders or accept payment. Account forms do not send or store credentials. Connect secure server-side services before enabling these flows.
- `public/robots.txt` allows crawlers. Configure a production domain and verified catalogue before publishing canonical URLs, sitemap entries, or product structured data.
- Contact and business information must be supplied by the brand; no reference-store contact details are included.
