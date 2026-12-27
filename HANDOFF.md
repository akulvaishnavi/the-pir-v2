# Project Handoff & Context Guide (`The Pir` / formerly `Tenor`)

> **Purpose:** Read this file at the start of any new AI session to immediately understand the codebase, database, hosting, Stripe setup, and conventions without re-discovering everything from scratch.

---

## 1. Product Overview

- **Product Name:** **The Pir** (originally built under working name **Tenor**; renamed in commit `e913db7`)
- **Concept:** Cross-border B2B receivables underwriting & daily FX protection platform built for **Stripe × The Product Folks ("Make it count", Usage-Based Track)**.
- **Core Rule:**
  1. **Supplier** onboards (`/`), vets buyer payment history (`/supplier`), and sends a USD Net-30/60/90 Stripe Invoice.
  2. **Buyer** confirms goods received (`/buyer/[invoiceId]`)—$0 fee if paid on time; `+0.05%/day` late penalty applies only after `due_day`.
  3. **Lenders** price the buyer-verified receivable from **Buyer Credit Score (`A/B/C`) + Days Outstanding + 8% USD/PLN FX Volatility** (`/exchange`), and the Supplier sells it for ~88–92% Day-1 cash + optional **FX Rate Lock**.
  4. **Daily Usage Metering:** Advancing the simulated clock (`+1d` / `+10d`) emits real `billing.meterEvents.create` calls for `financing_dollar_days` and `fx_cover_dollar_days` and burns `$500` starter credits.
  5. **Term Lock & Overdue Repricing:** Financing rates are locked until `due_day`. Repricing (`POST /api/invoices/[id]/reprice`) is blocked while `current_day <= due_day` and unlocks only if `current_day > due_day`.
  6. **Atomic Settlement:** On Stripe `invoice.paid` webhook (or Buyer-side `/sync`), `settleInvoicePaid` atomically claims the row (`UPDATE invoices SET status = 'paid' ... WHERE status <> 'paid' RETURNING id`), stops meters, repays lender principal + interest, and reconciles the supplier's remaining payout in `/ledger`.

---

## 2. Repository, Hosting & Database Info

| Resource | Details |
|---|---|
| **Local Workspace** | `c:\Users\Akul\Documents\stripe-the-pir` |
| **GitHub Repo** | `https://github.com/akulvaishnavi/the-pir-v2.git` (branch `main`, latest pulled commit `e913db7`) |
| **Vercel Project** | `the-pir-v2` (`prj_zYAN2vyusfIdzteJbA2AzPFDENTq`) |
| **Vercel Team / Account** | `akulvaishnavi` (`team_6sMEHArUwYGVlN0rufRitwqU`) |
| **Production URL** | `https://the-pir-v2.vercel.app` (`ssoProtection` set to `preview` so production & webhooks are public) |
| **Supabase Project** | `the-pir-db` (ref/ID: `syrolmojvglvpgdlloii`, region: `ap-south-1`, org: `akulvaishnavi` / `pwjcejkqlazcaazuxulr`) |
| **Postgres Host** | Direct host `db.syrolmojvglvpgdlloii.supabase.co` is IPv6-only; **Vercel MUST use Supabase IPv4 Session/Transaction Pooler URI** |
| **Local DB Fallback** | When `DATABASE_URL` / `db_test` is unset, `src/lib/db.ts` uses Node's built-in `node:sqlite` (`process.getBuiltinModule("node:sqlite")`) at `.data/tenor.sqlite` (or `/tmp/.data/tenor.sqlite` on Vercel) |

---

## 3. Environment Variables (Names & Notes — Never Commit Values)

### Local (`.env.local`, gitignored)
- `STRIPE_SECRET_KEY` (`sk_test_...`)
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (`pk_test_...`)
- `STRIPE_WEBHOOK_SECRET` (`whsec_...` from `stripe listen` locally)
- `DATABASE_URL` (optional locally; leave empty to use `.data/tenor.sqlite`)
- `STRIPE_FX_QUOTES_VERSION=2025-03-31.preview;fx_quotes_beta=v1`
- `ENABLE_STRIPE_CONNECT=false`

### Vercel Production (`the-pir-v2` → Settings → Environment Variables)
- `STRIPE_SECRET_KEY` (sensitive, all targets)
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (plain, all targets)
- `db_test` (sensitive, production — Supabase Pooler Postgres URI; `src/lib/db.ts` checks `process.env.DATABASE_URL || process.env.db_test`)
- `stripe_webhook_secret` (sensitive, production — from Stripe Dashboard webhook pointing to `https://the-pir-v2.vercel.app/api/webhooks`; `src/lib/stripe.ts` checks `process.env.STRIPE_WEBHOOK_SECRET || process.env.stripe_webhook_secret`)

---

## 4. Stripe Test-Mode Infrastructure

