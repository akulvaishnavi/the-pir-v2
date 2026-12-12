import { dbAll, dbGet, dbRun, getDbBackend, getStripeStateValue, setStripeStateValue } from "./db";
import {
  BID_FEE_USD,
  EXCHANGE_FUNDING_FEE_PCT,
  FX_COVER_DAILY_PREMIUM,
  LATE_PENALTY_DAILY_RATE,
  PLATFORM_SPREAD_DAILY,
  buildSettlementPlan,
  computeBuyerMetrics,
  computeDailyFinancingCost,
  generateSimulatedBids,
  round2,
  round4,
} from "./domain";
import { ensureSeeded, seedDatabase } from "./seed";
import {
  createAndFinalizeStripeInvoice,
  emitStripeMeterEvent,
  ensureStripeInfrastructure,
  fetchStripeCreditBalanceUsd,
  fetchStripeFxQuoteUsdPln,
  getStripeClient,
  isConnectEnabled,
  isStripeConfigured,
  isWebhookSecretConfigured,
  tryCreateConnectTransfer,
} from "./stripe";
import type {
  AppState,
  Bid,
  BuyerHistoryRecord,
  BuyerProfile,
  Company,
  Financing,
  FxCover,
  FxPoint,
  Invoice,
  LedgerEntry,
  MeterLogEntry,
  SimClock,
} from "./types";

async function getCurrentSpotRate(day: number): Promise<number> {
  const clamped = Math.max(0, Math.min(90, day));
  const row = await dbGet<{ rate: number }>(
    `SELECT rate FROM fx_series WHERE day = $1 AND pair = 'USD/PLN'`,
    [clamped]
  );
  return row?.rate ?? 4.02;
}

export async function getAppState(): Promise<AppState> {
  await ensureSeeded();

  const companies = await dbAll<Company>(
    `SELECT * FROM companies ORDER BY id ASC`
  );
  const supplier = companies.find((c) => c.role === "supplier") ?? null;
  const buyerCompanies = companies.filter((c) => c.role === "buyer");
  const financiers = companies.filter((c) => c.role === "financier");

  const historyRows = await dbAll<BuyerHistoryRecord>(
    `SELECT * FROM buyer_history ORDER BY paid_day DESC`
  );

  const buyers: BuyerProfile[] = buyerCompanies.map((company) => {
    const history = historyRows.filter((h) => h.buyer_id === company.id);
    const metrics = computeBuyerMetrics(history);
    return {
      company,
      ...metrics,
      history,
    };
  });

  const invoices = await dbAll<Invoice>(
    `SELECT * FROM invoices ORDER BY created_at DESC`
  );
  const bids = await dbAll<Bid>(
    `SELECT * FROM bids ORDER BY daily_rate ASC, advance_pct DESC`
  );
  const financings = await dbAll<Financing>(
    `SELECT * FROM financings ORDER BY start_day DESC`
  );
  const fxCovers = await dbAll<FxCover>(
    `SELECT * FROM fx_covers ORDER BY start_day DESC`
  );
  const meterLogs = await dbAll<MeterLogEntry>(
    `SELECT * FROM meter_log ORDER BY sim_day DESC, created_at DESC`
  );
  const ledger = await dbAll<LedgerEntry>(
    `SELECT * FROM ledger ORDER BY sim_day DESC, created_at DESC`
  );
  const fxSeries = await dbAll<FxPoint>(
    `SELECT day, pair, rate FROM fx_series WHERE pair = 'USD/PLN' ORDER BY day ASC`
  );
  const clockRow = await dbGet<SimClock>(
    `SELECT current_day, credit_balance_usd FROM sim_clock WHERE id = 1`
  );
  const clock: SimClock = clockRow ?? { current_day: 0, credit_balance_usd: 500 };

  const financingMeterId = await getStripeStateValue("financing_meter_id");
  const fxMeterId = await getStripeStateValue("fx_meter_id");
  const subscriptionId = await getStripeStateValue("subscription_id");
  const creditGrantId = await getStripeStateValue("credit_grant_id");
  const liveCreditBalanceUsd = await fetchStripeCreditBalanceUsd(
    supplier?.stripe_customer_id ?? null
  );

  const currentSpotRate = await getCurrentSpotRate(clock.current_day);
  const onboardedVal = await getStripeStateValue("supplier_onboarded");

  return {
    onboarded: onboardedVal === "true",
    clock,
    stripe: {
      configured: isStripeConfigured(),
      webhookSecretConfigured: isWebhookSecretConfigured(),
      connectEnabled: isConnectEnabled(),
      provisioned: Boolean(
        supplier?.stripe_customer_id && financingMeterId && fxMeterId && subscriptionId
      ),
      dbBackend: getDbBackend(),
      supplierCustomerId: supplier?.stripe_customer_id ?? null,
      financingMeterId,
      fxMeterId,
      subscriptionId,
      creditGrantId,
      liveCreditBalanceUsd,
    },
    supplier,
    buyers,
    financiers,
    invoices,
    bids,
    financings,
    fxCovers,
    meterLogs,
    ledger,
    fxSeries,
    currentSpotRate,
  };
}

