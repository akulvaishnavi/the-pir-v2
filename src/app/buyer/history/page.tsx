"use client";

import React from "react";
import { Award, History } from "lucide-react";
import { useTenor } from "@/components/TenorContext";

export default function BuyerHistoryPage() {
  const { state, loading } = useTenor();

  if (loading || !state) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading payment track record...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-indigo-600" />
          <h1 className="text-lg font-bold text-slate-900">
            Buyer Payment Track Record
          </h1>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Every on-time invoice builds a verified buyer reputation. Strong buyer
          track records automatically unlock lower daily financing rates for
          suppliers.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {state.buyers.map((b) => (
          <div
            key={b.company.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  {b.company.name}
                </div>
                <div className="text-xs text-slate-500">
                  {b.company.country} · {b.invoices_paid} invoices paid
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

            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
              <div>
                <div className="text-slate-500">Avg Days Past Due</div>
                <div className="font-mono font-bold text-slate-900">
                  {b.avg_days_late} days
                </div>
              </div>
              <div>
                <div className="text-slate-500">Paid On Time</div>
                <div className="font-mono font-bold text-slate-900">
                  {b.on_time_pct}%
                </div>
              </div>
            </div>

            <div className="max-h-48 overflow-y-auto border-t border-slate-100 pt-2 space-y-1.5 text-[11px]">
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
          </div>
        ))}
      </div>
    </div>
  );
}
