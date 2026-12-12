"use client";

import React from "react";
import { Activity, BookOpen, CheckCircle2 } from "lucide-react";
import { useTenor } from "@/components/TenorContext";
import { round2 } from "@/lib/domain";

export default function LedgerPage() {
  const { state, loading } = useTenor();

  if (loading || !state) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading ledger...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-indigo-600" />
          Double-Entry Settlement Ledger &amp; Stripe Meter Audit
        </h1>
        <p className="text-xs text-slate-500">
          Accountant view: every advance, daily metered fee, FX cover result,
          and buyer repayment reconciles to the invoice face value.
        </p>
      </div>

      {/* Per-Invoice Waterfall Reconciliation Cards */}
      {state.invoices.filter((i) => i.status === "paid").length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.invoices
            .filter((i) => i.status === "paid")
            .map((inv) => {
              const rows = state.ledger.filter((l) => l.invoice_id === inv.id);
              const finRepaid = rows
                .filter((r) => r.type === "repayment" && r.party !== state.buyers.find((b) => b.company.id === inv.buyer_id)?.company.name)
                .reduce((s, r) => s + r.amount, 0);
              const platformFee = rows
                .filter((r) => r.type === "platform_fee")
                .reduce((s, r) => s + r.amount, 0);
              const coverPrem = rows
                .filter((r) => r.type === "cover_premium")
                .reduce((s, r) => s + r.amount, 0);
              const supplierPayout = rows
                .filter((r) => r.type === "payout")
                .reduce((s, r) => s + r.amount, 0);
              const fxSaved = rows
                .filter((r) => r.type === "fx_result")
                .reduce((s, r) => s + r.amount, 0);

              const sumOutflows = round2(
                finRepaid + platformFee + coverPrem + supplierPayout
              );
              const balanced = Math.abs(sumOutflows - inv.amount) < 0.02;

              return (
                <div
                  key={inv.id}
                  className="rounded-xl border border-emerald-200 bg-white p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="font-mono text-sm font-bold text-slate-900">
                      {inv.invoice_number} — Settlement Waterfall
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {balanced ? "Balanced ✓" : "Check"}
                    </span>
                  </div>

                  <dl className="space-y-1.5 text-xs">
                    <div className="flex justify-between font-semibold text-slate-900 pb-1.5 border-b border-slate-100">
                      <dt>Buyer Paid (Gross)</dt>
                      <dd className="font-mono">${inv.amount.toFixed(2)}</dd>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <dt>→ Financier Repayment (Principal + Interest)</dt>
                      <dd className="font-mono">${finRepaid.toFixed(2)}</dd>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <dt>→ Tenor Platform Financing Spread</dt>
                      <dd className="font-mono">${platformFee.toFixed(2)}</dd>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <dt>→ FX Cover Metered Premium</dt>
                      <dd className="font-mono">${coverPrem.toFixed(2)}</dd>
                    </div>
                    <div className="flex justify-between font-bold text-indigo-800 pt-1 border-t border-slate-100">
                      <dt>→ Supplier Remainder Payout</dt>
                      <dd className="font-mono">
                        ${supplierPayout.toFixed(2)}
                      </dd>
                    </div>
                    <div className="flex justify-between text-emerald-700 font-semibold pt-1">
                      <dt>Realized FX Protection Result</dt>
                      <dd className="font-mono">
                        {fxSaved >= 0 ? "+" : ""}PLN {fxSaved.toLocaleString()}
                      </dd>
                    </div>
                  </dl>
                </div>
              );
            })}
        </div>
      )}

      {/* Full Ledger Entries */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-bold text-slate-900 mb-3">
          Journal Entries ({state.ledger.length})
        </h2>
        {state.ledger.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No ledger movements yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Day</th>
                  <th className="py-2 pr-3 font-semibold">Invoice</th>
                  <th className="py-2 pr-3 font-semibold">Party</th>
                  <th className="py-2 pr-3 font-semibold">Type</th>
                  <th className="py-2 pr-3 font-semibold">Amount</th>
                  <th className="py-2 pr-3 font-semibold">Note</th>
                  <th className="py-2 font-semibold">Stripe Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.ledger.map((row) => {
                  const inv = state.invoices.find(
                    (i) => i.id === row.invoice_id
                  );
                  return (
                    <tr key={row.id}>
                      <td className="py-2 pr-3 font-mono text-slate-600">
                        D{row.sim_day}
                      </td>
                      <td className="py-2 pr-3 font-mono font-semibold text-slate-900">
                        {inv?.invoice_number ?? row.invoice_id}
                      </td>
                      <td className="py-2 pr-3 font-medium text-slate-800">
                        {row.party}
                      </td>
                      <td className="py-2 pr-3">
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          {row.type}
                        </span>
                      </td>
                      <td className="py-2 pr-3 font-mono font-bold text-slate-900">
                        {row.currency === "PLN" ? "PLN " : "$"}
                        {row.amount.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-2 pr-3 text-slate-600">{row.note}</td>
                      <td className="py-2 font-mono text-[11px] text-indigo-700">
                        {row.stripe_ref ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Stripe Meter Event Log */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Activity className="h-4 w-4 text-indigo-600" />
            Stripe Billing Meter Event Log ({state.meterLogs.length})
          </h2>
          <span className="text-[11px] text-slate-500">
            Showing latest {Math.min(50, state.meterLogs.length)} events
          </span>
        </div>

        {state.meterLogs.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No meter events emitted yet. Accept a bid and click +1d / +10d.
          </p>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Day</th>
                  <th className="py-2 pr-3 font-semibold">Meter</th>
                  <th className="py-2 pr-3 font-semibold">Dollar-Days</th>
                  <th className="py-2 pr-3 font-semibold">Est. Charge</th>
                  <th className="py-2 pr-3 font-semibold">Delivery Mode</th>
                  <th className="py-2 font-semibold">Stripe Event ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.meterLogs.slice(0, 50).map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 pr-3 font-mono">D{m.sim_day}</td>
                    <td className="py-2 pr-3 font-mono font-semibold text-indigo-700">
                      {m.meter}
                    </td>
                    <td className="py-2 pr-3 font-mono">
                      {m.value.toLocaleString()}
                    </td>
                    <td className="py-2 pr-3 font-mono font-semibold">
                      ${m.estimated_cost_usd.toFixed(2)}
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          m.mode === "stripe_live"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {m.mode}
                      </span>
                    </td>
                    <td className="py-2 font-mono text-[11px] text-slate-600">
                      {m.stripe_event_ref ?? "local"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
