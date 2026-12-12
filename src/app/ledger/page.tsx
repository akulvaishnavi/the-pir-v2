"use client";

import React, { useState } from "react";
import { Activity, BookOpen, CheckCircle2, ChevronDown, ChevronUp } from "lucide-react";
import { useTenor } from "@/components/TenorContext";
import { round2 } from "@/lib/domain";

function movementLabel(type: string): string {
  const known: Record<string, string> = {
    advance: "Advance paid",
    interest: "Lender interest",
    platform_fee: "Service fee",
    cover_premium: "Rate lock fee",
    fx_result: "Exchange rate result",
    repayment: "Lender repaid",
    payout: "Final payout",
    exchange_fee: "Exchange fee",
  };
  if (known[type]) return known[type];
  const words = type.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export default function LedgerPage() {
  const { state, loading } = useTenor();
  const [showTechAudit, setShowTechAudit] = useState(false);

  if (loading || !state) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading statements...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-indigo-600" />
          Statements &amp; Payment Breakdown
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Reconciled cash flow for every invoice: Day-1 advance, daily metered
          fees, rate-lock savings, lender repayment, any overdue penalty, and
          final payout.
        </p>
      </div>

      {/* Per-Invoice Settlement Breakdown Cards */}
      {state.invoices.filter((i) => i.status === "paid").length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.invoices
            .filter((i) => i.status === "paid")
            .map((inv) => {
              const rows = state.ledger.filter((l) => l.invoice_id === inv.id);
              const buyerName = state.buyers.find(
                (b) => b.company.id === inv.buyer_id
              )?.company.name;
              const buyerPaid = rows
                .filter((r) => r.type === "repayment" && r.party === buyerName)
                .reduce((s, r) => s + r.amount, 0);
              const grossCollected = buyerPaid > 0 ? buyerPaid : inv.amount;
              const finRepaid = rows
                .filter(
                  (r) => r.type === "repayment" && r.party !== buyerName
                )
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
              const balanced = Math.abs(sumOutflows - grossCollected) < 0.02;

              return (
                <div
                  key={inv.id}
                  className="rounded-xl border border-emerald-200 bg-white p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="font-mono text-sm font-bold text-slate-900">
                      {inv.invoice_number} — Final Breakdown
                    </div>
                    <span className="inline-flex items-center gap-1 tag bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {balanced ? "Reconciled ✓" : "Check"}
                    </span>
                  </div>

                  <dl className="space-y-1.5 text-xs">
                    <div className="flex justify-between font-semibold text-slate-900 pb-1.5 border-b border-slate-100">
                      <dt>
                        Paid by {buyerName ?? "Buyer"}
                        {grossCollected > inv.amount
                          ? ` (incl. $${(grossCollected - inv.amount).toFixed(2)} late penalty)`
                          : ""}
                      </dt>
                      <dd className="font-mono">${grossCollected.toFixed(2)}</dd>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <dt>→ Lender Repayment (Advance + Interest)</dt>
                      <dd className="font-mono">${finRepaid.toFixed(2)}</dd>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <dt>→ The Pir daily service fee</dt>
                      <dd className="font-mono">${platformFee.toFixed(2)}</dd>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <dt>→ Rate Lock Protection Fee</dt>
                      <dd className="font-mono">${coverPrem.toFixed(2)}</dd>
                    </div>
                    <div className="flex justify-between font-bold text-indigo-800 pt-1 border-t border-slate-100">
                      <dt>→ Final Payout to Your Account</dt>
                      <dd className="font-mono">
                        ${supplierPayout.toFixed(2)}
                      </dd>
                    </div>
                    <div className="flex justify-between text-emerald-700 font-semibold pt-1">
                      <dt>Saved by Exchange Rate Lock</dt>
                      <dd className="font-mono">
                        {fxSaved >= 0 ? "+" : ""}PLN {fxSaved.toLocaleString("en-US")}
                      </dd>
                    </div>
                  </dl>
                </div>
              );
            })}
        </div>
      )}

      {/* Money Movements Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-bold text-slate-900 mb-3">
          Transaction History ({state.ledger.length})
        </h2>
        {state.ledger.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No transactions yet. Sell a receivable on an approved invoice to see
            cash movements.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Day</th>
                  <th className="py-2 pr-3 font-semibold">Invoice</th>
                  <th className="py-2 pr-3 font-semibold">Party</th>
                  <th className="py-2 pr-3 font-semibold">Movement</th>
                  <th className="py-2 pr-3 font-semibold">Amount</th>
                  <th className="py-2 font-semibold">Details</th>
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
                        Day {row.sim_day}
                      </td>
                      <td className="py-2 pr-3 font-mono font-semibold text-slate-900">
                        {inv?.invoice_number ?? row.invoice_id}
                      </td>
                      <td className="py-2 pr-3 font-medium text-slate-800">
                        {row.party}
                      </td>
                      <td className="py-2 pr-3">
                        <span className="text-slate-700">
                          {movementLabel(row.type)}
                        </span>
                      </td>
                      <td className="py-2 pr-3 font-mono font-bold text-slate-900">
                        {row.currency === "PLN" ? "PLN " : "$"}
                        {row.amount.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-2 text-slate-600">{row.note}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Collapsible Technical Audit (Stripe Usage Meters & IDs) */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTechAudit((v) => !v)}
          className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-slate-50 transition"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <Activity className="h-4 w-4 text-indigo-600" />
            Technical Audit: Stripe Billing Meters &amp; Daily Usage Events (
            {state.meterLogs.length})
          </div>
          {showTechAudit ? (
            <ChevronUp className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          )}
        </button>

        {showTechAudit && (
          <div className="border-t border-slate-100 p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3 text-[11px] font-mono text-slate-700">
              <div>
                <span className="text-slate-500">DB Backend:</span>{" "}
                {state.stripe.dbBackend}
              </div>
              <div>
                <span className="text-slate-500">Customer:</span>{" "}
                {state.stripe.supplierCustomerId ?? "—"}
              </div>
              <div>
                <span className="text-slate-500">Subscription:</span>{" "}
                {state.stripe.subscriptionId ?? "—"}
              </div>
              <div>
                <span className="text-slate-500">Financing Meter:</span>{" "}
                {state.stripe.financingMeterId ?? "—"}
              </div>
              <div>
                <span className="text-slate-500">FX Meter:</span>{" "}
                {state.stripe.fxMeterId ?? "—"}
              </div>
              <div>
                <span className="text-slate-500">Credit Grant:</span>{" "}
                {state.stripe.creditGrantId ?? "—"}
              </div>
            </div>

            {state.meterLogs.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No billing meter events emitted yet.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Day</th>
                      <th className="py-2 pr-3 font-semibold">Meter</th>
                      <th className="py-2 pr-3 font-semibold">Dollar-Days</th>
                      <th className="py-2 pr-3 font-semibold">Est. Charge</th>
                      <th className="py-2 pr-3 font-semibold">Mode</th>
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
                          {m.value.toLocaleString("en-US")}
                        </td>
                        <td className="py-2 pr-3 font-mono font-semibold">
                          ${m.estimated_cost_usd.toFixed(2)}
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={`tag px-2 py-0.5 text-[10px] font-bold ${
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
        )}
      </div>
    </div>
  );
}
