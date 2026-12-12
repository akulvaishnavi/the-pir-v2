"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { useTenor } from "@/components/TenorContext";

export default function BuyerDirectoryPage() {
  const { state, loading } = useTenor();

  if (loading || !state) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading buyer portal...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-indigo-600" />
          <h1 className="text-lg font-bold text-slate-900">
            Buyer AP Approval &amp; Payment Portal
          </h1>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Select an invoice below to inspect it from the Buyer AP manager&apos;s
          perspective, approve it with one click, or pay via the Stripe Hosted
          Invoice link.
        </p>
      </div>

      {state.invoices.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
          No invoices created yet.{" "}
          <Link href="/supplier" className="text-indigo-600 font-semibold underline">
            Create an invoice on the Supplier page
          </Link>{" "}
          first.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.invoices.map((inv) => {
            const buyer = state.buyers.find(
              (b) => b.company.id === inv.buyer_id
            );
            return (
              <Link
                key={inv.id}
                href={`/buyer/${inv.id}`}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-indigo-400 transition flex items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {inv.invoice_number}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                      {inv.status}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">
                    To: <strong>{buyer?.company.name}</strong> (Rating{" "}
                    {buyer?.rating}) ·{" "}
                    <span className="font-mono font-semibold">
                      ${inv.amount.toLocaleString()}
                    </span>{" "}
                    Net-{inv.terms_days}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
