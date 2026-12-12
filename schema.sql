-- Tenor Cross-Border Receivables Platform Schema (PostgreSQL / SQLite compatible)

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  country TEXT NOT NULL,
  home_currency TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('supplier', 'buyer', 'financier')),
  stripe_customer_id TEXT,
  stripe_account_id TEXT,
  wallet_balance DOUBLE PRECISION NOT NULL DEFAULT 0,
  email TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS buyer_history (
  id TEXT PRIMARY KEY,
  buyer_id TEXT NOT NULL REFERENCES companies(id),
  invoice_ref TEXT NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  currency TEXT NOT NULL,
  days_late INTEGER NOT NULL,
  paid_day INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL,
  supplier_id TEXT NOT NULL REFERENCES companies(id),
  buyer_id TEXT NOT NULL REFERENCES companies(id),
  stripe_invoice_id TEXT,
  hosted_url TEXT,
  amount DOUBLE PRECISION NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  terms_days INTEGER NOT NULL DEFAULT 60,
  issue_day INTEGER NOT NULL,
  due_day INTEGER NOT NULL,
  fixed_daily_rate DOUBLE PRECISION,
  status TEXT NOT NULL CHECK (status IN ('draft', 'open', 'approved', 'listed', 'financed', 'paid', 'failed')),
  approved_at TEXT,
  paid_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bids (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  financier_id TEXT NOT NULL REFERENCES companies(id),
  daily_rate DOUBLE PRECISION NOT NULL,
  advance_pct DOUBLE PRECISION NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'rejected'))
);

CREATE TABLE IF NOT EXISTS financings (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  financier_id TEXT NOT NULL REFERENCES companies(id),
  principal DOUBLE PRECISION NOT NULL,
  daily_rate DOUBLE PRECISION NOT NULL,
  platform_spread DOUBLE PRECISION NOT NULL,
  start_day INTEGER NOT NULL,
  end_day INTEGER,
  last_billed_day INTEGER NOT NULL,
  accrued_interest DOUBLE PRECISION NOT NULL DEFAULT 0,
  accrued_platform_fee DOUBLE PRECISION NOT NULL DEFAULT 0,
  overdue_rate DOUBLE PRECISION,
  repriced_at_day INTEGER,
  late_penalty_accrued DOUBLE PRECISION NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('active', 'settled'))
);

CREATE TABLE IF NOT EXISTS fx_covers (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  notional DOUBLE PRECISION NOT NULL,
  pair TEXT NOT NULL DEFAULT 'USD/PLN',
  locked_rate DOUBLE PRECISION NOT NULL,
  daily_premium DOUBLE PRECISION NOT NULL,
  start_day INTEGER NOT NULL,
  end_day INTEGER,
  last_billed_day INTEGER NOT NULL,
  accrued_premium_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  settled_rate DOUBLE PRECISION,
  fx_result DOUBLE PRECISION,
  rate_source TEXT NOT NULL DEFAULT 'simulated_series',
  status TEXT NOT NULL CHECK (status IN ('active', 'settled'))
);

CREATE TABLE IF NOT EXISTS meter_log (
  id TEXT PRIMARY KEY,
  meter TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  invoice_id TEXT,
  sim_day INTEGER NOT NULL,
  value DOUBLE PRECISION NOT NULL,
  estimated_cost_usd DOUBLE PRECISION NOT NULL,
  stripe_event_ref TEXT,
  mode TEXT NOT NULL DEFAULT 'stripe_live',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ledger (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  sim_day INTEGER NOT NULL,
  party TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('advance', 'interest', 'platform_fee', 'cover_premium', 'fx_result', 'repayment', 'payout', 'exchange_fee')),
  amount DOUBLE PRECISION NOT NULL,
  currency TEXT NOT NULL,
  note TEXT,
  stripe_ref TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sim_clock (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  current_day INTEGER NOT NULL DEFAULT 0,
  credit_balance_usd DOUBLE PRECISION NOT NULL DEFAULT 500
);

CREATE TABLE IF NOT EXISTS fx_series (
  day INTEGER NOT NULL,
  pair TEXT NOT NULL,
  rate DOUBLE PRECISION NOT NULL,
  PRIMARY KEY (day, pair)
);

CREATE TABLE IF NOT EXISTS stripe_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE buyer_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE bids ENABLE ROW LEVEL SECURITY;
ALTER TABLE financings ENABLE ROW LEVEL SECURITY;
ALTER TABLE fx_covers ENABLE ROW LEVEL SECURITY;
ALTER TABLE meter_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE sim_clock ENABLE ROW LEVEL SECURITY;
ALTER TABLE fx_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE stripe_state ENABLE ROW LEVEL SECURITY;
