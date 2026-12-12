import { dbGet, dbRun } from "./db";
import { INITIAL_CREDIT_GRANT_USD, round4 } from "./domain";

export const SEED_COMPANIES = [
  {
    id: "sup_krakow",
    name: "Kraków Dev Studio",
    country: "PL",
    home_currency: "PLN",
    role: "supplier",
    wallet_balance: 14500,
    email: "finance@krakowdev.pl",
  },
  {
    id: "buy_acme",
    name: "Acme Retail Inc.",
    country: "US",
    home_currency: "USD",
    role: "buyer",
    wallet_balance: 500000,
    email: "ap@acmeretail.com",
  },
  {
    id: "buy_northwind",
    name: "Northwind Wholesale",
    country: "US",
    home_currency: "USD",
    role: "buyer",
    wallet_balance: 250000,
    email: "payables@northwindwholesale.com",
  },
  {
    id: "buy_globex",
    name: "Globex GmbH",
    country: "DE",
    home_currency: "EUR",
    role: "buyer",
    wallet_balance: 180000,
    email: "ap@globex-gmbh.de",
  },
  {
    id: "fin_harbour",
    name: "Harbour Credit Fund",
    country: "SG",
    home_currency: "USD",
    role: "financier",
    wallet_balance: 250000,
    email: "desk@harbourcredit.io",
  },
  {
    id: "fin_meridian",
    name: "Meridian Capital",
    country: "UK",
    home_currency: "USD",
    role: "financier",
    wallet_balance: 250000,
    email: "trade@meridiancap.co.uk",
  },
  {
    id: "fin_atlas",
    name: "Atlas Bank",
    country: "DE",
    home_currency: "USD",
    role: "financier",
    wallet_balance: 250000,
    email: "scf@atlasbank.eu",
  },
] as const;

/**
 * Generates 91 days (day 0..90) of USD/PLN spot rates.
 * Engineered with realistic 8% annual volatility and a steady PLN strengthening
 * trend (4.0200 -> ~3.7650) so FX cover visibly saves PLN during the demo.
 */
export function buildSyntheticFxSeries(startRate = 4.02): Array<{
  day: number;
  pair: string;
  rate: number;
}> {
  const series: Array<{ day: number; pair: string; rate: number }> = [];
  let rate = startRate;
  // Deterministic wave + negative drift so every demo run is repeatable & compelling
  for (let day = 0; day <= 90; day++) {
    if (day > 0) {
      const drift = -0.0028;
      const oscillation = Math.sin(day * 0.45) * 0.0065 + Math.cos(day * 0.21) * 0.003;
      rate = Math.max(3.62, rate + drift + oscillation);
    }
    series.push({
      day,
      pair: "USD/PLN",
      rate: round4(rate),
    });
  }
  return series;
}

const BUYER_HISTORY_TEMPLATES: Record<
  string,
  { daysLate: number[]; avgAmount: number }
> = {
  // Avg ~2.5 days late -> Rating A (<= 5)
  buy_acme: {
    daysLate: [0, 1, 0, 3, 2, 4, 1, 0, 5, 2, 1, 3, 4, 2, 0],
    avgAmount: 22000,
  },
  // Avg ~10.8 days late -> Rating B (<= 15)
  buy_northwind: {
    daysLate: [8, 12, 14, 9, 11, 7, 13, 10, 15, 9, 12, 10],
    avgAmount: 16500,
  },
  // Avg ~21.4 days late -> Rating C (> 15)
  buy_globex: {
    daysLate: [18, 24, 21, 19, 27, 16, 22, 25, 20, 22],
    avgAmount: 14000,
  },
};

export async function ensureSeeded(): Promise<void> {
  const existing = await dbGet<{ count: number | string }>(
    `SELECT COUNT(*) AS count FROM companies`
  );
  if (Number(existing?.count ?? 0) > 0) {
    return;
  }
  await seedDatabase({ preserveStripeIds: true });
}

