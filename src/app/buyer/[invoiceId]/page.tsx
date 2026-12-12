"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useTenor } from "@/components/TenorContext";

export default function BuyerInvoiceApprovalPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-sm text-slate-500">
          Loading invoice details...
        </div>
      }
    >
      <BuyerInvoiceApprovalInner />
    </Suspense>
  );
}

function BuyerInvoiceApprovalInner() {
  const params = useParams<{ invoiceId: string }>();
  const invoiceId = params.invoiceId;
  const { state, loading, busy, approveInvoice, syncInvoice } = useTenor();

  if (loading || !state) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">
        Loading invoice details...
      </div>
    );
  }

  const invoice = state.invoices.find((i) => i.id === invoiceId);
  if (!invoice) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-slate-800">
          Invoice not found (or demo was reset).
        </p>
        <Link
          href="/buyer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to All Invoices
        </Link>
      </div>
    );
  }

  const buyer = state.buyers.find((b) => b.company.id === invoice.buyer_id);
  const supplier = state.supplier;
  const isApproved = ["approved", "listed", "financed", "paid"].includes(
    invoice.status
  );

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link
        href="/buyer"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All Buyer Invoices
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Invoice Summary
            </div>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              {invoice.invoice_number}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              From <strong>{supplier?.name ?? "Kraków Dev Studio"}</strong> to{" "}
              <strong>{buyer?.company.name}</strong> ({buyer?.company.email})
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500">Amount Due</div>
            <div className="text-3xl font-bold font-mono text-slate-900">
              ${invoice.amount.toLocaleString()}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Due Day {invoice.due_day} ({invoice.terms_days}-day terms)
            </div>
          </div>
        </div>

        {/* One-Click Buyer Approval Box */}
        <div
          className={`rounded-xl border p-5 ${
            isApproved
              ? "border-emerald-200 bg-emerald-50/60"
              : "border-indigo-200 bg-indigo-50/50"
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <ShieldCheck
                  className={`h-5 w-5 ${
                    isApproved ? "text-emerald-600" : "text-indigo-600"
                  }`}
                />
                {isApproved
                  ? "Invoice Approved & Confirmed"
                  : "Step 1: Confirm & Approve Invoice"}
              </div>
              <p className="text-xs text-slate-600 max-w-lg">
                {isApproved
                  ? `Approved! Your due date remains Day ${invoice.due_day}, and ${supplier?.name ?? "your supplier"} can now receive early cash based on ${buyer?.company.name}'s payment track record.`
                  : `Click Approve to confirm you received the goods/services and will pay $${invoice.amount.toLocaleString()} on Day ${invoice.due_day}. Costs $0 and keeps your ${invoice.terms_days}-day terms.`}
              </p>
            </div>

            {!isApproved ? (
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void approveInvoice(invoice.id)}
                className="shrink-0 rounded-xl bg-indigo-600 px-5 py-3 text-xs font-bold text-white shadow hover:bg-indigo-700 disabled:opacity-40 transition"
              >
                Approve Invoice ($0 Cost)
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800 shrink-0">
                <CheckCircle2 className="h-4 w-4" /> Approved
              </span>
            )}
          </div>
        </div>

        {/* Payment Action */}
        <div className="rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CreditCard className="h-4 w-4 text-slate-700" />
              Step 2: Pay Invoice on Due Date
            </div>
            <span className="text-xs font-semibold text-slate-600">
              Status:{" "}
              {invoice.status === "paid"
                ? "Paid"
                : invoice.status === "open"
                  ? "Awaiting Approval"
                  : "Ready to Pay"}
            </span>
          </div>

          {invoice.status === "paid" ? (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900 flex items-center justify-between">
              <span className="font-semibold">
                Payment received! Your supplier&apos;s statement has been
                updated automatically.
              </span>
              <Link href="/ledger" className="font-bold underline">
                View Breakdown →
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                {invoice.hosted_url ? (
                  <a
                    href={invoice.hosted_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition"
                  >
                    Pay Online (Hosted Checkout)
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <span className="text-xs text-slate-500">
                    Online payment link unavailable in local demo mode.
                  </span>
                )}

                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    void syncInvoice(invoice.id, !state.stripe.configured)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40 transition"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {state.stripe.configured
                    ? "I Completed Payment — Refresh Status"
                    : "Simulate Payment"}
                </button>
              </div>

              {invoice.hosted_url && (
                <p className="text-xs text-slate-500">
                  Demo test card:{" "}
                  <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">
                    4242 4242 4242 4242
                  </code>{" "}
                  (any future expiry &amp; 3-digit CVC). Once paid, fees stop
                  automatically and everyone gets settled.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
