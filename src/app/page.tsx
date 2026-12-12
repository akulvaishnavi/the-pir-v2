"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  ExternalLink,
  Play,
  ShieldAlert,
  Sparkles,
  Zap,
} from "lucide-react";
import { useTenor } from "@/components/TenorContext";
import { computeFxMarkToMarket } from "@/lib/domain";

export default function DemoOverviewPage() {
  const {
    state,
    loading,
    busy,
    provisionStripe,
    createInvoice,
    approveInvoice,
    acceptBid,
    advanceDays,
    syncInvoice,
    resetDemo,
  } = useTenor();

  if (loading || !state) {
    return (
      <div className="py-20 text-center text-sm text-slate-500">
        Loading Tenor workspace...
      </div>
    );
  }

  const latestInvoice = state.invoices[0] ?? null;
  const activeFinancing =
    state.financings.find((f) => f.invoice_id === latestInvoice?.id) ?? null;
  const activeCover =
    state.fxCovers.find((c) => c.invoice_id === latestInvoice?.id) ?? null;
  const invoiceBids = latestInvoice
    ? state.bids.filter((b) => b.invoice_id === latestInvoice.id)
    : [];
  const bestBid = invoiceBids[0] ?? null;

  const hasInvoice = state.invoices.length > 0;
  const isApproved =
    latestInvoice &&
    ["approved", "listed", "financed", "paid"].includes(latestInvoice.status);
  const isFinanced =
    latestInvoice && ["financed", "paid"].includes(latestInvoice.status);
  const hasMeterTicks = state.meterLogs.length > 0;
  const isPaid = latestInvoice?.status === "paid";

  const fxMtm = activeCover
    ? computeFxMarkToMarket(activeCover, state.currentSpotRate)
    : null;

  const steps = [
    {
      num: 1,
      title: "Supplier creates $20,000 USD Net-60 invoice",
      detail:
        "Kraków Dev Studio invoices Acme Retail Inc. via Stripe Invoicing (hosted payment link generated).",
      done: Boolean(hasInvoice),
      actionLabel: "Create $20k Acme Invoice",
      onAction: () =>
        void createInvoice({
          buyerId: "buy_acme",
          amount: 20000,
          termsDays: 60,
          description: "Q4 Backend & Payments Architecture (Net-60)",
        }),
      href: "/supplier",
    },
    {
      num: 2,
      title: "Buyer clicks One-Click Approve",
      detail:
        "Acme AP confirms goods received & commitment to pay. Shifts credit risk from SMB seller to A-rated buyer.",
      done: Boolean(isApproved),
      actionLabel: latestInvoice ? "Approve as Acme AP" : "Needs Step 1",
      onAction: latestInvoice
        ? () => void approveInvoice(latestInvoice.id)
        : undefined,
      href: latestInvoice ? `/buyer/${latestInvoice.id}` : "/buyer",
    },
    {
      num: 3,
      title: "Exchange ranks 3 simulated financier bids",
      detail:
        "Harbour Credit, Meridian Capital, and Atlas Bank price the invoice off Acme's A-rating (~2.5 avg days late).",
      done: invoiceBids.length > 0,
      actionLabel: "View Exchange Bids",
      href: "/exchange",
    },
    {
      num: 4,
      title: "Supplier accepts best bid (90%) + toggles FX Cover",
      detail:
        "Receives $18,000 Day-1 cash, locks USD/PLN rate, and arms both Stripe Billing Meters.",
      done: Boolean(isFinanced),
      actionLabel: bestBid ? "Accept Best Bid + FX Lock" : "Needs Step 2",
      onAction:
        latestInvoice && bestBid && !isFinanced
          ? () =>
              void acceptBid({
                invoiceId: latestInvoice.id,
                bidId: bestBid.id,
                enableFxCover: true,
              })
          : undefined,
      href: "/supplier",
    },
    {
      num: 5,
      title: "Advance simulated clock (+10 days)",
      detail:
        "Emits real Stripe meter events daily, burns $500 plan credits, and replays USD/PLN strengthening.",
      done: hasMeterTicks,
      actionLabel: "Advance +10 Days",
      onAction: isFinanced ? () => void advanceDays(10) : undefined,
      href: "/supplier",
    },
    {
      num: 6,
      title: "Buyer pays Stripe Hosted Invoice (test card 4242...)",
      detail:
        "Real invoice.paid webhook stops meters, repays financier principal + interest, and releases supplier remainder.",
      done: Boolean(isPaid),
      actionLabel: latestInvoice?.hosted_url
        ? "Check Stripe Payment"
        : isFinanced && !state.stripe.configured
          ? "Simulate Local Settlement"
          : "Open Buyer Portal",
      onAction:
        latestInvoice && !isPaid && isFinanced
          ? () =>
              void syncInvoice(
                latestInvoice.id,
                !state.stripe.configured
              )
          : undefined,
      href: latestInvoice ? `/buyer/${latestInvoice.id}` : "/buyer",
    },
    {
      num: 7,
      title: "Audit balanced double-entry Ledger & Meter Log",
      detail:
        "Every dollar of the $20,000 repayment reconciles to the cent alongside realized PLN FX protection.",
      done: state.ledger.length > 1 && Boolean(isPaid),
      actionLabel: "Open Ledger",
      href: "/ledger",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-900 p-6 text-white shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/20 border border-indigo-400/30 px-3 py-1 text-xs font-semibold text-indigo-200">
              <Sparkles className="h-3.5 w-3.5" />
              Stripe × The Product Folks · Usage-Based Track
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Every risk on an unpaid invoice, priced by the day.
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              An SMB in Poland bills a US buyer $20,000 Net-60. Buyer approval
              flips credit risk from seller to buyer, lenders bid daily rates,
              and Stripe Billing Meters price cash + USD/PLN FX protection per
              day until <code className="text-indigo-300">invoice.paid</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {state.stripe.configured && !state.stripe.provisioned && (
              <button
                type="button"
                onClick={() => void provisionStripe()}
                disabled={Boolean(busy)}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300 transition shadow"
              >
                <Zap className="h-4 w-4" />
                Provision Stripe Test Objects
              </button>
            )}
            <Link
              href="/supplier"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-400 transition shadow"
            >
              <Play className="h-4 w-4" />
              Open Supplier Workspace
            </Link>
            <button
              type="button"
              onClick={() => void resetDemo(true)}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800/80 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition"
            >
              Load Sample Approved Invoice
            </button>
          </div>
        </div>

        {/* Live Telemetry Row */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5 border-t border-white/10">
          <div className="rounded-xl bg-white/5 px-4 py-3">
            <div className="text-[11px] text-slate-400">Sim Clock</div>
            <div className="text-lg font-bold font-mono">
              Day {state.clock.current_day}
            </div>
          </div>
          <div className="rounded-xl bg-white/5 px-4 py-3">
            <div className="text-[11px] text-slate-400">Spot USD/PLN</div>
            <div className="text-lg font-bold font-mono text-emerald-300">
              {state.currentSpotRate.toFixed(4)}
            </div>
          </div>
          <div className="rounded-xl bg-white/5 px-4 py-3">
            <div className="text-[11px] text-slate-400">Plan Credits Left</div>
            <div className="text-lg font-bold font-mono">
              ${state.clock.credit_balance_usd.toFixed(2)}
            </div>
          </div>
          <div className="rounded-xl bg-white/5 px-4 py-3">
            <div className="text-[11px] text-slate-400">
              {fxMtm ? "FX Cover Saved" : "Meter Events Sent"}
            </div>
            <div className="text-lg font-bold font-mono text-indigo-300">
              {fxMtm
                ? `PLN ${fxMtm.savedPln.toLocaleString()}`
                : state.meterLogs.length}
            </div>
          </div>
        </div>
      </div>

      {/* Stripe Live Infrastructure Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                3-Minute Stage Demo Checklist
              </h2>
              <p className="text-xs text-slate-500">
                Run step-by-step across personas or trigger each action directly
                below.
              </p>
            </div>
            {latestInvoice?.hosted_url && (
              <a
                href={latestInvoice.hosted_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Open Stripe Hosted Invoice
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          <div className="space-y-2.5">
            {steps.map((s) => (
              <div
                key={s.num}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                  s.done
                    ? "border-emerald-200 bg-emerald-50/40"
                    : "border-slate-200 bg-slate-50/40"
                }`}
              >
                <div className="flex items-start gap-3">
                  {s.done ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="h-5 w-5 text-slate-300 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Step {s.num}: {s.title}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">{s.detail}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {s.onAction && !s.done && (
                    <button
                      type="button"
                      onClick={s.onAction}
                      disabled={Boolean(busy)}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                    >
                      {s.actionLabel}
                    </button>
                  )}
                  <Link
                    href={s.href}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    View
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Stripe Architecture Inspector */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              Stripe Test-Mode Objects
            </h3>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">API Key</dt>
                <dd className="font-mono font-semibold text-slate-800">
                  {state.stripe.configured ? "sk_test_••••" : "Not set"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Webhook Secret</dt>
                <dd className="font-mono text-slate-800">
                  {state.stripe.webhookSecretConfigured
                    ? "whsec_••••"
                    : "Not set (use Sync)"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Supplier Customer</dt>
                <dd className="font-mono text-slate-800 truncate max-w-[160px]">
                  {state.stripe.supplierCustomerId ?? "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Financing Meter</dt>
                <dd className="font-mono text-slate-800 truncate max-w-[160px]">
                  {state.stripe.financingMeterId ?? "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">FX Cover Meter</dt>
                <dd className="font-mono text-slate-800 truncate max-w-[160px]">
                  {state.stripe.fxMeterId ?? "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Subscription</dt>
                <dd className="font-mono text-slate-800 truncate max-w-[160px]">
                  {state.stripe.subscriptionId ?? "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Credit Grant</dt>
                <dd className="font-mono text-slate-800 truncate max-w-[160px]">
                  {state.stripe.creditGrantId ?? "Local $500 tracked"}
                </dd>
              </div>
            </dl>

            {!state.stripe.configured && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  Add <code className="font-mono">STRIPE_SECRET_KEY</code> in{" "}
                  <code className="font-mono">.env.local</code> to switch on
                  real Stripe Invoices, Billing Meters, and Hosted Payment
                  Links.
                </div>
              </div>
            )}
          </div>

          {activeFinancing && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs space-y-1.5">
              <div className="font-bold text-indigo-950">
                Active Financing Snapshot
              </div>
              <div className="flex justify-between">
                <span className="text-indigo-800">Principal Advanced</span>
                <span className="font-mono font-bold">
                  ${activeFinancing.principal.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-indigo-800">Accrued Financing</span>
                <span className="font-mono font-semibold">
                  $
                  {(
                    activeFinancing.accrued_interest +
                    activeFinancing.accrued_platform_fee
                  ).toFixed(2)}
                </span>
              </div>
              {activeCover && (
                <div className="flex justify-between">
                  <span className="text-indigo-800">FX Cover Accrued</span>
                  <span className="font-mono font-semibold">
                    ${activeCover.accrued_premium_usd.toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
