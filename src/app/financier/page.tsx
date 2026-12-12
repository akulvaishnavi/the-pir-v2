"use client";

import React, { useState } from "react";
import { AlertTriangle, Landmark, Lock, RefreshCw, Wallet } from "lucide-react";
import { BuyerTrackRecord } from "@/components/BuyerTrackRecord";
import { useTenor } from "@/components/TenorContext";
import {
  OVERDUE_LENDER_STEPUP,
  effectiveFinancingRateForDay,
  impliedAnnualRatePct,
} from "@/lib/domain";

export default function FinancierPage() {
  const { state, loading, busy, repriceOverdue } = useTenor();
  const [repriceDraft, setRepriceDraft] = useState<Record<string, string>>({});

  if (loading || !state) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading lender underwriting desk...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Landmark className="h-5 w-5 text-indigo-600" />
          Lender Underwriting &amp; Servicing Desk
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Lenders underwrite buyer-verified invoices using buyer payment
          history, maturity days, and 8% FX volatility. Rates stay locked until
          the payment due date—<strong>repricing unlocks only if a buyer misses
          the due date</strong>.
        </p>
      </div>

      {/* Wallet Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {state.financiers.map((fin) => {
          const positions = state.financings.filter(
            (f) => f.financier_id === fin.id
          );
          const activeDeployed = positions
            .filter((p) => p.status === "active")
            .reduce((acc, p) => acc + p.principal, 0);
          const interestEarned = positions.reduce(
            (acc, p) => acc + p.accrued_interest,
            0
          );

          return (
            <div
              key={fin.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {fin.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {fin.country} · {fin.email}
                  </div>
                </div>
                <Wallet className="h-4 w-4 text-indigo-600" />
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
                <div>
                  <div className="text-slate-500">Available Capital</div>
                  <div className="font-mono text-base font-bold text-slate-900">
                    ${fin.wallet_balance.toLocaleString("en-US")}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Deployed Now</div>
                  <div className="font-mono text-base font-bold text-indigo-700">
                    ${activeDeployed.toLocaleString("en-US")}
                  </div>
                </div>
              </div>

              <div className="flex justify-between text-xs text-slate-600 pt-1">
                <span>Receivables Held: {positions.length}</span>
                <span>
                  Interest Earned:{" "}
                  <strong className="font-mono text-emerald-700">
                    +${interestEarned.toFixed(2)}
                  </strong>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Portfolio Positions & Overdue Repricing Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-slate-900">
            Active &amp; Settled Receivables (Day {state.clock.current_day})
          </h2>
          <span className="text-xs text-slate-500">
            Repricing is locked inside terms and unlocks automatically after{" "}
            <code className="font-mono">due_day</code>
          </span>
        </div>

        {state.financings.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No funded receivables yet. Accept an offer on the Supplier page to
            deploy capital.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Invoice</th>
                  <th className="py-2 pr-3 font-semibold">Buyer &amp; Due Day</th>
                  <th className="py-2 pr-3 font-semibold">Lender</th>
                  <th className="py-2 pr-3 font-semibold">Funded Cash</th>
                  <th className="py-2 pr-3 font-semibold">Active Rate</th>
                  <th className="py-2 pr-3 font-semibold">Interest Earned</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold text-right">
                    Overdue Repricing
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.financings.map((f) => {
                  const inv = state.invoices.find(
                    (i) => i.id === f.invoice_id
                  );
                  const buyer = state.buyers.find(
                    (b) => b.company.id === inv?.buyer_id
                  );
                  const fin = state.financiers.find(
                    (c) => c.id === f.financier_id
                  );
                  const dueDay = inv?.due_day ?? 60;
                  const isPastDue =
                    f.status === "active" && state.clock.current_day > dueDay;
                  const activeRate = effectiveFinancingRateForDay(
                    f,
                    state.clock.current_day,
                    dueDay
                  );
                  const defaultOverduePct = (
                    (f.overdue_rate ?? f.daily_rate + OVERDUE_LENDER_STEPUP) *
                    100
                  ).toFixed(3);
                  const draftPct =
                    repriceDraft[f.invoice_id] ?? defaultOverduePct;

                  return (
                    <tr key={f.id}>
                      <td className="py-3 pr-3 font-mono font-bold text-slate-900">
                        {inv?.invoice_number ?? f.invoice_id}
                      </td>
                      <td className="py-3 pr-3 text-slate-700">
                        <div>
                          {buyer?.company.name} (Score {buyer?.rating})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Due Day {dueDay}
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-semibold text-slate-900">
                        {fin?.name}
                      </td>
                      <td className="py-3 pr-3 font-mono font-semibold">
                        ${f.principal.toLocaleString("en-US")}
                      </td>
                      <td className="py-3 pr-3 font-mono text-indigo-700">
                        {(activeRate * 100).toFixed(3)}%/d (
                        {impliedAnnualRatePct(activeRate)}%)
                      </td>
                      <td className="py-3 pr-3 font-mono font-bold text-emerald-700">
                        +${f.accrued_interest.toFixed(2)}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 tag px-2 py-0.5 text-[11px] font-bold ${
                            f.status === "settled"
                              ? "bg-emerald-100 text-emerald-800"
                              : isPastDue
                                ? "bg-rose-100 text-rose-800"
                                : "bg-indigo-100 text-indigo-800"
                          }`}
                        >
                          {isPastDue && <AlertTriangle className="h-3 w-3" />}
                          {f.status === "settled"
                            ? "Settled"
                            : isPastDue
                              ? `Overdue (${state.clock.current_day - dueDay}d)`
                              : "Locked"}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        {f.status === "settled" ? (
                          <span className="text-[11px] text-slate-400">
                            Closed
                          </span>
                        ) : !isPastDue ? (
                          <span
                            title={`Repricing locked until Day ${dueDay}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-500"
                          >
                            <Lock className="h-3 w-3" />
                            Locked until D{dueDay}
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0.010"
                              max="0.500"
                              step="0.005"
                              value={draftPct}
                              onChange={(e) =>
                                setRepriceDraft((prev) => ({
                                  ...prev,
                                  [f.invoice_id]: e.target.value,
                                }))
                              }
                              className="w-16 rounded border border-rose-300 px-1.5 py-1 font-mono text-xs"
                            />
                            <span className="text-[11px] text-slate-500">
                              %/d
                            </span>
                            <button
                              type="button"
                              disabled={Boolean(busy)}
                              onClick={() => {
                                const dec = Number(draftPct) / 100;
                                if (!Number.isNaN(dec) && dec > 0) {
                                  void repriceOverdue(f.invoice_id, dec);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Reprice
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <BuyerTrackRecord
        buyers={state.buyers}
        invoices={state.invoices}
        showExposure
        title="Buyer track records"
        description="The payment history behind every price you quote: on-time rate, average delay and open invoices per buyer."
      />
    </div>
  );
}
