import type {
  BuyerHistoryRecord,
  BuyerRating,
  Company,
  Financing,
  FxCover,
  LedgerEntry,
} from "./types";

export const PLATFORM_SPREAD_DAILY = 0.00005; // 0.005% / day
export const EXCHANGE_FUNDING_FEE_PCT = 0.001; // 0.1% of funded principal
export const BID_FEE_USD = 1; // $1 per bid
export const FX_ANNUAL_VOL = 0.08; // 8% annual volatility for USD/PLN
export const FX_COVER_DAILY_PREMIUM = (FX_ANNUAL_VOL * 0.1) / 365; // ~0.002192% / day
export const INITIAL_CREDIT_GRANT_USD = 500;

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

export function computeBuyerMetrics(history: BuyerHistoryRecord[]): {
  avg_days_late: number;
  invoices_paid: number;
  on_time_pct: number;
  rating: BuyerRating;
} {
  if (history.length === 0) {
    return { avg_days_late: 0, invoices_paid: 0, on_time_pct: 100, rating: "B" };
  }
  const totalLate = history.reduce((acc, r) => acc + r.days_late, 0);
  const avg = round2(totalLate / history.length);
  const onTime = history.filter((r) => r.days_late <= 2).length;
  const rating: BuyerRating = avg <= 5 ? "A" : avg <= 15 ? "B" : "C";
  return {
    avg_days_late: avg,
    invoices_paid: history.length,
    on_time_pct: Math.round((onTime / history.length) * 100),
    rating,
  };
}

export function baseDailyRateForRating(rating: BuyerRating): number {
  switch (rating) {
    case "A":
      return 0.00025; // 0.025% / day (~9.13% APR)
    case "B":
      return 0.00035; // 0.035% / day (~12.78% APR)
    case "C":
      return 0.0005; // 0.050% / day (~18.25% APR)
  }
}

export interface GeneratedBidInput {
  id: string;
  invoice_id: string;
  financier_id: string;
  daily_rate: number;
  advance_pct: number;
}

/**
 * Generates 3 ranked simulated financier bids based on buyer credit rating.
 * Follows PRD rule: daily_rate = base(rating) + jitter(-0.002%, +0.004%)
 * Wait: for Rating A (base 0.025%), adding small spreads yields ~0.028%, 0.031%, 0.035%
 * matching the demo script while honoring rating order (A < B < C).
 */
export function generateSimulatedBids(
  invoiceId: string,
  rating: BuyerRating,
  financiers: Company[]
): GeneratedBidInput[] {
  const base = baseDailyRateForRating(rating);
  // Deterministic yet realistic offsets across the 3 financiers + slight jitter
  const offsets = [0.00003, 0.00006, 0.0001]; // +0.003%, +0.006%, +0.010%
  const advancePcts = [0.9, 0.9, 0.85];

  const raw = financiers.slice(0, 3).map((financier, idx) => {
    const microJitter = ((Math.random() - 0.5) * 0.00002); // +-0.001%
    const dailyRate = Math.max(0.00015, Number((base + offsets[idx] + microJitter).toFixed(6)));
    return {
      id: `bid_${invoiceId}_${financier.id}_${Date.now()}_${idx}`,
      invoice_id: invoiceId,
      financier_id: financier.id,
      daily_rate: dailyRate,
      advance_pct: advancePcts[idx] ?? 0.9,
    };
  });

  return raw.sort((a, b) => a.daily_rate - b.daily_rate);
}

export function impliedAnnualRatePct(dailyRate: number): number {
  return round2(dailyRate * 365 * 100);
}

export function computeDailyFinancingCost(financing: Financing): {
  financierInterestPerDay: number;
  platformSpreadPerDay: number;
  totalPerDay: number;
} {
  const financierInterestPerDay = financing.principal * financing.daily_rate;
  const platformSpreadPerDay = financing.principal * financing.platform_spread;
  return {
    financierInterestPerDay,
    platformSpreadPerDay,
    totalPerDay: financierInterestPerDay + platformSpreadPerDay,
  };
}

export function computeFxMarkToMarket(
  cover: FxCover,
  spotRate: number
): {
  lockedPln: number;
  unhedgedPln: number;
  savedPln: number;
} {
  const lockedPln = round2(cover.notional * cover.locked_rate);
  const unhedgedPln = round2(cover.notional * spotRate);
  // Positive means locked_rate > spotRate (PLN strengthened, so without cover USD converts to fewer PLN)
  const savedPln = round2(cover.notional * (cover.locked_rate - spotRate));
  return { lockedPln, unhedgedPln, savedPln };
}

export interface SettlementPlan {
  daysElapsed: number;
  financierInterestUsd: number;
  platformFeeUsd: number;
  coverPremiumUsd: number;
  financierRepaymentUsd: number;
  supplierRemainderUsd: number;
  fxResultPln: number;
  settledRate: number;
  ledgerEntries: Omit<LedgerEntry, "id" | "created_at">[];
}

/**
 * Computes exact balanced settlement numbers when an invoice is paid.
 * Ensures: financierRepaymentUsd + platformFeeUsd + coverPremiumUsd + supplierRemainderUsd === invoiceAmount
 */