export async function createTradeInvoice(params: {
  buyerId: string;
  amount: number;
  termsDays?: number;
  description?: string;
}): Promise<{ invoice: Invoice; stripeCreated: boolean; warning?: string }> {
  await ensureSeeded();

  if (params.amount <= 0 || Number.isNaN(params.amount)) {
    throw new Error("Invoice amount must be greater than zero.");
  }

  const termsDays = params.termsDays ?? 60;
  const clock = (await dbGet<SimClock>(
    `SELECT current_day, credit_balance_usd FROM sim_clock WHERE id = 1`
  )) ?? { current_day: 0, credit_balance_usd: 500 };

  let buyer = await dbGet<Company>(`SELECT * FROM companies WHERE id = $1`, [
    params.buyerId,
  ]);
  const supplier = await dbGet<Company>(
    `SELECT * FROM companies WHERE role = 'supplier' LIMIT 1`
  );
  if (!buyer || !supplier) {
    throw new Error("Supplier or buyer not found.");
  }

  let warning: string | undefined;
  if (isStripeConfigured() && !buyer.stripe_customer_id) {
    const prov = await ensureStripeInfrastructure();
    warningsMerge: {
      if (prov.warnings.length > 0) warning = prov.warnings.join(" ");
      break warningsMerge;
    }
    buyer = await dbGet<Company>(`SELECT * FROM companies WHERE id = $1`, [
      params.buyerId,
    ]);
  }

  const countRow = await dbGet<{ count: number | string }>(
    `SELECT COUNT(*) AS count FROM invoices`
  );
  const seq = Number(countRow?.count ?? 0) + 1;
  const id = `inv_${Date.now()}_${seq}`;
  const invoiceNumber = `TNR-2026-${String(seq).padStart(3, "0")}`;
  const description =
    params.description?.trim() ||
    `Cross-border engineering & software services (Net-${termsDays})`;

  let stripeInvoiceId: string | null = null;
  let hostedUrl: string | null = null;
  let stripeCreated = false;

  if (isStripeConfigured() && buyer?.stripe_customer_id) {
    const res = await createAndFinalizeStripeInvoice({
      buyerCompanyId: buyer.id,
      buyerName: buyer.name,
      buyerCustomerId: buyer.stripe_customer_id,
      amountUsd: params.amount,
      description,
      daysUntilDue: termsDays,
      tenorInvoiceId: id,
      invoiceNumber,
    });
    if (res) {
      stripeInvoiceId = res.stripeInvoiceId;
      hostedUrl = res.hostedUrl;
      stripeCreated = true;
    }
  } else {
    warning =
      "Stripe secret key missing: created invoice in local DB without Stripe hosted invoice URL.";
  }

  const now = new Date().toISOString();
  await dbRun(
    `INSERT INTO invoices (id, invoice_number, supplier_id, buyer_id, stripe_invoice_id, hosted_url, amount, currency, terms_days, issue_day, due_day, fixed_daily_rate, status, approved_at, paid_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'USD', $8, $9, $10, NULL, 'open', NULL, NULL, $11)`,
    [
      id,
      invoiceNumber,
      supplier.id,
      buyer!.id,
      stripeInvoiceId,
      hostedUrl,
      round2(params.amount),
      termsDays,
      clock.current_day,
      clock.current_day + termsDays,
      now,
    ]
  );

  const created = await dbGet<Invoice>(`SELECT * FROM invoices WHERE id = $1`, [
    id,
  ]);
  return { invoice: created!, stripeCreated, warning };
}

