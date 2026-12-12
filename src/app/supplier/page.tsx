"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Award,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  History,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { useTenor } from "@/components/TenorContext";
import { FxPathChart, MeterBurnChart } from "@/components/ChartsPanel";
import {
  FX_COVER_DAILY_PREMIUM,
  computeFxMarkToMarket,
  computeReceivableNetSummary,
  computeReceivablePricingBreakdown,
  impliedAnnualRatePct,
  round2,
} from "@/lib/domain";

export default function SupplierInvoicesPage() {
  const { state, loading, busy, createInvoice, acceptBid } = useTenor();

  const [buyerId, setBuyerId] = useState("buy_acme");
  const [amount, setAmount] = useState("20000");
  const [termsDays, setTermsDays] = useState("60");
  const [description, setDescription] = useState(
    "Cross-border software engineering sprint (Net-60)"
  );
  const [fxToggleByInvoice, setFxToggleByInvoice] = useState<
    Record<string, boolean>
  >({});
  const [expandedBuyerId, setExpandedBuyerId] = useState<string | null>(null);

  if (loading || !state) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading your invoices...
      </div>
    );
  }

  const supplier = state.supplier;
  const selectedBuyer =
    state.buyers.find((b) => b.company.id === buyerId) ?? null;
  const activeCover =
    state.fxCovers.find((c) => c.status === "active") ??
    state.fxCovers[0] ??
    null;

  const totalCreditUsed = round2(500 - state.clock.credit_balance_usd);
  const financingDollarDays = state.meterLogs
    .filter((m) => m.meter === "financing_dollar_days")
    .reduce((sum, m) => sum + m.value, 0);
  const fxDollarDays = state.meterLogs
    .filter((m) => m.meter === "fx_cover_dollar_days")
    .reduce((sum, m) => sum + m.value, 0);
  const liveStripeCount = state.meterLogs.filter(
    (m) => m.mode === "stripe_live"
  ).length;

  const previewPricing = computeReceivablePricingBreakdown({
    rating: selectedBuyer?.rating ?? "A",
    termsDays: Number(termsDays) || 60,
    lenderIndex: 0,
  });
  const previewNet = computeReceivableNetSummary({
    invoiceAmount: Number(amount) || 20000,
    termsDays: Number(termsDays) || 60,
    dailyRate: previewPricing.totalDailyRate,
    advancePct: previewPricing.advancePct,
    includeFxCover: true,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    const numericTerms = Number(termsDays);
    if (!numericAmount || numericAmount <= 0) return;
    await createInvoice({
      buyerId,
      amount: numericAmount,
      termsDays: numericTerms || 60,
      description,
    });
  };

  return (
    <div className="space-y-6">
      {!state.onboarded && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-indigo-950">
            <strong>Tip:</strong> Confirm your business profile and payout
            currency in Step 1 before sending invoices.
          </span>
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-700"
          >
            Complete Business Setup
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Summary KPIs + Stripe Usage-Based Billing Spotlight */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Your Business</div>
          <div className="mt-1 text-base font-bold text-slate-900">
            {supplier?.name ?? "Kraków Dev Studio"}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Cash Wallet:{" "}
            <span className="font-mono font-semibold text-slate-800">
              ${(supplier?.wallet_balance ?? 0).toLocaleString()}
            </span>{" "}
            · Home: {supplier?.home_currency ?? "PLN"}
          </div>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Stripe Usage Meters
            </span>
            <Activity className="h-3.5 w-3.5 text-indigo-600" />
          </div>
          <div className="mt-1 text-sm font-bold font-mono text-indigo-700">
            ${financingDollarDays.toLocaleString()} fin · $
            {fxDollarDays.toLocaleString()} fx
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Dollar-days metered ({liveStripeCount} live Stripe events)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">
            Starter Fee Credits Left
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-indigo-700">
              ${state.clock.credit_balance_usd.toFixed(2)}
            </span>
            <span className="text-xs text-slate-400">/ $500</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all"
              style={{
                width: `${Math.max(0, Math.min(100, (state.clock.credit_balance_usd / 500) * 100))}%`,
              }}
            />
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Burned: ${totalCreditUsed.toFixed(2)} across {state.meterLogs.length}{" "}
            ticks
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">
            Rate Protection Savings
          </div>
          {activeCover ? (
            (() => {
              const mtm = computeFxMarkToMarket(
                activeCover,
                state.currentSpotRate
              );
              return (
                <>
                  <div
                    className={`mt-1 text-2xl font-bold font-mono ${
                      mtm.savedPln >= 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {mtm.savedPln >= 0 ? "+" : ""}PLN{" "}
                    {mtm.savedPln.toLocaleString()}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Locked @ {activeCover.locked_rate.toFixed(2)} vs spot{" "}
                    {state.currentSpotRate.toFixed(2)}
                  </div>
                </>
              );
            })()
          ) : (
            <>
              <div className="mt-1 text-2xl font-bold font-mono text-slate-900">
                {state.currentSpotRate.toFixed(2)} PLN
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Current rate per 1 USD (Day {state.clock.current_day})
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create Invoice + Active Receivables */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 h-fit"
        >
          <div className="flex items-center gap-2">
            <FilePlus2 className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Send a New Invoice
            </h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Bill To (Buyer)
            </label>
            <select
              value={buyerId}
              onChange={(e) => setBuyerId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {state.buyers.map((b) => (
                <option key={b.company.id} value={b.company.id}>
                  {b.company.name} ({b.company.country}) — Score {b.rating}
                </option>
              ))}
            </select>
            {selectedBuyer && (
              <div className="mt-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600 flex items-center justify-between">
                <span>
                  History: <strong>{selectedBuyer.invoices_paid} paid</strong> ·{" "}
                  {selectedBuyer.avg_days_late}d avg delay
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-bold ${
                    selectedBuyer.rating === "A"
                      ? "bg-emerald-100 text-emerald-800"
                      : selectedBuyer.rating === "B"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-rose-100 text-rose-800"
                  }`}
                >
                  Score {selectedBuyer.rating}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount (USD)
              </label>
              <input
                type="number"
                min="100"
                step="100"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Term
              </label>
              <select
                value={termsDays}
                onChange={(e) => setTermsDays(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="30">Net-30 (30 days)</option>
                <option value="60">Net-60 (60 days)</option>
                <option value="90">Net-90 (90 days)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              What is this invoice for?
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Transparent Lender Estimate Preview */}
          <div className="rounded-lg border border-indigo-100 bg-indigo-50/50 p-3 text-[11px] space-y-1">
            <div className="font-bold text-indigo-950">
              Estimated Lender Price (once buyer confirms receipt)
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Day-1 Cash ({Math.round(previewPricing.advancePct * 100)}%)</span>
              <span className="font-mono font-bold">
                ${previewNet.cashTodayUsd.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Est. Net Receivable Value ({termsDays}d)</span>
              <span className="font-mono font-bold text-indigo-700">
                ${previewNet.estNetProceedsUsd.toLocaleString()} (
                {previewNet.centsOnDollar.toFixed(1)}¢/$)
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={Boolean(busy)}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-40 transition"
          >
            Create &amp; Send Invoice
          </button>

          <p className="text-[11px] text-slate-500">
            Sends a Stripe Invoice link to your buyer. Once they confirm goods
            received, lenders price your receivable automatically.
          </p>
        </form>

        {/* Your Invoices & Receivable Offers */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              Your Invoices &amp; Receivable Offers
            </h2>
            <span className="text-xs text-slate-500">
              {state.invoices.length} invoice(s)
            </span>
          </div>

          {state.invoices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
              No invoices sent yet. Use <strong>Send a New Invoice</strong> on
              the left to bill a buyer.
            </div>
          ) : (
            state.invoices.map((inv) => {
              const buyer = state.buyers.find(
                (b) => b.company.id === inv.buyer_id
              );
              const bids = state.bids
                .filter((b) => b.invoice_id === inv.id)
                .sort((a, b) => a.daily_rate - b.daily_rate);
              const financing = state.financings.find(
                (f) => f.invoice_id === inv.id
              );
              const cover = state.fxCovers.find((c) => c.invoice_id === inv.id);
              const fxEnabled = fxToggleByInvoice[inv.id] ?? true;
              const isOverdue =
                inv.status !== "paid" && state.clock.current_day > inv.due_day;

              const statusLabel =
                inv.status === "open"
                  ? "1. Awaiting Goods-Received Confirmation"
                  : inv.status === "approved"
                    ? "2. Goods Confirmed — Lender Prices Ready"
                    : inv.status === "financed"
                      ? isOverdue
                        ? "3. Overdue — Repricing & Late Penalty Active"
                        : "3. Receivable Sold — Locked Until Due Date"
                      : inv.status === "paid"
                        ? "4. Paid & Settled Automatically"
                        : inv.status;

              return (
                <div
                  key={inv.id}
                  className={`rounded-xl border bg-white p-5 shadow-sm space-y-4 ${
                    isOverdue ? "border-rose-300" : "border-slate-200"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 font-mono">
                          {inv.invoice_number}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            inv.status === "paid"
                              ? "bg-emerald-100 text-emerald-800"
                              : isOverdue
                                ? "bg-rose-100 text-rose-800"
                                : inv.status === "financed"
                                  ? "bg-indigo-100 text-indigo-800"
                                  : inv.status === "approved"
                                    ? "bg-sky-100 text-sky-800"
                                    : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {statusLabel}
                        </span>
                        {buyer && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            {buyer.company.name} · Score {buyer.rating}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        Face Value:{" "}
                        <strong className="text-slate-900 font-mono">
                          ${inv.amount.toLocaleString()}
                        </strong>{" "}
                        · Due Day {inv.due_day} (Net-{inv.terms_days})
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/buyer/${inv.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                        Buyer View
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                      {inv.hosted_url && (
                        <a
                          href={inv.hosted_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          Stripe Invoice Link
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Step 1: Waiting for Goods Received */}
                  {inv.status === "open" && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-amber-900">
                        Waiting for <strong>{buyer?.company.name}</strong> to
                        confirm goods/services were received so lenders can
                        price this receivable.
                      </span>
                      <Link
                        href={`/buyer/${inv.id}`}
                        className="rounded-md bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
                      >
                        Confirm as Buyer →
                      </Link>
                    </div>
                  )}

                  {/* Step 2: Lender-Calculated Receivable Offers */}
                  {inv.status === "approved" && bids.length > 0 && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-indigo-950">
                            Goods Received Confirmed — {bids.length} Lender
                            Prices Ready
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Priced by lenders from{" "}
                            <strong>{buyer?.company.name}</strong> (Score{" "}
                            {buyer?.rating}) · {inv.terms_days} days to due date
                            · 8% USD/PLN volatility. Locked until Day{" "}
                            {inv.due_day}.
                          </div>
                        </div>
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={fxEnabled}
                            onChange={(e) =>
                              setFxToggleByInvoice((prev) => ({
                                ...prev,
                                [inv.id]: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                          />
                          <Lock className="h-3.5 w-3.5 text-emerald-600" />
                          Lock rate @ {state.currentSpotRate.toFixed(2)} PLN/USD (
                          {(FX_COVER_DAILY_PREMIUM * 100).toFixed(4)}%/d)
                        </label>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        {bids.map((b, idx) => {
                          const fin = state.financiers.find(
                            (f) => f.id === b.financier_id
                          );
                          const breakdown = computeReceivablePricingBreakdown({
                            rating: buyer?.rating ?? "A",
                            termsDays: inv.terms_days,
                            lenderIndex: idx,
                          });
                          const net = computeReceivableNetSummary({
                            invoiceAmount: inv.amount,
                            termsDays: inv.terms_days,
                            dailyRate: b.daily_rate,
                            advancePct: b.advance_pct,
                            includeFxCover: fxEnabled,
                          });
                          const landsPln = round2(
                            net.cashTodayUsd * state.currentSpotRate
                          );

                          return (
                            <div
                              key={b.id}
                              className={`rounded-lg border p-3.5 bg-white flex flex-col justify-between gap-2.5 ${
                                idx === 0
                                  ? "border-indigo-500 ring-1 ring-indigo-500"
                                  : "border-slate-200"
                              }`}
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-900">
                                    {fin?.name ?? b.financier_id}
                                  </span>
                                  {idx === 0 && (
                                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                                      BEST PRICE
                                    </span>
                                  )}
                                </div>

                                <div>
                                  <div className="font-mono text-sm font-bold text-indigo-700">
                                    ${net.cashTodayUsd.toLocaleString()} today (
                                    {Math.round(b.advance_pct * 100)}%)
                                  </div>
                                  <div className="text-[11px] text-slate-600">
                                    ≈ PLN {landsPln.toLocaleString()} · Net
                                    value{" "}
                                    <strong className="text-slate-900">
                                      ${net.estNetProceedsUsd.toLocaleString()} (
                                      {net.centsOnDollar.toFixed(1)}¢/$)
                                    </strong>
                                  </div>
                                </div>

                                <div className="rounded bg-slate-50 p-2 text-[10px] text-slate-600 space-y-0.5">
                                  <div className="flex justify-between">
                                    <span>Buyer risk (Score {buyer?.rating})</span>
                                    <span className="font-mono">
                                      {(breakdown.creditRate * 100).toFixed(3)}%/d
                                    </span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span>Term ({inv.terms_days}d) + FX vol</span>
                                    <span className="font-mono">
                                      {(
                                        (breakdown.durationRate +
                                          breakdown.fxVolRate +
                                          breakdown.lenderSpread) *
                                        100
                                      ).toFixed(3)}
                                      %/d
                                    </span>
                                  </div>
                                  <div className="flex justify-between font-bold text-slate-800 pt-0.5 border-t border-slate-200">
                                    <span>
                                      Total ({impliedAnnualRatePct(b.daily_rate)}%
                                      APR)
                                    </span>
                                    <span className="font-mono">
                                      ${net.dailyCostUsd.toFixed(2)}/day
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={Boolean(busy)}
                                onClick={() =>
                                  void acceptBid({
                                    invoiceId: inv.id,
                                    bidId: b.id,
                                    enableFxCover: fxEnabled,
                                  })
                                }
                                className="w-full rounded-md bg-indigo-600 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                              >
                                Sell Receivable &amp; Get Cash
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Step 3: Active Receivable / Metered Servicing */}
                  {financing && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div>
                          <div className="text-slate-500">Cash Received</div>
                          <div className="font-mono font-bold text-slate-900">
                            ${financing.principal.toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">Days Metered</div>
                          <div className="font-mono font-bold text-slate-900">
                            {Math.max(
                              0,
                              (financing.end_day ?? state.clock.current_day) -
                                financing.start_day
                            )}{" "}
                            days
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">Metered Fees</div>
                          <div className="font-mono font-bold text-indigo-700">
                            $
                            {(
                              financing.accrued_interest +
                              financing.accrued_platform_fee
                            ).toFixed(2)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">Rate Lock</div>
                          <div className="font-mono font-bold text-emerald-700">
                            {cover
                              ? `${cover.locked_rate.toFixed(2)} PLN ($${cover.accrued_premium_usd.toFixed(2)})`
                              : "Off"}
                          </div>
                        </div>
                      </div>

                      {inv.status === "financed" && (
                        <div
                          className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-xs ${
                            isOverdue
                              ? "border-rose-200 text-rose-800"
                              : "border-slate-200 text-slate-600"
                          }`}
                        >
                          {isOverdue ? (
                            <span className="inline-flex items-center gap-1.5 font-semibold">
                              <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                              Buyer missed Day {inv.due_day} ({state.clock.current_day - inv.due_day}d overdue). Lender repricing &amp; buyer late penalty ($
                              {financing.late_penalty_accrued.toFixed(2)}) active.
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5">
                              <Lock className="h-3.5 w-3.5 text-indigo-600" />
                              Rate locked at {(financing.daily_rate * 100).toFixed(3)}
                              %/day until Day {inv.due_day}. Meters stop
                              automatically when buyer pays on Stripe.
                            </span>
                          )}
                          <Link
                            href={`/buyer/${inv.id}`}
                            className="font-semibold text-indigo-700 underline"
                          >
                            Switch to Buyer Portal to Pay →
                          </Link>
                        </div>
                      )}

                      {inv.status === "paid" && (
                        <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs text-emerald-800">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            Paid on Day {financing.end_day}. Stripe meters
                            stopped &amp; holdback settled automatically.
                          </span>
                          <Link
                            href="/ledger"
                            className="font-bold underline hover:text-emerald-950"
                          >
                            View Money Breakdown →
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <FxPathChart
          fxSeries={state.fxSeries}
          currentDay={state.clock.current_day}
          activeCover={activeCover}
        />
        <MeterBurnChart meterLogs={state.meterLogs} />
      </div>

      {/* Buyer Payment Track Record (Visible to Supplier to Vet Buyers) */}
      <section id="buyer-track-record" className="space-y-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <History className="h-4 w-4 text-indigo-600" />
            Buyer Payment Track Record
          </h2>
          <p className="text-xs text-slate-500">
            Lenders use this verified payment history—alongside invoice term and
            FX volatility—to price your receivable.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {state.buyers.map((b) => {
            const isExpanded = expandedBuyerId === b.company.id;
            return (
              <div
                key={b.company.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {b.company.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {b.company.country} · {b.invoices_paid} historical
                      invoices
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      b.rating === "A"
                        ? "bg-emerald-100 text-emerald-800"
                        : b.rating === "B"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    <Award className="h-3 w-3" /> Score {b.rating}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                  <div>
                    <div className="text-slate-500">Avg Delay</div>
                    <div className="font-mono font-bold text-slate-900">
                      {b.avg_days_late} days
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">On-Time Rate</div>
                    <div className="font-mono font-bold text-slate-900">
                      {b.on_time_pct}%
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setExpandedBuyerId(isExpanded ? null : b.company.id)
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  {isExpanded
                    ? "Hide past invoices"
                    : `View ${b.history.length} past payments`}
                </button>

                {isExpanded && (
                  <div className="max-h-44 overflow-y-auto border-t border-slate-100 pt-2 space-y-1 text-[11px]">
                    {b.history.map((h) => (
                      <div
                        key={h.id}
                        className="flex justify-between font-mono text-slate-600"
                      >
                        <span>{h.invoice_ref}</span>
                        <span>${h.amount.toLocaleString()}</span>
                        <span
                          className={
                            h.days_late <= 3
                              ? "text-emerald-700 font-semibold"
                              : h.days_late <= 15
                                ? "text-amber-700 font-semibold"
                                : "text-rose-700 font-semibold"
                          }
                        >
                          {h.days_late === 0 ? "On time" : `+${h.days_late}d`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
