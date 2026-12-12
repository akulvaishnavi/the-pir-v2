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
export const LATE_PENALTY_DAILY_RATE = 0.0005; // 0.05% / day on unpaid invoice after due_day
export const OVERDUE_LENDER_STEPUP = 0.0002; // +0.02% / day automatic overdue step-up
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

export interface ReceivablePricingBreakdown {
  creditRate: number;
  durationRate: number;
  fxVolRate: number;
  lenderSpread: number;
  totalDailyRate: number;
  advancePct: number;
}

/**
 * Lenders price the receivable transparently from underwriting risk inputs:
 * - Buyer credit history (Score A/B/C)
 * - Days outstanding / maturity term (30/60/90d)
 * - FX volatility buffer (8% USD/PLN annual vol)
 */
export function computeReceivablePricingBreakdown(params: {
  rating: BuyerRating;
  termsDays: number;
  lenderIndex: number;
}): ReceivablePricingBreakdown {
  const creditRate =
    params.rating === "A"
      ? 0.0002
      : params.rating === "B"
        ? 0.00032
        : 0.00048;

  const durationRate =
    params.termsDays <= 30
      ? 0.00002
      : params.termsDays <= 60
        ? 0.00005
        : 0.00009;

  const fxVolRate = 0.00003; // currency risk buffer for 8% annual FX vol
  const lenderSpreads = [0, 0.00003, 0.00007];
  const advancePcts = [0.92, 0.9, 0.88];

  const lenderSpread = lenderSpreads[params.lenderIndex] ?? 0.00004;
  const totalDailyRate = Number(
    (creditRate + durationRate + fxVolRate + lenderSpread).toFixed(6)
  );

  return {
    creditRate,
    durationRate,
    fxVolRate,
    lenderSpread,
    totalDailyRate,
    advancePct: advancePcts[params.lenderIndex] ?? 0.9,
  };
}

export interface GeneratedBidInput {
  id: string;
  invoice_id: string;
  financier_id: string;
  daily_rate: number;
  advance_pct: number;
}

/**
 * Generates 3 ranked lender offers priced from buyer rating, days outstanding, and FX vol.
 */
export function generateSimulatedBids(
  invoiceId: string,
  rating: BuyerRating,
  financiers: Company[],
  termsDays = 60
): GeneratedBidInput[] {
  const raw = financiers.slice(0, 3).map((financier, idx) => {
    const pricing = computeReceivablePricingBreakdown({
      rating,
      termsDays,
      lenderIndex: idx,
    });
    return {
      id: `bid_${invoiceId}_${financier.id}_${Date.now()}_${idx}`,
      invoice_id: invoiceId,
      financier_id: financier.id,
      daily_rate: pricing.totalDailyRate,
      advance_pct: pricing.advancePct,
    };
  });

  return raw.sort((a, b) => a.daily_rate - b.daily_rate);
}

export function computeReceivableNetSummary(params: {
  invoiceAmount: number;
  termsDays: number;
  dailyRate: number;
  advancePct: number;
  includeFxCover: boolean;
}): {
  cashTodayUsd: number;
  holdbackUsd: number;
  dailyCostUsd: number;
  estTermFeesUsd: number;
  estNetProceedsUsd: number;
  centsOnDollar: number;
} {
  const cashTodayUsd = round2(params.invoiceAmount * params.advancePct);
  const holdbackUsd = round2(params.invoiceAmount - cashTodayUsd);
  const financingDaily = cashTodayUsd * (params.dailyRate + PLATFORM_SPREAD_DAILY);
  const fxDaily = params.includeFxCover
    ? params.invoiceAmount * FX_COVER_DAILY_PREMIUM
    : 0;
  const dailyCostUsd = round2(financingDaily + fxDaily);
  const estTermFeesUsd = round2(dailyCostUsd * params.termsDays);
  const estNetProceedsUsd = round2(params.invoiceAmount - estTermFeesUsd);
  const centsOnDollar = round2((estNetProceedsUsd / params.invoiceAmount) * 100);
  return {
    cashTodayUsd,
    holdbackUsd,
    dailyCostUsd,
    estTermFeesUsd,
    estNetProceedsUsd,
    centsOnDollar,
  };
}

export function impliedAnnualRatePct(dailyRate: number): number {
  return round2(dailyRate * 365 * 100);
}

export function effectiveFinancingRateForDay(
  financing: Financing,
  day: number,
  dueDay: number
): number {
  if (day <= dueDay) {
    return financing.daily_rate;
  }
  return financing.overdue_rate ?? Number((financing.daily_rate + OVERDUE_LENDER_STEPUP).toFixed(6));
}