- **Account Note:** Stripe account is India-domiciled, so export USD invoices **require** `customer.name` and `customer.address` (handled automatically in `src/lib/stripe.ts` via `COMPANY_ADDRESSES`).
- **Provisioned Production Objects (in `the-pir-db` `stripe_state` / `companies`):**
  - Supplier Customer (`Kraków Dev Studio`): `cus_VnL5q5lC9fdlAM`
  - Financing Meter (`financing_dollar_days`): `mtr_test_61Vv7z2GWg9kfhyl141SIif0QVawEBJw`
  - FX Cover Meter (`fx_cover_dollar_days`): `mtr_test_61Vv7z2iceh9uZQze41SIif0QVawE2QC`
  - Metered Subscription: `sub_1UlkPQSIif0QVawEx3tGXPPK`
  - Credit Grant (`$500` promotional): `credgr_test_61Vv8Mn6sivjaq4Vh41SIif0QVawESjI`
- **Webhook Endpoint:** `https://the-pir-v2.vercel.app/api/webhooks` listening for `invoice.finalized`, `invoice.paid`, `invoice.payment_failed`.

---

## 5. Database Schema (`schema.sql`)

11 tables in `public` (RLS enabled in Supabase; server connects directly as Postgres user):
- `companies` (`sup_krakow`, `buy_acme`, `buy_northwind`, `buy_globex`, `fin_harbour`, `fin_meridian`, `fin_atlas`)
- `buyer_history` (10–15 seeded past invoices per buyer → Score A/B/C)
- `invoices`
- `bids`
- `financings` (includes `overdue_rate`, `repriced_at_day`, `late_penalty_accrued`)
- `fx_covers`
- `meter_log`
- `ledger`
- `sim_clock` (`current_day`, `credit_balance_usd`)
- `fx_series` (91 days `0..90` of `USD/PLN`, starting `4.0200`)
- `stripe_state` (key-value store for meter IDs, subscription ID, `supplier_onboarded`, etc.)

---

## 6. Key Codebase Files & Routes

- **Stack:** Next.js `16.5.1` (App Router, Turbopack, `cacheComponents: true`), TypeScript, Tailwind CSS v4, Recharts, `pg`, `stripe` (`v23.3.0`).
- **Windows CLI Gotcha:** PowerShell execution policy blocks `npm.ps1` / `npx.ps1`; always run **`npm.cmd`** and **`npx.cmd`**, and git at **`C:\Program Files\Git\cmd\git.exe`**.
- **Next.js 16 Gotcha:** `GET` route handlers that don't read request data must call `await connection()` from `next/server` so they aren't statically prerendered (`cacheComponents: true`). Client URL hooks (`usePathname`, `useParams`) must stay wrapped in `<Suspense>`.
- **Core Modules:**
  - `src/lib/types.ts` — Shared TypeScript interfaces
  - `src/lib/db.ts` — Dual Postgres (`pg`) / `node:sqlite` driver + auto-schema/migration
  - `src/lib/seed.ts` — Seed companies, buyer histories, 91-day FX curve
  - `src/lib/domain.ts` — Risk pricing, overdue step-up, late penalty, FX mark-to-market, balanced settlement waterfall
  - `src/lib/stripe.ts` — Stripe Customers, Billing Meters, Metered Prices, Subscription, Credit Grants, Invoicing, FX Quotes preview, Connect transfers
  - `src/lib/service.ts` — Orchestration (`getAppState`, `onboardSupplier`, `createTradeInvoice`, `approveInvoiceAndGenerateBids`, `acceptBidAndActivate`, `advanceSimulationDays`, `repriceOverdueFinancing`, `settleInvoicePaid`, `syncInvoiceFromStripe`, `resetDemoState`)
- **API Routes:**
  - `GET /api/state`
  - `POST /api/stripe/setup`
  - `POST /api/onboarding`
  - `GET|POST /api/invoices`
  - `POST /api/invoices/[id]/approve`
  - `POST /api/invoices/[id]/accept-bid`
  - `POST /api/invoices/[id]/reprice`
  - `POST /api/invoices/[id]/sync`
  - `POST /api/sim/advance`
  - `POST /api/webhooks`
  - `POST /api/reset`
- **UI Pages:**
  - `/` — Supplier Onboarding entry point
  - `/supplier` — Invoices, Buyer Track Record (`BuyerTrackRecord.tsx`), Charts (`ChartsPanel.tsx`)
  - `/buyer` & `/buyer/[invoiceId]` & `/buyer/history` — Buyer Portal
  - `/exchange` — Lender Receivable Offers
  - `/financier` — Lender Underwriting & Overdue Repricing Desk
  - `/ledger` — Balanced Waterfall & Collapsible Stripe Technical Audit

---

## 7. Quick Commands for Next Session

```powershell
# Run locally (uses .env.local + local SQLite)
npm.cmd run dev

# Or run the built production bundle locally
npm.cmd run build; npm.cmd run start

# Typecheck & lint
npx.cmd tsc --noEmit; npm.cmd run lint

# Git push (auto-deploys to Vercel production)
& "C:\Program Files\Git\cmd\git.exe" add .
& "C:\Program Files\Git\cmd\git.exe" commit -m "your message"
& "C:\Program Files\Git\cmd\git.exe" push origin main
```
