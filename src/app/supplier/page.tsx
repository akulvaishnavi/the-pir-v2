"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  Coins,
  ExternalLink,
  FilePlus2,
  Lock,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { useTenor } from "@/components/TenorContext";
import { FxPathChart, MeterBurnChart } from "@/components/ChartsPanel";
import {
  FX_COVER_DAILY_PREMIUM,
  PLATFORM_SPREAD_DAILY,
  computeFxMarkToMarket,
  impliedAnnualRatePct,
  round2,
} from "@/lib/domain";

export default function SupplierPage() {
  const {
    state,
    loading,
    busy,
    createInvoice,
    acceptBid,
    syncInvoice,
  } = useTenor();

  const [buyerId, setBuyerId] = useState("buy_acme");
  const [amount, setAmount] = useState("20000");
  const [termsDays, setTermsDays] = useState("60");
  const [description, setDescription] = useState(
    "Cross-border software engineering sprint (Net-60)"
  );
  const [fxToggleByInvoice, setFxToggleByInvoice] = useState<
    Record<string, boolean>
  >({});

  if (loading || !state) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading supplier workspace...
      </div>
    );
  }

  const supplier = state.supplier;
  const activeCover =
    state.fxCovers.find((c) => c.status === "active") ??
    state.fxCovers[0] ??
    null;

  const totalCreditUsed = round2(500 - state.clock.credit_balance_usd);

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
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">
            Supplier Account
          </div>
          <div className="mt-1 text-base font-bold text-slate-900">
            {supplier?.name ?? "Kraków Dev Studio"}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Poland (PLN home) · Cash Wallet:{" "}
            <span className="font-mono font-semibold text-slate-800">
              ${(supplier?.wallet_balance ?? 0).toLocaleString()}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">
            Stripe Plan Credit Balance
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-indigo-700">
              ${state.clock.credit_balance_usd.toFixed(2)}
            </span>
            <span className="text-xs text-slate-400">/ $500.00</span>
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
            meter ticks
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">
            Spot USD/PLN Rate (Day {state.clock.current_day})
          </div>
          <div className="mt-1 text-2xl font-bold font-mono text-slate-900">
            {state.currentSpotRate.toFixed(4)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {activeCover ? (
              <span className="text-emerald-700 font-medium">
                Locked @ {activeCover.locked_rate.toFixed(4)}
              </span>
            ) : (
              "Unhedged spot market"
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">
            FX Cover Protection Impact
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
                    Locked PLN {mtm.lockedPln.toLocaleString()} vs spot PLN{" "}
                    {mtm.unhedgedPln.toLocaleString()}
                  </div>
                </>
              );
            })()
          ) : (
            <>
              <div className="mt-1 text-2xl font-bold font-mono text-slate-400">
                —
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Toggle FX cover when accepting a bid
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create Invoice + Active Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Create Invoice Form */}
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 h-fit"
        >
          <div className="flex items-center gap-2">
            <FilePlus2 className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">
              1. Send Cross-Border Invoice
            </h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Buyer
            </label>
            <select
              value={buyerId}
              onChange={(e) => setBuyerId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {state.buyers.map((b) => (
                <option key={b.company.id} value={b.company.id}>
                  {b.company.name} ({b.company.country}) — Rating {b.rating} (
                  {b.avg_days_late}d avg late)
                </option>
              ))}
            </select>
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
                Payment Terms
              </label>
              <select
                value={termsDays}
                onChange={(e) => setTermsDays(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="30">Net-30</option>
                <option value="60">Net-60</option>
                <option value="90">Net-90</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Line Item Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={Boolean(busy)}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-40 transition"
          >
            Create &amp; Finalize Stripe Invoice
          </button>

          <p className="text-[11px] text-slate-500">
            Creates a real Stripe Invoice (<code className="font-mono">send_invoice</code>)
            with a Hosted Payment Link for the buyer.
          </p>
        </form>

        {/* Invoices & Financing Actions */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              Invoices &amp; Daily Financing
            </h2>
            <span className="text-xs text-slate-500">
              {state.invoices.length} invoice(s)
            </span>
          </div>

          {state.invoices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
              No invoices yet. Click{" "}
              <strong>Create &amp; Finalize Stripe Invoice</strong> on the left
              to start the demo flow.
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
              const bestBid = bids[0];

              const estAdvanceUsd = bestBid
                ? round2(inv.amount * bestBid.advance_pct)
                : round2(inv.amount * 0.9);
              const estLandsPln = round2(
                estAdvanceUsd * state.currentSpotRate
              );
              const estDailyUsd = bestBid
                ? round2(
                    estAdvanceUsd *
                      (bestBid.daily_rate + PLATFORM_SPREAD_DAILY) +
                      (fxEnabled ? inv.amount * FX_COVER_DAILY_PREMIUM : 0)
                  )
                : 0;

              return (
                <div
                  key={inv.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 font-mono">
                          {inv.invoice_number}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                            inv.status === "paid"
                              ? "bg-emerald-100 text-emerald-800"
                              : inv.status === "financed"
                                ? "bg-indigo-100 text-indigo-800"
                                : inv.status === "approved"
                                  ? "bg-sky-100 text-sky-800"
                                  : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {inv.status}
                        </span>
                        {buyer && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            {buyer.company.name} · Rating {buyer.rating}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        Amount:{" "}
                        <strong className="text-slate-900 font-mono">
                          ${inv.amount.toLocaleString()}
                        </strong>{" "}
                        · Net-{inv.terms_days} (Due Day {inv.due_day})
                        {inv.stripe_invoice_id && (
                          <>
                            {" "}
                            · Stripe:{" "}
                            <code className="font-mono text-indigo-700">
                              {inv.stripe_invoice_id}
                            </code>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/buyer/${inv.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                        Buyer Portal
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                      {inv.hosted_url && (
                        <a
                          href={inv.hosted_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          Pay Hosted Link
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Step 2 Prompt if open */}
                  {inv.status === "open" && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-amber-900">
                        Waiting on <strong>{buyer?.company.name}</strong> to
                        click Approve on the Buyer Portal before lenders can
                        bid.
                      </span>
                      <Link
                        href={`/buyer/${inv.id}`}
                        className="rounded-md bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
                      >
                        Open Buyer Approval Page →
                      </Link>
                    </div>
                  )}

                  {/* Step 3-4: Accept Best Bid & Toggle FX Cover */}
                  {inv.status === "approved" && bids.length > 0 && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-indigo-950">
                          {bids.length} Financier Bids Ready — Pick One &amp;
                          Choose FX Protection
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
                          Lock USD/PLN @ {state.currentSpotRate.toFixed(4)} (
                          {(FX_COVER_DAILY_PREMIUM * 100).toFixed(4)}%/day)
                        </label>
                      </div>

                      <div className="rounded-lg bg-white border border-indigo-100 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                        <span className="text-slate-700">
                          Best offer lands as{" "}
                          <strong className="font-mono text-slate-950">
                            ${estAdvanceUsd.toLocaleString()} (PLN{" "}
                            {estLandsPln.toLocaleString()})
                          </strong>{" "}
                          today
                        </span>
                        <span className="font-mono font-bold text-indigo-700">
                          All-in daily rent: ${estDailyUsd.toFixed(2)}/day (est.
                          60d: ${(estDailyUsd * 60).toFixed(0)})
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        {bids.map((b, idx) => {
                          const fin = state.financiers.find(
                            (f) => f.id === b.financier_id
                          );
                          return (
                            <div
                              key={b.id}
                              className={`rounded-lg border p-3 bg-white flex flex-col justify-between gap-2 ${
                                idx === 0
                                  ? "border-indigo-500 ring-1 ring-indigo-500"
                                  : "border-slate-200"
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-900">
                                    {fin?.name ?? b.financier_id}
                                  </span>
                                  {idx === 0 && (
                                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                                      BEST
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1.5 font-mono text-sm font-bold text-indigo-700">
                                  {(b.daily_rate * 100).toFixed(3)}%/day
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {impliedAnnualRatePct(b.daily_rate)}% APR ·{" "}
                                  {Math.round(b.advance_pct * 100)}% advance ($
                                  {round2(
                                    inv.amount * b.advance_pct
                                  ).toLocaleString()}
                                  )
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
                                Accept Bid
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Active Financing / Meters Running */}
                  {financing && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div>
                          <div className="text-slate-500">Advance Received</div>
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
                          <div className="text-slate-500">
                            Financing + Spread
                          </div>
                          <div className="font-mono font-bold text-indigo-700">
                            $
                            {(
                              financing.accrued_interest +
                              financing.accrued_platform_fee
                            ).toFixed(2)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">FX Cover Status</div>
                          <div className="font-mono font-bold text-emerald-700">
                            {cover
                              ? `Locked ${cover.locked_rate.toFixed(4)} ($${cover.accrued_premium_usd.toFixed(2)})`
                              : "No FX Cover"}
                          </div>
                        </div>
                      </div>

                      {inv.status === "financed" && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs">
                          <span className="text-slate-600 flex items-center gap-1.5">
                            <TrendingUp className="h-3.5 w-3.5 text-indigo-600" />
                            Use <strong>+1d / +10d</strong> in the top bar to
                            tick meters, then pay via Hosted Invoice.
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={Boolean(busy)}
                              onClick={() =>
                                void syncInvoice(
                                  inv.id,
                                  !state.stripe.configured
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                            >
                              <Coins className="h-3.5 w-3.5" />
                              {state.stripe.configured
                                ? "Sync Paid Status from Stripe"
                                : "Simulate Buyer Payment"}
                            </button>
                          </div>
                        </div>
                      )}

                      {inv.status === "paid" && (
                        <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs text-emerald-800">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            Settled on Day {financing.end_day}. Meters stopped &amp;
                            financier repaid.
                          </span>
                          <Link
                            href="/ledger"
                            className="font-bold underline hover:text-emerald-950"
                          >
                            View Balanced Ledger →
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

      {/* Live Recharts Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <FxPathChart
          fxSeries={state.fxSeries}
          currentDay={state.clock.current_day}
          activeCover={activeCover}
        />
        <MeterBurnChart meterLogs={state.meterLogs} />
      </div>
    </div>
  );
}