export function computeDailyFinancingCost(
  financing: Financing,
  day?: number,
  dueDay?: number
): {
  activeDailyRate: number;
  financierInterestPerDay: number;
  platformSpreadPerDay: number;
  totalPerDay: number;
  isOverdue: boolean;
} {
  const isOverdue =
    typeof day === "number" && typeof dueDay === "number" && day > dueDay;
  const activeDailyRate =
    typeof day === "number" && typeof dueDay === "number"
      ? effectiveFinancingRateForDay(financing, day, dueDay)
      : financing.daily_rate;

  const financierInterestPerDay = financing.principal * activeDailyRate;
  const platformSpreadPerDay = financing.principal * financing.platform_spread;
  return {
    activeDailyRate,
    financierInterestPerDay,
    platformSpreadPerDay,
    totalPerDay: financierInterestPerDay + platformSpreadPerDay,
    isOverdue,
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
  const savedPln = round2(cover.notional * (cover.locked_rate - spotRate));
  return { lockedPln, unhedgedPln, savedPln };
}

export interface SettlementPlan {
  daysElapsed: number;
  financierInterestUsd: number;
  platformFeeUsd: number;
  coverPremiumUsd: number;
  latePenaltyUsd: number;
  financierRepaymentUsd: number;
  supplierRemainderUsd: number;
  fxResultPln: number;
  settledRate: number;
  ledgerEntries: Omit<LedgerEntry, "id" | "created_at">[];
}

/**
 * Computes exact balanced settlement numbers when an invoice is paid.
 * Ensures: financierRepaymentUsd + platformFeeUsd + coverPremiumUsd + supplierRemainderUsd === invoiceAmount + latePenaltyUsd
 */
export function buildSettlementPlan(params: {
  invoiceId: string;
  invoiceAmount: number;
  dueDay: number;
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
    dueDay,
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
  const lateDays = Math.max(0, currentDay - dueDay);
  const latePenaltyUsd = financing
    ? round2(financing.late_penalty_accrued)
    : round2(invoiceAmount * LATE_PENALTY_DAILY_RATE * lateDays);

  const buyerGrossPaid = round2(invoiceAmount + latePenaltyUsd);

  entries.push({
    invoice_id: invoiceId,
    sim_day: currentDay,
    party: buyerName,
    type: "repayment",
    amount: buyerGrossPaid,
    currency: "USD",
    note:
      latePenaltyUsd > 0
        ? `Buyer settled invoice ($${invoiceAmount.toLocaleString()} + $${latePenaltyUsd.toFixed(2)} late penalty)`
        : "Buyer settled Stripe invoice on time",
    stripe_ref: stripeRef,
  });

  if (!financing) {
    const fxResultPln = fxCover
      ? round2(fxCover.notional * (fxCover.locked_rate - spotRate))
      : 0;
    const coverDays = fxCover ? Math.max(1, currentDay - fxCover.start_day) : 0;
    const coverPremiumUsd = fxCover
      ? round2(
          currentDay > fxCover.start_day && fxCover.accrued_premium_usd > 0
            ? fxCover.accrued_premium_usd
            : fxCover.notional * fxCover.daily_premium * coverDays
        )
      : 0;
    const supplierRemainderUsd = round2(buyerGrossPaid - coverPremiumUsd);

    if (fxCover && coverPremiumUsd > 0) {
      entries.push({
        invoice_id: invoiceId,
        sim_day: currentDay,
        party: "Tenor FX Desk",
        type: "cover_premium",
        amount: coverPremiumUsd,
        currency: "USD",
        note: `Rate lock protection fee (${coverDays}d)`,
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
        note: `Rate lock ${fxCover.locked_rate.toFixed(4)} vs spot ${spotRate.toFixed(4)}`,
        stripe_ref: null,
      });
    }

    return {
      daysElapsed: coverDays,
      financierInterestUsd: 0,
      platformFeeUsd: 0,
      coverPremiumUsd,
      latePenaltyUsd,
      financierRepaymentUsd: 0,
      supplierRemainderUsd,
      fxResultPln,
      settledRate: spotRate,
      ledgerEntries: entries,
    };
  }

  const daysElapsed = Math.max(1, currentDay - financing.start_day);
  const financierInterestUsd = round2(
    currentDay > financing.start_day && financing.accrued_interest > 0
      ? financing.accrued_interest
      : financing.principal * financing.daily_rate * daysElapsed
  );
  const platformFeeUsd = round2(
    currentDay > financing.start_day && financing.accrued_platform_fee > 0
      ? financing.accrued_platform_fee
      : financing.principal * financing.platform_spread * daysElapsed
  );

  const coverDays = fxCover ? Math.max(1, currentDay - fxCover.start_day) : 0;
  const coverPremiumUsd = fxCover
    ? round2(
        currentDay > fxCover.start_day && fxCover.accrued_premium_usd > 0
          ? fxCover.accrued_premium_usd
          : fxCover.notional * fxCover.daily_premium * coverDays
      )
    : 0;

  const financierRepaymentUsd = round2(
    financing.principal + financierInterestUsd
  );
  const supplierRemainderUsd = round2(
    buyerGrossPaid - financierRepaymentUsd - platformFeeUsd - coverPremiumUsd
  );
  const fxResultPln = fxCover
    ? round2(fxCover.notional * (fxCover.locked_rate - spotRate))
    : 0;

  entries.push({
    invoice_id: invoiceId,
    sim_day: currentDay,
    party: financierName ?? "Lender",
    type: "interest",
    amount: financierInterestUsd,
    currency: "USD",
    note:
      lateDays > 0
        ? `Financing interest (${daysElapsed}d incl. ${lateDays}d overdue repricing)`
        : `Financing interest (${daysElapsed}d @ ${(financing.daily_rate * 100).toFixed(3)}%/d)`,
    stripe_ref: null,
  });

  entries.push({
    invoice_id: invoiceId,
    sim_day: currentDay,
    party: financierName ?? "Lender",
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
    note: `Daily platform usage fee (${daysElapsed}d @ ${(financing.platform_spread * 100).toFixed(3)}%/d)`,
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
      note: `Rate lock metered fee (${coverDays}d @ ${(fxCover.daily_premium * 100).toFixed(4)}%/d)`,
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
    note:
      latePenaltyUsd > 0
        ? "Remaining holdback + late penalty pass-through minus metered fees"
        : "Remaining holdback minus daily metered fees",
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
    latePenaltyUsd,
    financierRepaymentUsd,
    supplierRemainderUsd,
    fxResultPln,
    settledRate: spotRate,
    ledgerEntries: entries,
  };
}
