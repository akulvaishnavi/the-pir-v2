"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { useTenor } from "@/components/TenorContext";

export default function BuyerDirectoryPage() {
  const { state, loading } = useTenor();

  if (loading || !state) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading buyer invoices...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-indigo-600" />
          <h1 className="text-lg font-bold text-slate-900">
            Buyer Accounts Payable Portal
          </h1>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Review invoices sent to your company. Approving an invoice confirms
          delivery and lets your supplier access early cash while your payment
          due date stays unchanged—at $0 cost to you.
        </p>
      </div>

      {state.invoices.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500 space-y-2">
          <p>No invoices received yet.</p>
          <Link
            href="/supplier"
            className="inline-block text-indigo-600 font-semibold underline"
          >
            Send an invoice from the Supplier tab first →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.invoices.map((inv) => {
            const buyer = state.buyers.find(
              (b) => b.company.id === inv.buyer_id
            );
            const needsAction = inv.status === "open";
            return (
              <Link
                key={inv.id}
                href={`/buyer/${inv.id}`}
                className={`rounded-xl border bg-white p-5 shadow-sm hover:border-indigo-400 transition flex items-center justify-between gap-4 ${
                  needsAction ? "border-amber-300" : "border-slate-200"
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {inv.invoice_number}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        inv.status === "paid"
                          ? "bg-emerald-100 text-emerald-800"
                          : inv.status === "open"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-indigo-100 text-indigo-800"
                      }`}
                    >
                      {inv.status === "open" ? (
                        <>
                          <Clock className="h-3 w-3" /> Needs Approval
                        </>
                      ) : inv.status === "paid" ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> Paid
                        </>
                      ) : (
                        "Approved — Pay on Due Date"
                      )}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-slate-600">
                    Bill To: <strong>{buyer?.company.name}</strong> ·{" "}
                    <span className="font-mono font-semibold text-slate-900">
                      ${inv.amount.toLocaleString()}
                    </span>{" "}
                    · Due in {inv.terms_days} days
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
