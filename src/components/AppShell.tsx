"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRightLeft,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  FastForward,
  FileText,
  Landmark,
  Layers,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { useTenor } from "./TenorContext";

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
  const latestInvoice = state?.invoices[0] ?? null;

  const isBuyerSection = pathname.startsWith("/buyer");
  const isLenderSection = pathname.startsWith("/financier");
  const isSupplierSection = !isBuyerSection && !isLenderSection;

  const supplierSubMenu = [
    {
      href: "/",
      label: state?.onboarded ? "1. Business Setup ✓" : "1. Business Setup",
      icon: UserCheck,
      active: pathname === "/",
    },
    {
      href: "/supplier",
      label: "2. Invoices & Buyer Track Record",
      icon: FileText,
      active: pathname.startsWith("/supplier"),
    },
    {
      href: "/exchange",
      label: "3. Compare Lender Offers",
      icon: ArrowRightLeft,
      active: pathname.startsWith("/exchange"),
    },
    {
      href: "/ledger",
      label: "4. Statements & Breakdown",
      icon: BookOpen,
      active: pathname.startsWith("/ledger"),
    },
  ];

  const buyerSubMenu = [
    {
      href: "/buyer",
      label: "My Invoices",
      icon: FileText,
      active: pathname === "/buyer",
    },
    {
      href: latestInvoice ? `/buyer/${latestInvoice.id}` : "/buyer",
      label: latestInvoice
        ? `Approve & Pay (${latestInvoice.invoice_number})`
        : "Approve & Pay",
      icon: CheckCircle2,
      active:
        pathname.startsWith("/buyer/") && !pathname.startsWith("/buyer/history"),
    },
  ];

  const activeSubMenu = isBuyerSection
    ? buyerSubMenu
    : isLenderSection
      ? [
          {
            href: "/financier",
            label: "Funding Wallets & Active Loans",
            icon: Landmark,
            active: pathname.startsWith("/financier"),
          },
        ]
      : supplierSubMenu;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            {/* Brand */}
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
                    Cross-Border Invoices
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 hidden sm:block">
                  Get paid on day 1 · Lock your exchange rate · Pay only for
                  days used
                </p>
              </div>
            </Link>

            {/* Day Simulator & Billing Status */}
            <div className="flex flex-wrap items-center gap-2">
              {stripe?.configured ? (
                stripe.provisioned ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Billing Connected
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void provisionStripe()}
                    disabled={Boolean(busy)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-300 hover:bg-amber-100 disabled:opacity-50"
                  >
                    Activate Billing
                  </button>
                )
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 border border-slate-200">
                  Demo Mode
                </span>
              )}

              {/* Day Stepper */}
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                <div className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-800">
                  <Clock className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Day {currentDay}</span>
                  <span className="text-slate-300">|</span>
                  <span className="font-mono text-indigo-700">
                    1 USD = {(state?.currentSpotRate ?? 4.02).toFixed(2)} PLN
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void advanceDays(1)}
                  disabled={Boolean(busy) || currentDay >= 90}
                  className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 disabled:opacity-40 transition"
                >
                  +1 day
                </button>
                <button
                  type="button"
                  onClick={() => void advanceDays(10)}
                  disabled={Boolean(busy) || currentDay >= 90}
                  className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40 transition"
                >
                  <FastForward className="h-3 w-3" />
                  +10 days
                </button>
              </div>

              <button
                type="button"
                onClick={() => void refresh()}
                disabled={Boolean(busy)}
                title="Refresh"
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

          {/* Primary Role Portals (Demo Switcher — separate in production) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                Portal:
              </span>
              <Link
                href={state?.onboarded ? "/supplier" : "/"}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  isSupplierSection
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Building2 className="h-3.5 w-3.5" />
                Supplier
              </Link>
              <Link
                href="/buyer"
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  isBuyerSection
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Buyer
              </Link>
              <Link
                href="/financier"
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  isLenderSection
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Landmark className="h-3.5 w-3.5" />
                Lenders
              </Link>
            </div>
            <span className="text-[11px] text-slate-400 hidden md:inline">
              Demo switcher — each role sees only their own isolated portal in production
            </span>
          </div>
        </div>

        {/* Sub-Menu Strip directly below Buyer / Supplier / Lender tabs */}
        <div className="border-t border-slate-100 bg-slate-50/90">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 flex items-center gap-1 overflow-x-auto py-1.5">
            {activeSubMenu.map((sub) => {
              const Icon = sub.icon;
              return (
                <Link
                  key={sub.label}
                  href={sub.href}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold transition ${
                    sub.active
                      ? "bg-white text-indigo-700 border border-indigo-200 shadow-xs"
                      : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {sub.label}
                </Link>
              );
            })}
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
