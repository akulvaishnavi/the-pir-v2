"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArrowRightLeft,
  BookOpen,
  Building2,
  Clock,
  FastForward,
  Landmark,
  Layers,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useTenor } from "./TenorContext";

const NAV_ITEMS = [
  { href: "/", label: "Demo Script", icon: Sparkles },
  { href: "/supplier", label: "Supplier", icon: Building2 },
  { href: "/buyer", label: "Buyer Portal", icon: ShieldCheck },
  { href: "/exchange", label: "Exchange", icon: ArrowRightLeft },
  { href: "/financier", label: "Financier", icon: Landmark },
  { href: "/ledger", label: "Ledger & Meters", icon: BookOpen },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    state,
    busy,
    toast,
    clearToast,
    advanceDays,
    resetDemo,
    provisionStripe,
    refresh,
  } = useTenor();

  const currentDay = state?.clock.current_day ?? 0;
  const stripe = state?.stripe;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            {/* Brand */}
            <div className="flex items-center gap-3">
              <Link href="/" className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white font-bold shadow-sm">
                  <Layers className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold tracking-tight text-slate-900">
                      Tenor
                    </span>
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 border border-indigo-200">
                      Usage-Based Track
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 hidden sm:block">
                    Every risk on an unpaid invoice, priced by the day
                  </p>
                </div>
              </Link>
            </div>

            {/* Global Simulation Clock & Stripe Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Stripe Status Badge */}
              {stripe?.configured ? (
                stripe.provisioned ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Stripe Test Live
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void provisionStripe()}
                    disabled={Boolean(busy)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-300 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    Provision Stripe Objects
                  </button>
                )
              ) : (
                <span
                  title="Add STRIPE_SECRET_KEY in .env.local to make live Stripe test-mode calls"
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 border border-slate-200"
                >
                  <span className="h-2 w-2 rounded-full bg-slate-400" />
                  Local Mode (No Stripe Key)
                </span>
              )}

              {/* Sim Clock Pill */}
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                <div className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-800">
                  <Clock className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Day {currentDay}</span>
                  <span className="text-slate-400 font-normal">|</span>
                  <span className="font-mono text-indigo-700">
                    {(state?.currentSpotRate ?? 4.02).toFixed(4)} PLN/$
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void advanceDays(1)}
                  disabled={Boolean(busy) || currentDay >= 90}
                  className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 disabled:opacity-40 transition"
                >
                  +1d
                </button>
                <button
                  type="button"
                  onClick={() => void advanceDays(10)}
                  disabled={Boolean(busy) || currentDay >= 90}
                  className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40 transition"
                >
                  <FastForward className="h-3 w-3" />
                  +10d
                </button>
              </div>

              <button
                type="button"
                onClick={() => void refresh()}
                disabled={Boolean(busy)}
                title="Refresh state"
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              >
                <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
              </button>

              <button
                type="button"
                onClick={() => void resetDemo(false)}
                disabled={Boolean(busy)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-40 transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-1 overflow-x-auto pb-2 -mb-px">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Transparency Strip (PRD Section 14) */}
        <div className="border-t border-slate-100 bg-slate-50/90 px-4 py-1 text-[11px] text-slate-500">
          <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-slate-700">Real Stripe:</span>{" "}
              Customers, Invoices &amp; Hosted Pay, Billing Meters, Subscriptions,
              Webhooks{stripe?.creditGrantId ? ", Credit Grants" : ""}
              {stripe?.connectEnabled ? ", Connect" : ""}
            </div>
            <div>
              <span className="font-semibold text-slate-700">Simulated:</span>{" "}
              Financier Bids, Buyer Credit History, 90d USD/PLN FX Path, Sim
              Clock ·{" "}
              <span className="font-mono text-slate-600">
                DB: {stripe?.dbBackend ?? "sqlite"}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Busy / Toast Banners */}
      {busy && (
        <div className="bg-indigo-600 text-white text-xs font-medium py-1.5 px-4 text-center">
          {busy}
        </div>
      )}

      {toast && (
        <div className="mx-auto max-w-7xl w-full px-4 sm:px-6 pt-3">
          <div
            className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-sm ${
              toast.kind === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : toast.kind === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-900"
                  : "bg-sky-50 border-sky-200 text-sky-900"
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={clearToast}
              className="rounded p-0.5 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-6">
        {children}
      </main>
    </div>
  );
}