export async function approveInvoiceAndGenerateBids(
  invoiceId: string
): Promise<{ invoice: Invoice; bids: Bid[] }> {
  await ensureSeeded();

  const invoice = await dbGet<Invoice>(
    `SELECT * FROM invoices WHERE id = $1`,
    [invoiceId]
  );
  if (!invoice) {
    throw new Error("Invoice not found.");
  }
  if (invoice.status === "paid" || invoice.status === "financed") {
    throw new Error(`Invoice is already ${invoice.status}.`);
  }

  const existingBids = await dbAll<Bid>(
    `SELECT * FROM bids WHERE invoice_id = $1`,
    [invoiceId]
  );
  if (existingBids.length > 0 && invoice.status === "approved") {
    return { invoice, bids: existingBids };
  }

  const history = await dbAll<BuyerHistoryRecord>(
    `SELECT * FROM buyer_history WHERE buyer_id = $1`,
    [invoice.buyer_id]
  );
  const metrics = computeBuyerMetrics(history);
  const financiers = await dbAll<Company>(
    `SELECT * FROM companies WHERE role = 'financier' ORDER BY id ASC`
  );

  const generated = generateSimulatedBids(
    invoiceId,
    metrics.rating,
    financiers,
    invoice.terms_days
  );

  await dbRun(`DELETE FROM bids WHERE invoice_id = $1`, [invoiceId]);
  for (const b of generated) {
    await dbRun(
      `INSERT INTO bids (id, invoice_id, financier_id, daily_rate, advance_pct, status)
       VALUES ($1, $2, $3, $4, $5, 'pending')`,
      [b.id, b.invoice_id, b.financier_id, b.daily_rate, b.advance_pct]
    );
  }

  const now = new Date().toISOString();
  await dbRun(
    `UPDATE invoices SET status = 'approved', approved_at = $1 WHERE id = $2`,
    [now, invoiceId]
  );

  const updatedInvoice = await dbGet<Invoice>(
    `SELECT * FROM invoices WHERE id = $1`,
    [invoiceId]
  );
  const bids = await dbAll<Bid>(
    `SELECT * FROM bids WHERE invoice_id = $1 ORDER BY daily_rate ASC, advance_pct DESC`,
    [invoiceId]
  );

  return { invoice: updatedInvoice!, bids };
}

export async function repriceOverdueFinancing(
  invoiceId: string,
  newDailyRate: number
): Promise<{ financing: Financing }> {
  await ensureSeeded();

  if (Number.isNaN(newDailyRate) || newDailyRate <= 0 || newDailyRate > 0.01) {
    throw new Error("Overdue rate must be between 0.001% and 1.000% per day.");
  }

  const clock = (await dbGet<SimClock>(
    `SELECT current_day, credit_balance_usd FROM sim_clock WHERE id = 1`
  )) ?? { current_day: 0, credit_balance_usd: 500 };

  const invoice = await dbGet<Invoice>(
    `SELECT * FROM invoices WHERE id = $1`,
    [invoiceId]
  );
  if (!invoice) throw new Error("Invoice not found.");

  if (clock.current_day <= invoice.due_day) {
    throw new Error(
      `Repricing is locked until after the payment due date (Day ${invoice.due_day}). Current day is Day ${clock.current_day}.`
    );
  }

  const financing = await dbGet<Financing>(
    `SELECT * FROM financings WHERE invoice_id = $1 AND status = 'active'`,
    [invoiceId]
  );
  if (!financing) {
    throw new Error("No active financing found for this overdue invoice.");
  }

  const normalized = Number(newDailyRate.toFixed(6));
  await dbRun(
    `UPDATE financings SET overdue_rate = $1, repriced_at_day = $2 WHERE id = $3`,
    [normalized, clock.current_day, financing.id]
  );

  const updated = await dbGet<Financing>(
    `SELECT * FROM financings WHERE id = $1`,
    [financing.id]
  );
  return { financing: updated! };
}

