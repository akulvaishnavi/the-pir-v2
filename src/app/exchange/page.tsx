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
  const { state, loading, busy, acceptBid, fixInvoiceRate } = useTenor();
  const [fxToggle, setFxToggle] = useState<Record<string, boolean>>({});
  const [rateDraft, setRateDraft] = useState<Record<string, string>>({});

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
            Compare Lender Offers
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            You fix the daily rate for your buyer; lenders match your fixed
            rate and compete on how much cash they advance upfront.
          </p>
        </div>
        <Link
          href="/supplier#buyer-track-record"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          View Buyer Track Records →
        </Link>
      </div>

      {/* Approved Invoices & Offers */}
      {exchangeInvoices.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500 space-y-2">
          <p>No buyer-approved invoices yet.</p>
          <p>
            Send an invoice in{" "}
            <Link
              href="/supplier"
              className="text-indigo-600 font-semibold underline"
            >
              Send &amp; Manage Invoices
            </Link>{" "}
            and approve it in{" "}
            <Link
              href="/buyer"
              className="text-indigo-600 font-semibold underline"
            >
              Buyer Portal
            </Link>{" "}
            to see competing lender offers.
          </p>
        </div>
      ) : (
        exchangeInvoices.map((inv) => {
          const buyer = state.buyers.find((b) => b.company.id === inv.buyer_id);
          const bids = state.bids
            .filter((b) => b.invoice_id === inv.id)
            .sort((a, b) => b.advance_pct - a.advance_pct);
          const invFixedRate =
            inv.fixed_daily_rate ?? bids[0]?.daily_rate ?? 0.00028;
          const draftPct =
            rateDraft[inv.id] ?? (invFixedRate * 100).toFixed(3);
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
                    <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                      {inv.status === "approved"
                        ? "Offers Open"
                        : inv.status === "financed"
                          ? "Funded Early"
                          : "Paid"}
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
                    Invoice Total:{" "}
                    <strong className="font-mono text-slate-900">
                      ${inv.amount.toLocaleString()}
                    </strong>{" "}
                    · Due in {inv.terms_days} days · Fixed by Supplier:{" "}
                    <strong className="font-mono text-indigo-700">
                      {(invFixedRate * 100).toFixed(3)}%/day
                    </strong>
                  </div>
                </div>

                {inv.status === "approved" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs">
                      <span className="font-semibold text-slate-700">
                        Your Rate:
                      </span>
                      <input
                        type="number"
                        min="0.005"
                        max="0.500"
                        step="0.001"
                        value={draftPct}
                        onChange={(e) =>
                          setRateDraft((prev) => ({
                            ...prev,
                            [inv.id]: e.target.value,
                          }))
                        }
                        className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs"
                      />
                      <span className="text-slate-500">%/d</span>
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() => {
                          const dec = Number(draftPct) / 100;
                          if (!Number.isNaN(dec) && dec > 0) {
                            void fixInvoiceRate(inv.id, dec);
                          }
                        }}
                        className="rounded bg-indigo-600 px-2 py-0.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                      >
                        Fix
                      </button>
                    </div>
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
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Rank</th>
                      <th className="py-2 pr-3 font-semibold">Lender</th>
                      <th className="py-2 pr-3 font-semibold">Lender Daily Rate</th>
                      <th className="py-2 pr-3 font-semibold">Platform Fee</th>
                      <th className="py-2 pr-3 font-semibold">Annual Rate</th>
                      <th className="py-2 pr-3 font-semibold">Cash Today</th>
                      <th className="py-2 pr-3 font-semibold">Total Daily Cost</th>
                      <th className="py-2 font-semibold text-right">Action</th>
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
                                Accept Offer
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
  );
}
