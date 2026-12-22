# PELEINO FIRENZE

Premium editorial storefront built with React, TypeScript, and Vite.

## Development

```sh
npm install
npm run dev
npm run lint
npm run build
```

## Storefront data and integrations

- `src/data/catalog.ts` is the source for the initial Supabase catalogue migration. The existing entries, attributes, variants, and image URLs are preview data; replace them with verified brand information before accepting real orders.
- `src/data/site.ts` contains brand copy, contact placeholders, image URL construction, and the optional canonical site URL.
- Homepage hero, category, and gifting imagery use Pexels stock photos as illustrative placeholders, not official PELEINO FIRENZE product photography. Replace them with brand-approved images before launch.
- Cart, wishlist, and recently viewed items use browser local storage. This is browser-local convenience state, not a server-side cart or account.
- The storefront supports light and dark themes, follows the operating-system preference until changed, and saves the selected theme in browser local storage. The mobile navigation drawer includes collection, account, region, and theme controls.
- `supabase/migrations` defines the catalogue, variants, inventory, customers, addresses, checkout sessions, orders, RLS policies and product-image storage bucket. Product images currently retain their existing remote URLs; no original brand image files were present to upload.
- `src/services/catalog.ts` reads published products from Supabase. Without `VITE_SUPABASE_URL` and a public Supabase key, the storefront explicitly remains in preview mode.
- Guest Checkout creates orders without registration or OTP. Magic Checkout uses Supabase phone OTP and retrieves saved addresses after verification. Both paths create orders through Edge Functions and reserve stock transactionally; service-role credentials stay server-side.
- Prices and inventory in the migrated preview catalogue are intentionally unset/zero. Orders are rejected until each product has a verified `price_paise` and its variants have available stock. No prices or quantities have been invented.
- Razorpay checkout is integrated with server-side order creation, signature verification, signed webhooks, refunds and separate payment/shipping states. Configure test or live credentials only as Supabase Edge Function secrets.
- Supabase Auth SMS delivery must be configured with a provider before Magic Checkout can send real OTPs.
- The private admin panel is available at `/admin` and is not linked from the storefront. Admin access requires a verified Supabase Auth account for `Khanshakib0000@gmail.com`; the database enforces this allowlist through RLS. Admins can manage products, images, categories, collections, inventory and order status without exposing the service-role key.
- The Admin Studio Website section manages brand details, announcement copy, hero slides and images, categories, homepage section visibility/order/content, informational pages, and footer links. Apply `supabase/migrations/20261208000300_site_content.sql` before publishing website edits; the table is publicly readable and writable only by the verified store admin.
- The storefront assistant gives localized, intent-matched replies for products, orders, delivery, returns and payments. Submitted questions and optional contact details are stored in `customer_queries` for the Admin Studio inbox; public users can insert but cannot read or edit queries. The assistant uses configured reply rules rather than a third-party generative AI service. WhatsApp support opens a message draft for +91 79800 74936.
- Apply `supabase/migrations/20261215000100_customer_queries.sql` before enabling the assistant on a deployment; it adds the customer-query table, RLS policies and the related privacy notice.
- The admin account must be provisioned and email-verified in Supabase Auth for the allowlisted address before sign-in. The `/admin` page has no public sign-up flow; an account with another email cannot access admin data even if it can sign in.
- Supabase Auth URL Configuration must use `https://pelino-firenze-shop.vercel.app` as the Site URL and allow `https://pelino-firenze-shop.vercel.app/admin*` as a redirect URL so admin password-reset links return to this site.
- Keep `.env.local` private and set only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for the frontend. Never place the service-role key in Vite, Vercel client variables or source control.
- Configure Edge Function secrets in Supabase, never in Vite, Vercel client variables, APK assets or GitHub:

  ```powershell
  npx supabase secrets set RAZORPAY_MODE=test
  npx supabase secrets set RAZORPAY_KEY_ID=rzp_test_replace_me
  npx supabase secrets set RAZORPAY_KEY_SECRET=replace_me
  npx supabase secrets set RAZORPAY_WEBHOOK_SECRET=replace_me
  npx supabase secrets set RESEND_API_KEY=re_replace_me
  npx supabase secrets set RESEND_FROM_EMAIL="PELEINO FIRENZE <orders@your-verified-domain>"
  npx supabase secrets set NOTIFICATION_WORKER_SECRET=replace_me
  npx supabase secrets set TWILIO_ACCOUNT_SID=ACreplace_me
  npx supabase secrets set TWILIO_AUTH_TOKEN=replace_me
  npx supabase secrets set TWILIO_WHATSAPP_FROM="whatsapp:+replace_me"
  npx supabase secrets set TWILIO_WHATSAPP_TEMPLATE_SID=HXreplace_me
  ```

  Razorpay live keys must replace test keys only after test checkout and webhook verification are complete. Register the deployed `razorpay-webhook` URL in the Razorpay Dashboard and use exactly that same webhook secret in Supabase.
- Resend can deliver order emails by API once `RESEND_API_KEY` and `RESEND_FROM_EMAIL` are configured. Configure Supabase Auth SMTP with Resend using a verified sender/domain for password-reset emails. Supabase Auth password-reset links remain part of the secure server-side flow.
- Twilio WhatsApp remains approval-dependent. Obtain a WhatsApp-enabled sender and Meta-approved Content Template SIDs, opt-in consent and locale-specific template content before enabling it. The sender, account and template details stay in Supabase secrets.
- ShipGlobal and Ship Express are intentionally not simulated. Their provider adapters return a clear unavailable error until account access and official API specifications are configured.
- ShipGlobal access should provide: official developer/API documentation; sandbox and production account credentials; exact authentication scheme; base URL; account, origin and destination identifiers; rate/quote; booking; label; cancellation; tracking/webhook; customs/declaration; and webhook signature verification specifications.
- Ship Express access should provide: official developer/API documentation; sandbox and production account credentials; exact authentication scheme; base URL; account, origin and destination identifiers; rate/quote; booking; label; cancellation; tracking/webhook; customs/declaration; and webhook signature verification specifications.
- With the Supabase CLI authenticated and this project linked, apply the schema and deploy the functions:

  ```powershell
  npx supabase db push
  npx supabase functions deploy --use-api --no-verify-jwt
  ```

- Configure the same two public Vite variables in Vercel before deploying the frontend. `--no-verify-jwt` is required for guest checkout; the functions validate authenticated Magic Checkout requests themselves and keep database writes behind server-only RPC calls.
- `public/robots.txt` allows crawlers. Configure a production domain and verified catalogue before publishing canonical URLs, sitemap entries, or product structured data.
- Contact and business information must be supplied by the brand; no reference-store contact details are included.