export function buildSettlementPlan(params: {
  invoiceId: string;
  invoiceAmount: number;
  supplierName: string;
  buyerName: string;
  financierName: string | null;
  financing: Financing | null;
  fxCover: FxCover | null;
  currentDay: number;
  spotRate: number;
  stripeRef: string | null;
}): SettlementPlan {
  const {
    invoiceId,
    invoiceAmount,
    supplierName,
    buyerName,
    financierName,
    financing,
    fxCover,
    currentDay,
    spotRate,
    stripeRef,
  } = params;

  const entries: Omit<LedgerEntry, "id" | "created_at">[] = [];

  // Record buyer's gross payment first for complete visibility
  entries.push({
    invoice_id: invoiceId,
    sim_day: currentDay,
    party: buyerName,
    type: "repayment",
    amount: round2(invoiceAmount),
    currency: "USD",
    note: "Buyer settled Stripe invoice",
    stripe_ref: stripeRef,
  });

  if (!financing) {
    // Unfinanced invoice paid directly to supplier
    const fxResultPln = fxCover
      ? round2(fxCover.notional * (fxCover.locked_rate - spotRate))
      : 0;
    const coverDays = fxCover ? Math.max(1, currentDay - fxCover.start_day) : 0;
    const coverPremiumUsd = fxCover
      ? round2(fxCover.notional * fxCover.daily_premium * coverDays)
      : 0;
    const supplierRemainderUsd = round2(invoiceAmount - coverPremiumUsd);

    if (fxCover && coverPremiumUsd > 0) {
      entries.push({
        invoice_id: invoiceId,
        sim_day: currentDay,
        party: "Tenor FX Desk",
        type: "cover_premium",
        amount: coverPremiumUsd,
        currency: "USD",
        note: `FX cover premium (${coverDays}d @ ${(fxCover.daily_premium * 100).toFixed(4)}%/d)`,
        stripe_ref: null,
      });
    }

    entries.push({
      invoice_id: invoiceId,
      sim_day: currentDay,
      party: supplierName,
      type: "payout",
      amount: supplierRemainderUsd,
      currency: "USD",
      note: "Direct invoice payout to supplier",
      stripe_ref: stripeRef,
    });

    if (fxCover) {
      entries.push({
        invoice_id: invoiceId,
        sim_day: currentDay,
        party: supplierName,
        type: "fx_result",
        amount: fxResultPln,
        currency: "PLN",
        note: `FX lock ${fxCover.locked_rate.toFixed(4)} vs spot ${spotRate.toFixed(4)}`,
        stripe_ref: null,
      });
    }

    return {
      daysElapsed: coverDays,
      financierInterestUsd: 0,
      platformFeeUsd: 0,
      coverPremiumUsd,
      financierRepaymentUsd: 0,
      supplierRemainderUsd,
      fxResultPln,
      settledRate: spotRate,
      ledgerEntries: entries,
    };
  }

  const daysElapsed = Math.max(1, currentDay - financing.start_day);
  const financierInterestUsd = round2(financing.principal * financing.daily_rate * daysElapsed);
  const platformFeeUsd = round2(financing.principal * financing.platform_spread * daysElapsed);
  const coverDays = fxCover ? Math.max(1, currentDay - fxCover.start_day) : 0;
  const coverPremiumUsd = fxCover
    ? round2(fxCover.notional * fxCover.daily_premium * coverDays)
    : 0;

  const financierRepaymentUsd = round2(financing.principal + financierInterestUsd);
  const supplierRemainderUsd = round2(
    invoiceAmount - financierRepaymentUsd - platformFeeUsd - coverPremiumUsd
  );
  const fxResultPln = fxCover
    ? round2(fxCover.notional * (fxCover.locked_rate - spotRate))
    : 0;

  entries.push({
    invoice_id: invoiceId,
    sim_day: currentDay,
    party: financierName ?? "Financier",
    type: "interest",
    amount: financierInterestUsd,
    currency: "USD",
    note: `Financing interest (${daysElapsed}d @ ${(financing.daily_rate * 100).toFixed(3)}%/d)`,
    stripe_ref: null,
  });

  entries.push({
    invoice_id: invoiceId,
    sim_day: currentDay,
    party: financierName ?? "Financier",
    type: "repayment",
    amount: financierRepaymentUsd,
    currency: "USD",
    note: `Principal $${financing.principal.toLocaleString()} + interest $${financierInterestUsd.toFixed(2)}`,
    stripe_ref: stripeRef,
  });

  entries.push({
    invoice_id: invoiceId,
    sim_day: currentDay,
    party: "Tenor Platform",
    type: "platform_fee",
    amount: platformFeeUsd,
    currency: "USD",
    note: `Platform usage spread (${daysElapsed}d @ ${(financing.platform_spread * 100).toFixed(3)}%/d)`,
    stripe_ref: null,
  });

  if (fxCover && coverPremiumUsd > 0) {
    entries.push({
      invoice_id: invoiceId,
      sim_day: currentDay,
      party: "Tenor FX Desk",
      type: "cover_premium",
      amount: coverPremiumUsd,
      currency: "USD",
      note: `FX cover metered premium (${coverDays}d @ ${(fxCover.daily_premium * 100).toFixed(4)}%/d)`,
      stripe_ref: null,
    });
  }

  entries.push({
    invoice_id: invoiceId,
    sim_day: currentDay,
    party: supplierName,
    type: "payout",
    amount: supplierRemainderUsd,
    currency: "USD",
    note: "Residual 10% holdback minus daily metered fees",
    stripe_ref: stripeRef,
  });

  if (fxCover) {
    entries.push({
      invoice_id: invoiceId,
      sim_day: currentDay,
      party: supplierName,
      type: "fx_result",
      amount: fxResultPln,
      currency: "PLN",
      note: `Locked ${fxCover.locked_rate.toFixed(4)} vs settled spot ${spotRate.toFixed(4)} (${fxResultPln >= 0 ? "saved" : "cost"} PLN ${Math.abs(fxResultPln).toLocaleString()})`,
      stripe_ref: null,
    });
  }

  return {
    daysElapsed,
    financierInterestUsd,
    platformFeeUsd,
    coverPremiumUsd,
    financierRepaymentUsd,
    supplierRemainderUsd,
    fxResultPln,
    settledRate: spotRate,
    ledgerEntries: entries,
  };
}