export async function acceptBidAndActivate(params: {
  invoiceId: string;
  bidId: string;
  enableFxCover: boolean;
}): Promise<{
  invoice: Invoice;
  financing: Financing;
  fxCover: FxCover | null;
}> {
  await ensureSeeded();

  const invoice = await dbGet<Invoice>(
    `SELECT * FROM invoices WHERE id = $1`,
    [params.invoiceId]
  );
  if (!invoice) throw new Error("Invoice not found.");
  if (invoice.status !== "approved" && invoice.status !== "listed") {
    throw new Error(
      `Invoice must be buyer-approved before financing (current: ${invoice.status}).`
    );
  }

  const bid = await dbGet<Bid>(
    `SELECT * FROM bids WHERE id = $1 AND invoice_id = $2`,
    [params.bidId, params.invoiceId]
  );
  if (!bid) throw new Error("Bid not found for this invoice.");

  const financier = await dbGet<Company>(
    `SELECT * FROM companies WHERE id = $1`,
    [bid.financier_id]
  );
  const supplier = await dbGet<Company>(
    `SELECT * FROM companies WHERE id = $1`,
    [invoice.supplier_id]
  );
  if (!financier || !supplier) throw new Error("Parties not found.");

  const principal = round2(invoice.amount * bid.advance_pct);
  if (financier.wallet_balance < principal) {
    throw new Error(`${financier.name} has insufficient wallet balance.`);
  }

  const clock = (await dbGet<SimClock>(
    `SELECT current_day, credit_balance_usd FROM sim_clock WHERE id = 1`
  )) ?? { current_day: 0, credit_balance_usd: 500 };

  const now = new Date().toISOString();

  // Update bids & invoice status
  await dbRun(
    `UPDATE bids SET status = CASE WHEN id = $1 THEN 'accepted' ELSE 'rejected' END WHERE invoice_id = $2`,
    [bid.id, invoice.id]
  );
  await dbRun(`UPDATE invoices SET status = 'financed' WHERE id = $1`, [
    invoice.id,
  ]);

  // Move wallet balances: financier funds principal (+ exchange fee), supplier receives advance
  const exchangeFundingFee = round2(principal * EXCHANGE_FUNDING_FEE_PCT + BID_FEE_USD);
  await dbRun(
    `UPDATE companies SET wallet_balance = wallet_balance - $1 WHERE id = $2`,
    [round2(principal + exchangeFundingFee), financier.id]
  );
  await dbRun(
    `UPDATE companies SET wallet_balance = wallet_balance + $1 WHERE id = $2`,
    [principal, supplier.id]
  );

  // Optional Connect transfer to supplier
  const connectTransferRef = await tryCreateConnectTransfer({
    destinationAccountId: supplier.stripe_account_id,
    amountUsd: principal,
    description: `The Pir day-1 advance on ${invoice.invoice_number}`,
    transferGroup: invoice.id,
  });

  // Create Financing record
  const financingId = `fin_${invoice.id}_${Date.now()}`;
  await dbRun(
    `INSERT INTO financings (id, invoice_id, financier_id, principal, daily_rate, platform_spread, start_day, end_day, last_billed_day, accrued_interest, accrued_platform_fee, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8, 0, 0, 'active')`,
    [
      financingId,
      invoice.id,
      financier.id,
      principal,
      bid.daily_rate,
      PLATFORM_SPREAD_DAILY,
      clock.current_day,
      clock.current_day,
    ]
  );

  // Ledger entries for Day-1 Advance & Financier Exchange Access Fee
  await dbRun(
    `INSERT INTO ledger (id, invoice_id, sim_day, party, type, amount, currency, note, stripe_ref, created_at)
     VALUES ($1, $2, $3, $4, 'advance', $5, 'USD', $6, $7, $8)`,
    [
      `led_${Date.now()}_adv`,
      invoice.id,
      clock.current_day,
      supplier.name,
      principal,
      `${Math.round(bid.advance_pct * 100)}% advance from ${financier.name} @ ${(bid.daily_rate * 100).toFixed(3)}%/day`,
      connectTransferRef,
      now,
    ]
  );

  await dbRun(
    `INSERT INTO ledger (id, invoice_id, sim_day, party, type, amount, currency, note, stripe_ref, created_at)
     VALUES ($1, $2, $3, $4, 'exchange_fee', $5, 'USD', $6, NULL, $7)`,
    [
      `led_${Date.now()}_exf`,
      invoice.id,
      clock.current_day,
      financier.name,
      exchangeFundingFee,
      `Exchange access fee ($1 bid + 0.1% funded principal)`,
      now,
    ]
  );

  // Optional FX Cover
  let fxCover: FxCover | null = null;
  if (params.enableFxCover) {
    // Try Stripe FX Quotes API first; fall back to current synthetic spot rate
    const liveQuote = await fetchStripeFxQuoteUsdPln();
    const spotRate = await getCurrentSpotRate(clock.current_day);
    const lockedRate = liveQuote ? round4(liveQuote.rate) : spotRate;
    const rateSource = liveQuote
      ? `stripe_fx_quotes (${liveQuote.quoteId})`
      : "simulated_series";

    const fxCoverId = `fxc_${invoice.id}_${Date.now()}`;
    await dbRun(
      `INSERT INTO fx_covers (id, invoice_id, notional, pair, locked_rate, daily_premium, start_day, end_day, last_billed_day, accrued_premium_usd, settled_rate, fx_result, rate_source, status)
       VALUES ($1, $2, $3, 'USD/PLN', $4, $5, $6, NULL, $7, 0, NULL, NULL, $8, 'active')`,
      [
        fxCoverId,
        invoice.id,
        invoice.amount,
        lockedRate,
        FX_COVER_DAILY_PREMIUM,
        clock.current_day,
        clock.current_day,
        rateSource,
      ]
    );
    fxCover = await dbGet<FxCover>(`SELECT * FROM fx_covers WHERE id = $1`, [
      fxCoverId,
    ]);
  }

  const updatedInvoice = await dbGet<Invoice>(
    `SELECT * FROM invoices WHERE id = $1`,
    [invoice.id]
  );
  const financing = await dbGet<Financing>(
    `SELECT * FROM financings WHERE id = $1`,
    [financingId]
  );

  return { invoice: updatedInvoice!, financing: financing!, fxCover };
}

