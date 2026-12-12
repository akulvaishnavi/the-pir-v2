"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useTenor } from "@/components/TenorContext";
import { LATE_PENALTY_DAILY_RATE, round2 } from "@/lib/domain";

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
          <ArrowLeft className="h-3.5 w-3.5" /> Back to My Invoices
        </Link>
      </div>
    );
  }

  const buyer = state.buyers.find((b) => b.company.id === invoice.buyer_id);
  const supplier = state.supplier;
  const financing = state.financings.find((f) => f.invoice_id === invoice.id);
  const isApproved = ["approved", "listed", "financed", "paid"].includes(
    invoice.status
  );
  const overdueDays = Math.max(0, state.clock.current_day - invoice.due_day);
  const isOverdue = invoice.status !== "paid" && overdueDays > 0;
  const latePenalty = financing
    ? round2(financing.late_penalty_accrued)
    : round2(invoice.amount * LATE_PENALTY_DAILY_RATE * overdueDays);
  const totalDueNow = round2(invoice.amount + latePenalty);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link
        href="/buyer"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> My Invoices
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Buyer Accounts Payable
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
            <div className="text-xs text-slate-500">
              {isOverdue ? "Total Due Now (incl. Penalty)" : "Amount Due"}
            </div>
            <div
              className={`text-3xl font-bold font-mono ${
                isOverdue ? "text-rose-700" : "text-slate-900"
              }`}
            >
              ${totalDueNow.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Fixed Term: Due Day {invoice.due_day} (Net-{invoice.terms_days})
            </div>
          </div>
        </div>

        {/* Overdue Penalty Banner if past due_day */}
        {isOverdue && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-3 text-xs text-rose-900">
            <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                Payment Term Missed ({overdueDays} days past Day {invoice.due_day})
              </div>
              <p className="mt-0.5">
                Late payment penalty of{" "}
                <strong>{(LATE_PENALTY_DAILY_RATE * 100).toFixed(2)}%/day</strong>{" "}
                has kicked in (${latePenalty.toFixed(2)} accrued so far). Pay
                now to stop further daily penalties.
              </p>
            </div>
          </div>
        )}

        {/* Step 1: Goods Received Confirmation */}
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
                  ? "Goods Received Confirmed & Payment Term Approved"
                  : "Step 1: Confirm Goods Received & Approve Payment Date"}
              </div>
              <p className="text-xs text-slate-600 max-w-lg">
                {isApproved
                  ? `Confirmed! Your payment term is fixed through Day ${invoice.due_day} ($0 penalty if paid on time; ${(LATE_PENALTY_DAILY_RATE * 100).toFixed(2)}%/day late penalty applies only after Day ${invoice.due_day}).`
                  : `Confirm goods/services were received and approve paying $${invoice.amount.toLocaleString("en-US")} by Day ${invoice.due_day}. Costs $0 if paid on time; ${(LATE_PENALTY_DAILY_RATE * 100).toFixed(2)}%/day penalty applies only if Day ${invoice.due_day} is missed.`}
              </p>
            </div>

            {!isApproved ? (
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void approveInvoice(invoice.id)}
                className="shrink-0 rounded-xl bg-indigo-600 px-5 py-3 text-xs font-bold text-white shadow hover:bg-indigo-700 disabled:opacity-40 transition"
              >
                Confirm Goods Received
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 tag bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800 shrink-0">
                <CheckCircle2 className="h-4 w-4" /> Confirmed
              </span>
            )}
          </div>
        </div>

        {/* Step 2: Instant Settlement */}
        <div className="rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CreditCard className="h-4 w-4 text-slate-700" />
              Step 2: Instant Invoice Settlement (Stripe)
            </div>
            <span className="text-xs font-semibold text-slate-600">
              Status:{" "}
              {invoice.status === "paid"
                ? "Paid"
                : isOverdue
                  ? "Overdue"
                  : invoice.status === "open"
                    ? "Awaiting Confirmation"
                    : "Ready to Pay"}
            </span>
          </div>

          {invoice.status === "paid" ? (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900">
              <span className="font-semibold">
                Paid in full! Stripe settled the invoice and stopped all daily
                meters automatically.
              </span>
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
                    Pay Instantly on Stripe
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <span className="text-xs text-slate-500">
                    Online checkout unavailable in local mode.
                  </span>
                )}

                <button
                  type="button"
                  disabled={
                    Boolean(busy) ||
                    (!state.stripe.configured && invoice.status === "open")
                  }
                  title={
                    invoice.status === "open"
                      ? "Available after you confirm receipt in step 1"
                      : undefined
                  }
                  onClick={() =>
                    void syncInvoice(invoice.id, !state.stripe.configured)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {state.stripe.configured
                    ? "Refresh Payment Status"
                    : "Simulate Instant Payment"}
                </button>
              </div>
              {invoice.status === "open" && (
                <p className="text-xs text-slate-500">
                  Confirm you received the goods or services in step 1 to unlock payment.
                </p>
              )}

              {invoice.hosted_url && (
                <p className="text-xs text-slate-500">
                  Test card:{" "}
                  <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">
                    4242 4242 4242 4242
                  </code>{" "}
                  (any future expiry &amp; CVC). Paying early stops your
                  supplier&apos;s daily fees on the exact day paid.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
