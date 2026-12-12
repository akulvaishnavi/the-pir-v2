"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRightLeft, Award, Lock, TrendingDown } from "lucide-react";
import { useTenor } from "@/components/TenorContext";
import {
  computeReceivableNetSummary,
  computeReceivablePricingBreakdown,
  impliedAnnualRatePct,
  round2,
} from "@/lib/domain";

export default function ExchangePage() {
  const { state, loading, busy, acceptBid } = useTenor();
  const [fxToggle, setFxToggle] = useState<Record<string, boolean>>({});

  if (loading || !state) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading lender offers...
      </div>
    );
  }

  const exchangeInvoices = state.invoices.filter((inv) =>
    ["approved", "listed", "financed", "paid"].includes(inv.status)
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-indigo-600" />
            Lender Receivable Offers
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Lenders price each buyer-verified receivable from payment history,
            days outstanding, and FX volatility. Once sold, the rate is locked
            through the due date.
          </p>
        </div>
        <Link
          href="/supplier#buyer-track-record"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          View Buyer Track Records →
        </Link>
      </div>

      {exchangeInvoices.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500 space-y-2">
          <p>No confirmed receivables listed yet.</p>
          <p>
            Send an invoice in{" "}
            <Link
              href="/supplier"
              className="text-indigo-600 font-semibold underline"
            >
              Supplier Invoices
            </Link>{" "}
            and confirm goods received in{" "}
            <Link
              href="/buyer"
              className="text-indigo-600 font-semibold underline"
            >
              Buyer Portal
            </Link>
            .
          </p>
        </div>
      ) : (
        exchangeInvoices.map((inv) => {
          const buyer = state.buyers.find((b) => b.company.id === inv.buyer_id);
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
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {inv.invoice_number}
                    </span>
                    <span className="tag bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                      {inv.status === "approved"
                        ? "Offers Open (Locked to Day " + inv.due_day + ")"
                        : inv.status === "financed"
                          ? "Sold & Funded"
                          : "Settled"}
                    </span>
                    {buyer && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                        <Award className="h-3.5 w-3.5 text-emerald-600" />
                        {buyer.company.name} (Score {buyer.rating} ·{" "}
                        {buyer.avg_days_late}d avg delay)
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Face Value:{" "}
                    <strong className="font-mono text-slate-900">
                      ${inv.amount.toLocaleString("en-US")}
                    </strong>{" "}
                    · Due Day {inv.due_day} (Net-{inv.terms_days}) · FX Vol: 8%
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
                    Lock Rate @ {state.currentSpotRate.toFixed(2)} PLN/USD
                  </label>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Rank</th>
                      <th className="py-2 pr-3 font-semibold">Lender</th>
                      <th className="py-2 pr-3 font-semibold">Risk Drivers</th>
                      <th className="py-2 pr-3 font-semibold">Daily / APR</th>
                      <th className="py-2 pr-3 font-semibold">Cash Today</th>
                      <th className="py-2 pr-3 font-semibold">
                        Net Receivable Price
                      </th>
                      <th className="py-2 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bids.map((b, idx) => {
                      const fin = state.financiers.find(
                        (f) => f.id === b.financier_id
                      );
                      const bd = computeReceivablePricingBreakdown({
                        rating: buyer?.rating ?? "A",
                        termsDays: inv.terms_days,
                        lenderIndex: idx,
                      });
                      const net = computeReceivableNetSummary({
                        invoiceAmount: inv.amount,
                        termsDays: inv.terms_days,
                        dailyRate: b.daily_rate,
                        advancePct: b.advance_pct,
                        includeFxCover: fxOn,
                      });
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
                          <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600">
                            Credit {(bd.creditRate * 100).toFixed(3)}% + Term{" "}
                            {(bd.durationRate * 100).toFixed(3)}% + FX{" "}
                            {(bd.fxVolRate * 100).toFixed(3)}%
                          </td>
                          <td className="py-2.5 pr-3 font-mono font-bold text-indigo-700">
                            {(b.daily_rate * 100).toFixed(3)}%/d (
                            {impliedAnnualRatePct(b.daily_rate)}%)
                          </td>
                          <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">
                            {Math.round(b.advance_pct * 100)}% ($
                            {round2(net.cashTodayUsd).toLocaleString("en-US")})
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-slate-800">
                            ${net.estNetProceedsUsd.toLocaleString("en-US")} (
                            {net.centsOnDollar.toFixed(1)}¢/$)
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
                                Sell Receivable
                              </button>
                            ) : (
                              <span
                                className={`tag px-2 py-0.5 text-[11px] font-bold uppercase ${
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
  );
}
