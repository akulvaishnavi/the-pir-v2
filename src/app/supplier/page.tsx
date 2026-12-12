"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  CheckCircle2,
  Coins,
  ExternalLink,
  FilePlus2,
  History,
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
  suggestedDailyRateForRating,
} from "@/lib/domain";

export default function SupplierInvoicesPage() {
  const {
    state,
    loading,
    busy,
    createInvoice,
    fixInvoiceRate,
    acceptBid,
    syncInvoice,
  } = useTenor();

  const [buyerId, setBuyerId] = useState("buy_acme");
  const [amount, setAmount] = useState("20000");
  const [termsDays, setTermsDays] = useState("60");
  const [fixedRatePctOverride, setFixedRatePctOverride] = useState<
    string | null
  >(null);
  const [rateDraftByInvoice, setRateDraftByInvoice] = useState<
    Record<string, string>
  >({});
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
  const defaultSuggestedPct = (
    suggestedDailyRateForRating(selectedBuyer?.rating ?? "A") * 100
  ).toFixed(3);
  const fixedRatePct = fixedRatePctOverride ?? defaultSuggestedPct;
  const activeCover =
    state.fxCovers.find((c) => c.status === "active") ??
    state.fxCovers[0] ??
    null;

  const totalCreditUsed = round2(500 - state.clock.credit_balance_usd);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    const numericTerms = Number(termsDays);
    const numericDailyRate = Number(fixedRatePct) / 100;
    if (!numericAmount || numericAmount <= 0) return;
    await createInvoice({
      buyerId,
      amount: numericAmount,
      termsDays: numericTerms || 60,
      description,
      fixedDailyRate:
        !Number.isNaN(numericDailyRate) && numericDailyRate > 0
          ? numericDailyRate
          : undefined,
    });
  };

  return (
    <div className="space-y-6">
      {/* Gentle onboarding reminder if user skipped Step 1 */}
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

      {/* Simple Summary Cards */}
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
            Used so far: ${totalCreditUsed.toFixed(2)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">
            Today&apos;s Exchange Rate
          </div>
          <div className="mt-1 text-2xl font-bold font-mono text-slate-900">
            {state.currentSpotRate.toFixed(2)} PLN
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {activeCover ? (
              <span className="text-emerald-700 font-medium">
                Your rate locked at {activeCover.locked_rate.toFixed(2)} PLN
              </span>
            ) : (
              "per 1 USD (Day " + state.clock.current_day + ")"
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">
            Saved by Rate Lock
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
                    Guaranteed PLN {mtm.lockedPln.toLocaleString()}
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
                Turn on Rate Lock when accepting cash
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create Invoice + Active Invoices */}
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
              onChange={(e) => {
                setBuyerId(e.target.value);
                setFixedRatePctOverride(null);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {state.buyers.map((b) => (
                <option key={b.company.id} value={b.company.id}>
                  {b.company.name} ({b.company.country}) — Trust Score{" "}
                  {b.rating}
                </option>
              ))}
            </select>
            {selectedBuyer && (
              <div className="mt-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600 flex items-center justify-between">
                <span>
                  Track record: <strong>{selectedBuyer.invoices_paid} paid</strong>{" "}
                  · {selectedBuyer.avg_days_late}d avg delay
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
                Due In
              </label>
              <select
                value={termsDays}
                onChange={(e) => setTermsDays(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="30">30 days</option>
                <option value="60">60 days</option>
                <option value="90">90 days</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Daily Rate You Fix for This Buyer (%/day)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0.005"
                max="0.500"
                step="0.001"
                value={fixedRatePct}
                onChange={(e) => setFixedRatePctOverride(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <span className="text-xs font-semibold text-slate-500 shrink-0">
                %/day
              </span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              You set the rate (lenders match it):{" "}
              <strong className="text-slate-800">
                {((Number(fixedRatePct) || 0) * 3.65).toFixed(1)}% annual
              </strong>{" "}
              · ~${(((Number(amount) || 0) * 0.9 * (Number(fixedRatePct) || 0)) / 100).toFixed(2)}
              /day on 90% cash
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

          <button
            type="submit"
            disabled={Boolean(busy)}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-40 transition"
          >
            Create &amp; Send Invoice
          </button>

          <p className="text-[11px] text-slate-500">
            Generates a hosted payment link for your buyer and opens the invoice
            for early-cash offers once they approve.
          </p>
        </form>

        {/* Invoices & Early Cash Offers */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Your Invoices</h2>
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
                .sort((a, b) => b.advance_pct - a.advance_pct);
              const invFixedRate =
                inv.fixed_daily_rate ?? bids[0]?.daily_rate ?? 0.00028;
              const draftRatePct =
                rateDraftByInvoice[inv.id] ?? (invFixedRate * 100).toFixed(3);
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

              const statusLabel =
                inv.status === "open"
                  ? "Waiting for Buyer Approval"
                  : inv.status === "approved"
                    ? "Approved — Offers Ready"
                    : inv.status === "financed"
                      ? "Funded Early"
                      : inv.status === "paid"
                        ? "Paid & Settled"
                        : inv.status;

              return (
                <div
                  key={inv.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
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
                        Total:{" "}
                        <strong className="text-slate-900 font-mono">
                          ${inv.amount.toLocaleString()}
                        </strong>{" "}
                        · Due Day {inv.due_day} ({inv.terms_days}-day terms) ·
                        Fixed Rate:{" "}
                        <strong className="font-mono text-indigo-700">
                          {(invFixedRate * 100).toFixed(3)}%/day
                        </strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/buyer/${inv.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                        Open as Buyer
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                      {inv.hosted_url && (
                        <a
                          href={inv.hosted_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          Payment Link
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Supplier Fixed Rate Control (editable until funded) */}
                  {(inv.status === "open" || inv.status === "approved") && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700">
                        <strong>Rate Fixed by You:</strong>{" "}
                        <span className="font-mono font-bold text-indigo-700">
                          {(invFixedRate * 100).toFixed(3)}%/day
                        </span>{" "}
                        ({impliedAnnualRatePct(invFixedRate)}% annual) — lenders
                        must honor this rate
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0.005"
                          max="0.500"
                          step="0.001"
                          value={draftRatePct}
                          onChange={(e) =>
                            setRateDraftByInvoice((prev) => ({
                              ...prev,
                              [inv.id]: e.target.value,
                            }))
                          }
                          className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-slate-900"
                        />
                        <span className="text-slate-500">%/d</span>
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() => {
                            const dec = Number(draftRatePct) / 100;
                            if (!Number.isNaN(dec) && dec > 0) {
                              void fixInvoiceRate(inv.id, dec);
                            }
                          }}
                          className="rounded-md border border-indigo-300 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-40"
                        >
                          Fix Rate
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Step 2 Prompt */}
                  {inv.status === "open" && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-amber-900">
                        Next: Send to <strong>{buyer?.company.name}</strong> for
                        one-click approval so lenders can quote low rates.
                      </span>
                      <Link
                        href={`/buyer/${inv.id}`}
                        className="rounded-md bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
                      >
                        Go to Buyer Approval →
                      </Link>
                    </div>
                  )}

                  {/* Step 3-4: Choose Offer & Rate Lock */}
                  {inv.status === "approved" && bids.length > 0 && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-indigo-950">
                          {bids.length} Lender Offers Ready — Pick One &amp;
                          Choose Rate Lock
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
                          Lock exchange rate @ {state.currentSpotRate.toFixed(2)}{" "}
                          PLN/USD
                        </label>
                      </div>

                      <div className="rounded-lg bg-white border border-indigo-100 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                        <span className="text-slate-700">
                          Best offer sends{" "}
                          <strong className="font-mono text-slate-950">
                            ${estAdvanceUsd.toLocaleString()} (PLN{" "}
                            {estLandsPln.toLocaleString()})
                          </strong>{" "}
                          today
                        </span>
                        <span className="font-mono font-bold text-indigo-700">
                          Daily cost: ${estDailyUsd.toFixed(2)}/day until paid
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
                                      HIGHEST CASH
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1.5 font-mono text-sm font-bold text-indigo-700">
                                  {Math.round(b.advance_pct * 100)}% cash now ($
                                  {round2(
                                    inv.amount * b.advance_pct
                                  ).toLocaleString()}
                                  )
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Matches your fixed rate:{" "}
                                  {(b.daily_rate * 100).toFixed(3)}%/day (
                                  {impliedAnnualRatePct(b.daily_rate)}% annual)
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
                                Accept &amp; Get Cash
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Active Early Cash Summary */}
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
                          <div className="text-slate-500">Days Active</div>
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
                          <div className="text-slate-500">Fees Accrued</div>
                          <div className="font-mono font-bold text-indigo-700">
                            $
                            {(
                              financing.accrued_interest +
                              financing.accrued_platform_fee
                            ).toFixed(2)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">Rate Protection</div>
                          <div className="font-mono font-bold text-emerald-700">
                            {cover
                              ? `Locked @ ${cover.locked_rate.toFixed(2)} ($${cover.accrued_premium_usd.toFixed(2)})`
                              : "Off"}
                          </div>
                        </div>
                      </div>

                      {inv.status === "financed" && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs">
                          <span className="text-slate-600 flex items-center gap-1.5">
                            <TrendingUp className="h-3.5 w-3.5 text-indigo-600" />
                            Use <strong>+1 day / +10 days</strong> above to
                            simulate time, then pay the invoice as the buyer.
                          </span>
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
                              ? "Check Buyer Payment"
                              : "Simulate Buyer Payment"}
                          </button>
                        </div>
                      )}

                      {inv.status === "paid" && (
                        <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs text-emerald-800">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            Settled on Day {financing.end_day}. Daily fees
                            stopped automatically.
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

      {/* Buyer Payment Track Record (Visible to Supplier to Vet Buyers & Pricing) */}
      <section id="buyer-track-record" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <History className="h-4 w-4 text-indigo-600" />
              Buyer Payment Track Record
            </h2>
            <p className="text-xs text-slate-500">
              See how reliably each buyer pays past invoices. Higher buyer
              trust scores unlock lower daily rates for you once approved.
            </p>
          </div>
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
