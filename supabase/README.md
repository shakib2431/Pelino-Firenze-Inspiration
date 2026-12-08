# Supabase

This directory contains the project configuration, SQL migrations, and Edge Functions for the PELEINO FIRENZE storefront.

Apply migrations and deploy functions with the Supabase CLI after linking this workspace to the intended project:

```powershell
npx supabase db push
npx supabase functions deploy
```

Frontend configuration belongs in an ignored local `.env.local` file. Only the Supabase project URL and public anon/publishable key belong in the browser; never expose the service-role key.
