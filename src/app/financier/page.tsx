"use client";

import React from "react";
import { Landmark, Wallet } from "lucide-react";
import { useTenor } from "@/components/TenorContext";
import { impliedAnnualRatePct } from "@/lib/domain";

export default function FinancierPage() {
  const { state, loading } = useTenor();

  if (loading || !state) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading lender wallets...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Landmark className="h-5 w-5 text-indigo-600" />
          Lender Wallets &amp; Active Invoices
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Lenders fund buyer-approved invoices and get repaid automatically
          (principal + daily interest) when the buyer pays the invoice.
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
                  <div className="text-slate-500">Available Funds</div>
                  <div className="font-mono text-base font-bold text-slate-900">
                    ${fin.wallet_balance.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Currently Lent</div>
                  <div className="font-mono text-base font-bold text-indigo-700">
                    ${activeDeployed.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="flex justify-between text-xs text-slate-600 pt-1">
                <span>Funded Invoices: {positions.length}</span>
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

      {/* Portfolio Positions Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-bold text-slate-900 mb-3">
          Funded Invoice Positions
        </h2>

        {state.financings.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No funded invoices yet. Accept an offer on the Supplier page to fund
            an invoice.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Invoice</th>
                  <th className="py-2 pr-3 font-semibold">Buyer</th>
                  <th className="py-2 pr-3 font-semibold">Lender</th>
                  <th className="py-2 pr-3 font-semibold">Amount Advanced</th>
                  <th className="py-2 pr-3 font-semibold">Daily Rate / Annual</th>
                  <th className="py-2 pr-3 font-semibold">Days</th>
                  <th className="py-2 pr-3 font-semibold">Interest Earned</th>
                  <th className="py-2 font-semibold">Status</th>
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
                  const days = Math.max(
                    0,
                    (f.end_day ?? state.clock.current_day) - f.start_day
                  );

                  return (
                    <tr key={f.id}>
                      <td className="py-2.5 pr-3 font-mono font-bold text-slate-900">
                        {inv?.invoice_number ?? f.invoice_id}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">
                        {buyer?.company.name} (Score {buyer?.rating})
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">
                        {fin?.name}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-semibold">
                        ${f.principal.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-indigo-700">
                        {(f.daily_rate * 100).toFixed(3)}%/d (
                        {impliedAnnualRatePct(f.daily_rate)}%)
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{days}d</td>
                      <td className="py-2.5 pr-3 font-mono font-bold text-emerald-700">
                        +${f.accrued_interest.toFixed(2)}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                            f.status === "settled"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-indigo-100 text-indigo-800"
                          }`}
                        >
                          {f.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