export async function advanceSimulationDays(days: number): Promise<{
  previousDay: number;
  currentDay: number;
  eventsEmitted: number;
  stripeEventsSent: number;
}> {
  await ensureSeeded();

  const stepDays = Math.max(1, Math.min(30, Math.round(days)));
  const clock = (await dbGet<SimClock>(
    `SELECT current_day, credit_balance_usd FROM sim_clock WHERE id = 1`
  )) ?? { current_day: 0, credit_balance_usd: 500 };

  const previousDay = clock.current_day;
  const newDay = Math.min(90, previousDay + stepDays);
  const actualDaysAdvanced = newDay - previousDay;

  if (actualDaysAdvanced <= 0) {
    return {
      previousDay,
      currentDay: previousDay,
      eventsEmitted: 0,
      stripeEventsSent: 0,
    };
  }

  const supplier = await dbGet<Company>(
    `SELECT * FROM companies WHERE role = 'supplier' LIMIT 1`
  );
  const supplierCustomerId = supplier?.stripe_customer_id ?? "local_supplier";

  // Ensure Stripe meters exist if configured
  if (isStripeConfigured() && supplier?.stripe_customer_id) {
    const finMeter = await getStripeStateValue("financing_meter_id");
    if (!finMeter) {
      await ensureStripeInfrastructure();
    }
  }

  const activeFinancings = await dbAll<Financing>(
    `SELECT * FROM financings WHERE status = 'active'`
  );
  const activeCovers = await dbAll<FxCover>(
    `SELECT * FROM fx_covers WHERE status = 'active'`
  );
  const allInvoices = await dbAll<Invoice>(`SELECT * FROM invoices`);
  const invoiceMap = new Map(allInvoices.map((inv) => [inv.id, inv]));

  let eventsEmitted = 0;
  let stripeEventsSent = 0;
  let totalDailyCostBurn = 0;

  for (let d = previousDay + 1; d <= newDay; d++) {
    for (const fin of activeFinancings) {
      const inv = invoiceMap.get(fin.invoice_id);
      const dueDay = inv?.due_day ?? 60;
      const invAmount = inv?.amount ?? fin.principal;

      const {
        financierInterestPerDay,
        platformSpreadPerDay,
        totalPerDay,
        isOverdue,
      } = computeDailyFinancingCost(fin, d, dueDay);
      const dailyLatePenalty = isOverdue
        ? round2(invAmount * LATE_PENALTY_DAILY_RATE)
        : 0;
      const estCost = round2(totalPerDay);
      totalDailyCostBurn += totalPerDay;

      let stripeEventRef: string | null = null;
      let mode = "local_sim";

      if (isStripeConfigured() && supplier?.stripe_customer_id) {
        try {
          const ev = await emitStripeMeterEvent({
            eventName: "financing_dollar_days",
            stripeCustomerId: supplier.stripe_customer_id,
            valueDollarDays: fin.principal,
            identifier: `fin_${fin.id}_day_${d}_${Date.now()}`,
          });
          if (ev) {
            stripeEventRef = ev.id;
            mode = "stripe_live";
            stripeEventsSent++;
          }
        } catch {
          mode = "stripe_error_fallback";
        }
      }

      await dbRun(
        `INSERT INTO meter_log (id, meter, customer_id, invoice_id, sim_day, value, estimated_cost_usd, stripe_event_ref, mode, created_at)
         VALUES ($1, 'financing_dollar_days', $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          `ml_${fin.id}_d${d}_${Math.random().toString(36).slice(2, 7)}`,
          supplierCustomerId,
          fin.invoice_id,
          d,
          fin.principal,
          estCost,
          stripeEventRef,
          mode,
          new Date().toISOString(),
        ]
      );
      eventsEmitted++;

      await dbRun(
        `UPDATE financings
         SET last_billed_day = $1,
             accrued_interest = accrued_interest + $2,
             accrued_platform_fee = accrued_platform_fee + $3,
             late_penalty_accrued = late_penalty_accrued + $4
         WHERE id = $5`,
        [d, financierInterestPerDay, platformSpreadPerDay, dailyLatePenalty, fin.id]
      );
    }

    for (const cov of activeCovers) {
      const dailyPrem = cov.notional * cov.daily_premium;
      const estCost = round2(dailyPrem);
      totalDailyCostBurn += dailyPrem;

      let stripeEventRef: string | null = null;
      let mode = "local_sim";

      if (isStripeConfigured() && supplier?.stripe_customer_id) {
        try {
          const ev = await emitStripeMeterEvent({
            eventName: "fx_cover_dollar_days",
            stripeCustomerId: supplier.stripe_customer_id,
            valueDollarDays: cov.notional,
            identifier: `fxc_${cov.id}_day_${d}_${Date.now()}`,
          });
          if (ev) {
            stripeEventRef = ev.id;
            mode = "stripe_live";
            stripeEventsSent++;
          }
        } catch {
          mode = "stripe_error_fallback";
        }
      }

      await dbRun(
        `INSERT INTO meter_log (id, meter, customer_id, invoice_id, sim_day, value, estimated_cost_usd, stripe_event_ref, mode, created_at)
         VALUES ($1, 'fx_cover_dollar_days', $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          `ml_${cov.id}_d${d}_${Math.random().toString(36).slice(2, 7)}`,
          supplierCustomerId,
          cov.invoice_id,
          d,
          cov.notional,
          estCost,
          stripeEventRef,
          mode,
          new Date().toISOString(),
        ]
      );
      eventsEmitted++;

      await dbRun(
        `UPDATE fx_covers
         SET last_billed_day = $1,
             accrued_premium_usd = accrued_premium_usd + $2
         WHERE id = $3`,
        [d, dailyPrem, cov.id]
      );
    }
  }

  const nextCredit = Math.max(
    0,
    round2(clock.credit_balance_usd - totalDailyCostBurn)
  );
  await dbRun(
    `UPDATE sim_clock SET current_day = $1, credit_balance_usd = $2 WHERE id = 1`,
    [newDay, nextCredit]
  );

  return {
    previousDay,
    currentDay: newDay,
    eventsEmitted,
    stripeEventsSent,
  };
}

