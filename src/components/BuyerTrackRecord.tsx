"use client";

import React, { useState } from "react";
import type { BuyerProfile, Invoice } from "@/lib/types";

const ratingTone: Record<string, string> = {
  A: "text-emerald-700",
  B: "text-amber-700",
  C: "text-rose-700",
};
const barTone: Record<string, string> = {
  A: "bg-emerald-300",
  B: "bg-amber-300",
  C: "bg-rose-300",
};

/**
 * Verified buyer payment history. Shown to suppliers (to vet buyers) and to
 * lenders (who price each receivable on the buyer's record).
 */
export function BuyerTrackRecord({
  buyers,
  invoices,
  title,
  description,
  showExposure = false,
}: {
  buyers: BuyerProfile[];
  invoices?: Invoice[];
  title: string;
  description: string;
  showExposure?: boolean;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <section id="buyer-track-record" className="space-y-3">
      <div>
        <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>
        <p className="text-[13px] text-slate-500">{description}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {buyers.map((b) => {
          const isOpen = expanded === b.company.id;
          const live = (invoices ?? []).filter(
            (i) => i.buyer_id === b.company.id && i.status !== "paid"
          );
          const exposure = live.reduce((acc, i) => acc + i.amount, 0);
          return (
            <div
              key={b.company.id}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {b.company.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {b.company.country} · {b.invoices_paid} invoices paid
                  </div>
                </div>
                <span className={`tag ${ratingTone[b.rating] ?? "text-slate-600"}`}>
                  Score {b.rating}
                </span>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Paid on time</span>
                  <span className="font-semibold text-slate-800">{b.on_time_pct}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-slate-100">
                  <div
                    className={`h-full ${barTone[b.rating] ?? "bg-slate-300"}`}
                    style={{ width: `${Math.max(2, Math.min(100, b.on_time_pct))}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between text-xs text-slate-500">
                  <span>Average delay</span>
                  <span className="font-semibold text-slate-800">
                    {b.avg_days_late} days
                  </span>
                </div>
                {showExposure && (
                  <div className="mt-1 flex justify-between text-xs text-slate-500">
                    <span>Open invoices</span>
                    <span className="font-semibold text-slate-800">
                      {live.length === 0
                        ? "None"
                        : `${live.length} · $${exposure.toLocaleString("en-US")}`}
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setExpanded(isOpen ? null : b.company.id)}
                aria-expanded={isOpen}
                className="text-xs font-medium text-indigo-700 hover:underline"
              >
                {isOpen ? "Hide payment history" : `Show ${b.history.length} past payments`}
              </button>

              {isOpen && (
                <div className="max-h-44 overflow-y-auto border-t border-slate-100 pt-2 space-y-1 text-xs">
                  {b.history.map((h) => (
                    <div key={h.id} className="flex justify-between text-slate-600">
                      <span>{h.invoice_ref}</span>
                      <span>${h.amount.toLocaleString("en-US")}</span>
                      <span
                        className={
                          h.days_late <= 3
                            ? "text-emerald-700"
                            : h.days_late <= 15
                              ? "text-amber-700"
                              : "text-rose-700"
                        }
                      >
                        {h.days_late === 0 ? "On time" : `${h.days_late}d late`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
