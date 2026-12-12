# Tenor — Cross-Border Receivables & Daily FX Cover on Stripe

> **Every risk on an unpaid invoice, priced by the day.**
> Built for **Stripe × The Product Folks ("Make it count", Usage-Based Track)**.

Tenor turns a 60-day cross-border B2B invoice into instant home-currency working capital priced on the **buyer's credit rating**, with usage-based daily metering for both financing and FX protection.

## Real vs. Simulated (Transparent POC Architecture)

- **Real Stripe Test-Mode Calls:**
  - `stripe.customers.create` (Supplier + Buyers)
  - `stripe.invoices.create` / `invoiceItems.create` / `finalizeInvoice` (`hosted_invoice_url` paid with test card `4242 4242 4242 4242`)
  - `stripe.billing.meters.create` (`financing_dollar_days`, `fx_cover_dollar_days`) + Metered Subscription + `billing.meterEvents.create`
  - `stripe.billing.creditGrants.create` ($500 launch credit burndown)
  - Webhooks (`POST /api/webhooks`) for `invoice.finalized`, `invoice.paid`, `invoice.payment_failed`
  - Optional preview/beta: `POST /v1/fx_quotes` (falls back cleanly to replayed series) & `transfers.create` (`ENABLE_STRIPE_CONNECT=true`)
- **Simulated in App:**
  - 3 competing financier bids (Harbour Credit Fund, Meridian Capital, Atlas Bank)
  - Buyer payment history & A/B/C credit scoring
  - 90-day USD/PLN FX rate path
  - Simulation clock (`+1d` / `+10d`)

## Local Quickstart

```bash
cp .env.example .env.local
# Fill in STRIPE_SECRET_KEY=sk_test_... (and STRIPE_WEBHOOK_SECRET=whsec_... from Stripe CLI)
npm install
npm run dev
```

For local Stripe webhook testing:

```bash
stripe listen --forward-to localhost:3000/api/webhooks
```

## Database & Deployment

- **Local Development:** Automatically uses Node's built-in SQLite (`.data/tenor.sqlite`) when `DATABASE_URL` is unset.
- **Production (Vercel + Postgres):** Set `DATABASE_URL` to a PostgreSQL connection string (Neon, Supabase, or Vercel Postgres). Tables auto-initialize via `src/lib/db.ts` (full DDL also in `schema.sql`).
- Set `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, and `STRIPE_WEBHOOK_SECRET` in Vercel Environment Variables, and point a Stripe Webhook Endpoint to `https://<your-app>.vercel.app/api/webhooks` listening for `invoice.finalized`, `invoice.paid`, `invoice.payment_failed`.

## Key Routes

- `/` — 3-Minute Demo Command Center & Stripe Object Inspector
- `/supplier` — Supplier Workspace (create invoices, accept bids, FX cover toggle, Recharts FX & meter charts)
- `/buyer` & `/buyer/[invoiceId]` — Buyer AP Portal (One-Click Approve + Stripe Hosted Invoice checkout)
- `/exchange` — Receivables Auction Board & Buyer Credit Profiles
- `/financier` — Financier Wallets & Self-Liquidating Portfolio
- `/ledger` — Balanced Waterfall Settlement Ledger & Stripe Meter Event Log