export async function settleInvoicePaid(params: {
  invoiceId?: string;
  stripeInvoiceId?: string;
  stripeRef?: string | null;
}): Promise<{ settled: boolean; invoice: Invoice | null }> {
  await ensureSeeded();

  let invoice: Invoice | null = null;
  if (params.invoiceId) {
    invoice = await dbGet<Invoice>(`SELECT * FROM invoices WHERE id = $1`, [
      params.invoiceId,
    ]);
  } else if (params.stripeInvoiceId) {
    invoice = await dbGet<Invoice>(
      `SELECT * FROM invoices WHERE stripe_invoice_id = $1`,
      [params.stripeInvoiceId]
    );
  }

  if (!invoice) {
    return { settled: false, invoice: null };
  }
  if (invoice.status === "paid") {
    return { settled: true, invoice };
  }

  // Atomic idempotency claim so concurrent webhook + sync cannot double-settle
  const now = new Date().toISOString();
  const claimed = await dbGet<{ id: string }>(
    `UPDATE invoices SET status = 'paid', paid_at = $1
     WHERE id = $2 AND status <> 'paid'
     RETURNING id`,
    [now, invoice.id]
  );
  if (!claimed) {
    const latest = await dbGet<Invoice>(`SELECT * FROM invoices WHERE id = $1`, [
      invoice.id,
    ]);
    return { settled: true, invoice: latest ?? invoice };
  }

  const clock = (await dbGet<SimClock>(
    `SELECT current_day, credit_balance_usd FROM sim_clock WHERE id = 1`
  )) ?? { current_day: 0, credit_balance_usd: 500 };

  const spotRate = await getCurrentSpotRate(clock.current_day);
  const supplier = await dbGet<Company>(
    `SELECT * FROM companies WHERE id = $1`,
    [invoice.supplier_id]
  );
  const buyer = await dbGet<Company>(`SELECT * FROM companies WHERE id = $1`, [
    invoice.buyer_id,
  ]);
  const financing = await dbGet<Financing>(
    `SELECT * FROM financings WHERE invoice_id = $1 AND status = 'active'`,
    [invoice.id]
  );
  const fxCover = await dbGet<FxCover>(
    `SELECT * FROM fx_covers WHERE invoice_id = $1 AND status = 'active'`,
    [invoice.id]
  );
  const financier = financing
    ? await dbGet<Company>(`SELECT * FROM companies WHERE id = $1`, [
        financing.financier_id,
      ])
    : null;

  const plan = buildSettlementPlan({
    invoiceId: invoice.id,
    invoiceAmount: invoice.amount,
    dueDay: invoice.due_day,
    supplierName: supplier?.name ?? "Supplier",
    buyerName: buyer?.name ?? "Buyer",
    financierName: financier?.name ?? null,
    financing,
    fxCover,
    currentDay: clock.current_day,
    spotRate,
    stripeRef: params.stripeRef ?? invoice.stripe_invoice_id,
  });

  // Close financing & FX cover
  if (financing) {
    await dbRun(
      `UPDATE financings
       SET status = 'settled',
           end_day = $1,
           accrued_interest = $2,
           accrued_platform_fee = $3
       WHERE id = $4`,
      [
        clock.current_day,
        plan.financierInterestUsd,
        plan.platformFeeUsd,
        financing.id,
      ]
    );

    // Repay financier wallet & optional Connect transfer
    if (financier) {
      await dbRun(
        `UPDATE companies SET wallet_balance = wallet_balance + $1 WHERE id = $2`,
        [plan.financierRepaymentUsd, financier.id]
      );
      await tryCreateConnectTransfer({
        destinationAccountId: financier.stripe_account_id,
        amountUsd: plan.financierRepaymentUsd,
        description: `Repayment + interest for ${invoice.invoice_number}`,
        transferGroup: invoice.id,
      });
    }
  }

  if (fxCover) {
    await dbRun(
      `UPDATE fx_covers
       SET status = 'settled',
           end_day = $1,
           accrued_premium_usd = $2,
           settled_rate = $3,
           fx_result = $4
       WHERE id = $5`,
      [
        clock.current_day,
        plan.coverPremiumUsd,
        plan.settledRate,
        plan.fxResultPln,
        fxCover.id,
      ]
    );
  }

  // Credit supplier remainder
  if (supplier && plan.supplierRemainderUsd > 0) {
    await dbRun(
      `UPDATE companies SET wallet_balance = wallet_balance + $1 WHERE id = $2`,
      [plan.supplierRemainderUsd, supplier.id]
    );
  }

  // Write balanced ledger rows
  for (let i = 0; i < plan.ledgerEntries.length; i++) {
    const entry = plan.ledgerEntries[i];
    await dbRun(
      `INSERT INTO ledger (id, invoice_id, sim_day, party, type, amount, currency, note, stripe_ref, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        `led_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        entry.invoice_id,
        entry.sim_day,
        entry.party,
        entry.type,
        entry.amount,
        entry.currency,
        entry.note,
        entry.stripe_ref,
        now,
      ]
    );
  }

  // Append this payment into buyer_history so data compounds (PRD 2.2!)
  const daysLate = Math.max(0, clock.current_day - invoice.due_day);
  await dbRun(
    `INSERT INTO buyer_history (id, buyer_id, invoice_ref, amount, currency, days_late, paid_day)
     VALUES ($1, $2, $3, $4, 'USD', $5, $6)
     ON CONFLICT (id) DO NOTHING`,
    [
      `hist_${invoice.id}`,
      invoice.buyer_id,
      invoice.invoice_number,
      invoice.amount,
      daysLate,
      clock.current_day,
    ]
  );

  const updated = await dbGet<Invoice>(`SELECT * FROM invoices WHERE id = $1`, [
    invoice.id,
  ]);
  return { settled: true, invoice: updated };
}