export async function seedDatabase(options?: {
  preserveStripeIds?: boolean;
  withSampleInvoice?: boolean;
}): Promise<void> {
  const preserveStripeIds = options?.preserveStripeIds ?? true;

  // Snapshot existing Stripe IDs if preserving across demo resets
  const existingStripeIds = new Map<
    string,
    { stripe_customer_id: string | null; stripe_account_id: string | null }
  >();
  if (preserveStripeIds) {
    for (const c of SEED_COMPANIES) {
      const row = await dbGet<{
        stripe_customer_id: string | null;
        stripe_account_id: string | null;
      }>(
        `SELECT stripe_customer_id, stripe_account_id FROM companies WHERE id = $1`,
        [c.id]
      );
      if (row) {
        existingStripeIds.set(c.id, row);
      }
    }
  }

  // Clear transactional tables in FK order
  await dbRun(`DELETE FROM ledger`);
  await dbRun(`DELETE FROM meter_log`);
  await dbRun(`DELETE FROM fx_covers`);
  await dbRun(`DELETE FROM financings`);
  await dbRun(`DELETE FROM bids`);
  await dbRun(`DELETE FROM invoices`);
  await dbRun(`DELETE FROM buyer_history`);
  await dbRun(`DELETE FROM fx_series`);
  await dbRun(`DELETE FROM sim_clock`);
  await dbRun(`DELETE FROM companies`);

  for (const c of SEED_COMPANIES) {
    const prev = existingStripeIds.get(c.id);
    await dbRun(
      `INSERT INTO companies (id, name, country, home_currency, role, stripe_customer_id, stripe_account_id, wallet_balance, email)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        c.id,
        c.name,
        c.country,
        c.home_currency,
        c.role,
        prev?.stripe_customer_id ?? null,
        prev?.stripe_account_id ?? null,
        c.wallet_balance,
        c.email,
      ]
    );
  }

  for (const [buyerId, tpl] of Object.entries(BUYER_HISTORY_TEMPLATES)) {
    for (let i = 0; i < tpl.daysLate.length; i++) {
      const late = tpl.daysLate[i];
      const amount = tpl.avgAmount + ((i % 4) - 1.5) * 1500;
      await dbRun(
        `INSERT INTO buyer_history (id, buyer_id, invoice_ref, amount, currency, days_late, paid_day)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          `hist_${buyerId}_${i + 1}`,
          buyerId,
          `HIST-${buyerId.slice(4, 7).toUpperCase()}-${100 + i}`,
          amount,
          "USD",
          late,
          -(tpl.daysLate.length - i) * 18,
        ]
      );
    }
  }

  const fxPoints = buildSyntheticFxSeries(4.02);
  for (const pt of fxPoints) {
    await dbRun(
      `INSERT INTO fx_series (day, pair, rate) VALUES ($1, $2, $3)`,
      [pt.day, pt.pair, pt.rate]
    );
  }

  await dbRun(
    `INSERT INTO sim_clock (id, current_day, credit_balance_usd) VALUES (1, 0, $1)`,
    [INITIAL_CREDIT_GRANT_USD]
  );

  // Optional mid-flight sample dataset for exploring UI before hitting Stripe
  if (options?.withSampleInvoice) {
    const now = new Date().toISOString();
    await dbRun(
      `INSERT INTO invoices (id, invoice_number, supplier_id, buyer_id, stripe_invoice_id, hosted_url, amount, currency, terms_days, issue_day, due_day, status, approved_at, paid_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        "inv_sample_1",
        "TNR-2026-001",
        "sup_krakow",
        "buy_acme",
        null,
        null,
        20000,
        "USD",
        60,
        0,
        60,
        "approved",
        now,
        null,
        now,
      ]
    );
    await dbRun(
      `INSERT INTO bids (id, invoice_id, financier_id, daily_rate, advance_pct, status)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      ["bid_sample_1", "inv_sample_1", "fin_harbour", 0.00028, 0.9, "pending"]
    );
    await dbRun(
      `INSERT INTO bids (id, invoice_id, financier_id, daily_rate, advance_pct, status)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      ["bid_sample_2", "inv_sample_1", "fin_meridian", 0.00031, 0.9, "pending"]
    );
    await dbRun(
      `INSERT INTO bids (id, invoice_id, financier_id, daily_rate, advance_pct, status)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      ["bid_sample_3", "inv_sample_1", "fin_atlas", 0.00035, 0.85, "pending"]
    );
  }
}
