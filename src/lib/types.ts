export type CompanyRole = "supplier" | "buyer" | "financier";
export type BuyerRating = "A" | "B" | "C";

export type InvoiceStatus =
  | "draft"
  | "open"
  | "approved"
  | "listed"
  | "financed"
  | "paid"
  | "failed";

export type BidStatus = "pending" | "accepted" | "rejected";
export type FinancingStatus = "active" | "settled";
export type FxCoverStatus = "active" | "settled";

export type LedgerEntryType =
  | "advance"
  | "interest"
  | "platform_fee"
  | "cover_premium"
  | "fx_result"
  | "repayment"
  | "payout"
  | "exchange_fee";

export interface Company {
  id: string;
  name: string;
  country: string;
  home_currency: string;
  role: CompanyRole;
  stripe_customer_id: string | null;
  stripe_account_id: string | null;
  wallet_balance: number;
  email: string;
}

export interface BuyerHistoryRecord {
  id: string;
  buyer_id: string;
  invoice_ref: string;
  amount: number;
  currency: string;
  days_late: number;
  paid_day: number;
}

export interface BuyerProfile {
  company: Company;
  avg_days_late: number;
  invoices_paid: number;
  on_time_pct: number;
  rating: BuyerRating;
  history: BuyerHistoryRecord[];
}

export interface Invoice {
  id: string;
  invoice_number: string;
  supplier_id: string;
  buyer_id: string;
  stripe_invoice_id: string | null;
  hosted_url: string | null;
  amount: number;
  currency: string;
  terms_days: number;
  issue_day: number;
  due_day: number;
  fixed_daily_rate: number | null;
  status: InvoiceStatus;
  approved_at: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface Bid {
  id: string;
  invoice_id: string;
  financier_id: string;
  daily_rate: number;
  advance_pct: number;
  status: BidStatus;
}

export interface Financing {
  id: string;
  invoice_id: string;
  financier_id: string;
  principal: number;
  daily_rate: number;
  platform_spread: number;
  start_day: number;
  end_day: number | null;
  last_billed_day: number;
  accrued_interest: number;
  accrued_platform_fee: number;
  overdue_rate: number | null;
  repriced_at_day: number | null;
  late_penalty_accrued: number;
  status: FinancingStatus;
}

export interface FxCover {
  id: string;
  invoice_id: string;
  notional: number;
  pair: string;
  locked_rate: number;
  daily_premium: number;
  start_day: number;
  end_day: number | null;
  last_billed_day: number;
  accrued_premium_usd: number;
  settled_rate: number | null;
  fx_result: number | null;
  rate_source: string;
  status: FxCoverStatus;
}

export interface MeterLogEntry {
  id: string;
  meter: string;
  customer_id: string;
  invoice_id: string | null;
  sim_day: number;
  value: number;
  estimated_cost_usd: number;
  stripe_event_ref: string | null;
  mode: string;
  created_at: string;
}

export interface LedgerEntry {
  id: string;
  invoice_id: string;
  sim_day: number;
  party: string;
  type: LedgerEntryType;
  amount: number;
  currency: string;
  note: string | null;
  stripe_ref: string | null;
  created_at: string;
}

export interface FxPoint {
  day: number;
  pair: string;
  rate: number;
}

export interface SimClock {
  current_day: number;
  credit_balance_usd: number;
}

export interface StripeStatus {
  configured: boolean;
  webhookSecretConfigured: boolean;
  connectEnabled: boolean;
  provisioned: boolean;
  dbBackend: "postgres" | "sqlite";
  supplierCustomerId: string | null;
  financingMeterId: string | null;
  fxMeterId: string | null;
  subscriptionId: string | null;
  creditGrantId: string | null;
  liveCreditBalanceUsd: number | null;
}

export interface AppState {
  onboarded: boolean;
  clock: SimClock;
  stripe: StripeStatus;
  supplier: Company | null;
  buyers: BuyerProfile[];
  financiers: Company[];
  invoices: Invoice[];
  bids: Bid[];
  financings: Financing[];
  fxCovers: FxCover[];
  meterLogs: MeterLogEntry[];
  ledger: LedgerEntry[];
  fxSeries: FxPoint[];
  currentSpotRate: number;
}
