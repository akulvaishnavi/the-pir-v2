"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRightLeft, Award, Lock, TrendingDown } from "lucide-react";
import { useTenor } from "@/components/TenorContext";
import {
  FX_COVER_DAILY_PREMIUM,
  PLATFORM_SPREAD_DAILY,
  impliedAnnualRatePct,
  round2,
} from "@/lib/domain";

export default function ExchangePage() {
  const { state, loading, busy, acceptBid } = useTenor();
  const [fxToggle, setFxToggle] = useState<Record<string, boolean>>({});
  const [expandedBuyer, setExpandedBuyer] = useState<string | null>(null);

  if (loading || !state) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading exchange...
      </div>
    );
  }

  const exchangeInvoices = state.invoices.filter((inv) =>
    ["approved", "listed", "financed", "paid"].includes(inv.status)
  );

  return (
    <div className="space-y-6">
      {/* Buyer Credit Graph Cards */}
      <div className="space-y-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-indigo-600" />
            Buyer-Approved Receivables Exchange
          </h1>
          <p className="text-xs text-slate-500">
            Lenders compete on daily rates based on verified buyer payment
            history (not the small seller&apos;s balance sheet).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {state.buyers.map((b) => {
            const isExpanded = expandedBuyer === b.company.id;
            return (
              <div
                key={b.company.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5"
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
                    <Award className="h-3 w-3" /> Rating {b.rating}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                  <div>
                    <div className="text-slate-500">Avg Days Late</div>
                    <div className="font-mono font-bold text-slate-900">
                      {b.avg_days_late}d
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
                    setExpandedBuyer(isExpanded ? null : b.company.id)
                  }
                  className="text-[11px] font-semibold text-indigo-600 hover:underline"
                >
                  {isExpanded
                    ? "Hide payment history"
                    : `Inspect ${b.history.length} past payments`}
                </button>

                {isExpanded && (
                  <div className="max-h-36 overflow-y-auto border-t border-slate-100 pt-2 space-y-1 text-[11px]">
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
                              ? "text-emerald-700"
                              : h.days_late <= 15
                                ? "text-amber-700"
                                : "text-rose-700"
                          }
                        >
                          +{h.days_late}d late
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Approved Invoices & Bids */}
      <div className="space-y-4">
        <h2 className="text-sm font-bold text-slate-900">
          Approved Invoice Order Book ({exchangeInvoices.length})
        </h2>

        {exchangeInvoices.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
            No buyer-approved invoices on the exchange yet. Create an invoice on{" "}
            <Link href="/supplier" className="text-indigo-600 font-semibold underline">
              Supplier
            </Link>{" "}
            and click Approve on{" "}
            <Link href="/buyer" className="text-indigo-600 font-semibold underline">
              Buyer Portal
            </Link>
            .
          </div>
        ) : (
          exchangeInvoices.map((inv) => {
            const buyer = state.buyers.find(
              (b) => b.company.id === inv.buyer_id
            );
            const bids = state.bids
              .filter((b) => b.invoice_id === inv.id)
              .sort((a, b) => a.daily_rate - b.daily_rate);
            const fxOn = fxToggle[inv.id] ?? true;

            return (
              <div
                key={inv.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {inv.invoice_number}
                      </span>
                      <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 uppercase">
                        {inv.status}
                      </span>
                      {buyer && (
                        <span className="text-xs font-semibold text-slate-700">
                          Buyer: {buyer.company.name} (Rating {buyer.rating},
                          avg {buyer.avg_days_late}d late)
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Face Value:{" "}
                      <strong className="font-mono text-slate-900">
                        ${inv.amount.toLocaleString()}
                      </strong>{" "}
                      · Net-{inv.terms_days}
                    </div>
                  </div>

                  {inv.status === "approved" && (
                    <label className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={fxOn}
                        onChange={(e) =>
                          setFxToggle((prev) => ({
                            ...prev,
                            [inv.id]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded"
                      />
                      <Lock className="h-3.5 w-3.5" />
                      Bundle FX Cover @ {state.currentSpotRate.toFixed(4)} USD/PLN
                    </label>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Rank</th>
                        <th className="py-2 pr-3 font-semibold">Financier</th>
                        <th className="py-2 pr-3 font-semibold">Lender Rate</th>
                        <th className="py-2 pr-3 font-semibold">
                          + Platform Spread
                        </th>
                        <th className="py-2 pr-3 font-semibold">Implied APR</th>
                        <th className="py-2 pr-3 font-semibold">
                          Day-1 Advance
                        </th>
                        <th className="py-2 pr-3 font-semibold">
                          Est. Daily Cost
                        </th>
                        <th className="py-2 font-semibold text-right">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bids.map((b, idx) => {
                        const fin = state.financiers.find(
                          (f) => f.id === b.financier_id
                        );
                        const advanceUsd = round2(inv.amount * b.advance_pct);
                        const dailyUsd = round2(
                          advanceUsd * (b.daily_rate + PLATFORM_SPREAD_DAILY) +
                            (fxOn ? inv.amount * FX_COVER_DAILY_PREMIUM : 0)
                        );
                        return (
                          <tr
                            key={b.id}
                            className={
                              b.status === "accepted"
                                ? "bg-emerald-50/70"
                                : idx === 0 && inv.status === "approved"
                                  ? "bg-indigo-50/40"
                                  : ""
                            }
                          >
                            <td className="py-2.5 pr-3 font-mono font-bold">
                              #{idx + 1}
                            </td>
                            <td className="py-2.5 pr-3 font-semibold text-slate-900">
                              {fin?.name ?? b.financier_id}
                            </td>
                            <td className="py-2.5 pr-3 font-mono font-bold text-indigo-700">
                              {(b.daily_rate * 100).toFixed(3)}%/day
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-slate-600">
                              +{(PLATFORM_SPREAD_DAILY * 100).toFixed(3)}%/day
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-slate-700">
                              {impliedAnnualRatePct(b.daily_rate)}%
                            </td>
                            <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">
                              {Math.round(b.advance_pct * 100)}% ($
                              {advanceUsd.toLocaleString()})
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-slate-800">
                              ${dailyUsd.toFixed(2)}/day
                            </td>
                            <td className="py-2.5 text-right">
                              {inv.status === "approved" ? (
                                <button
                                  type="button"
                                  disabled={Boolean(busy)}
                                  onClick={() =>
                                    void acceptBid({
                                      invoiceId: inv.id,
                                      bidId: b.id,
                                      enableFxCover: fxOn,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                                >
                                  <TrendingDown className="h-3.5 w-3.5" />
                                  Accept Bid
                                </button>
                              ) : (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                                    b.status === "accepted"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-slate-100 text-slate-500"
                                  }`}
                                >
                                  {b.status}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