export async function syncInvoiceFromStripe(invoiceId: string): Promise<{
  status: string;
  settled: boolean;
}> {
  const invoice = await dbGet<Invoice>(
    `SELECT * FROM invoices WHERE id = $1`,
    [invoiceId]
  );
  if (!invoice) throw new Error("Invoice not found.");
  if (!invoice.stripe_invoice_id) {
    throw new Error("Invoice has no Stripe invoice ID attached.");
  }

  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error("STRIPE_SECRET_KEY is not configured.");
  }

  const stripeInv = await stripe.invoices.retrieve(invoice.stripe_invoice_id);
  if (stripeInv.status === "paid") {
    await settleInvoicePaid({
      invoiceId: invoice.id,
      stripeInvoiceId: stripeInv.id,
      stripeRef: stripeInv.id,
    });
    return { status: "paid", settled: true };
  }

  return { status: stripeInv.status ?? invoice.status, settled: false };
}

export async function onboardSupplier(params: {
  name: string;
  country: string;
  homeCurrency: string;
  email: string;
}): Promise<{ supplier: Company; provisioned: boolean }> {
  await ensureSeeded();

  const cleanName = params.name.trim();
  const cleanEmail = params.email.trim();
  if (!cleanName || !cleanEmail) {
    throw new Error("Business name and billing email are required.");
  }

  const supplier = await dbGet<Company>(
    `SELECT * FROM companies WHERE role = 'supplier' LIMIT 1`
  );
  if (!supplier) throw new Error("Supplier record not found.");

  await dbRun(
    `UPDATE companies
     SET name = $1, country = $2, home_currency = $3, email = $4
     WHERE id = $5`,
    [cleanName, params.country, params.homeCurrency, cleanEmail, supplier.id]
  );

  const stripe = getStripeClient();
  if (stripe && supplier.stripe_customer_id) {
    try {
      await stripe.customers.update(supplier.stripe_customer_id, {
        name: cleanName,
        email: cleanEmail,
      });
    } catch {
      // Non-fatal if customer needs re-provisioning
    }
  }

  const prov = await ensureStripeInfrastructure();
  await setStripeStateValue("supplier_onboarded", "true");

  const updated = await dbGet<Company>(
    `SELECT * FROM companies WHERE id = $1`,
    [supplier.id]
  );
  return { supplier: updated!, provisioned: prov.provisioned };
}

export async function resetDemoState(options?: {
  withSampleInvoice?: boolean;
}): Promise<void> {
  await seedDatabase({
    preserveStripeIds: true,
    withSampleInvoice: options?.withSampleInvoice ?? false,
  });
  await setStripeStateValue("supplier_onboarded", "false");
}
