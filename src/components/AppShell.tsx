"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RefreshCw, RotateCcw, X } from "lucide-react";
import { useTenor } from "./TenorContext";

function PirLogo() {
  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-indigo-200 text-indigo-900"
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none">
        <path
          d="M7 20V4h6.2a4.8 4.8 0 0 1 0 9.6H7"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

type NavItem = { href: string; label: string; active: boolean; done?: boolean };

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

  const roles: NavItem[] = [
    {
      href: state?.onboarded ? "/supplier" : "/",
      label: "Supplier",
      active: isSupplierSection,
    },
    { href: "/buyer", label: "Buyer", active: isBuyerSection },
    { href: "/financier", label: "Lender", active: isLenderSection },
  ];

  const supplierSteps: NavItem[] = [
    { href: "/", label: "Setup", active: pathname === "/", done: Boolean(state?.onboarded) },
    { href: "/supplier", label: "Invoices", active: pathname.startsWith("/supplier") },
    { href: "/exchange", label: "Lender offers", active: pathname.startsWith("/exchange") },
    { href: "/ledger", label: "Statements", active: pathname.startsWith("/ledger") },
  ];

  const buyerSteps: NavItem[] = [
    { href: "/buyer", label: "Invoices", active: pathname === "/buyer" },
    {
      href: latestInvoice ? `/buyer/${latestInvoice.id}` : "/buyer",
      label: latestInvoice ? `Approve & pay · ${latestInvoice.invoice_number}` : "Approve & pay",
      active: pathname.startsWith("/buyer/") && !pathname.startsWith("/buyer/history"),
    },
  ];

  const lenderSteps: NavItem[] = [
    { href: "/financier", label: "Portfolio & buyer records", active: isLenderSection },
  ];

  const subNav = isBuyerSection ? buyerSteps : isLenderSection ? lenderSteps : supplierSteps;

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          {/* One fixed-height row: brand · roles · demo controls */}
          <div className="flex h-14 items-center gap-3 sm:gap-6">
            <Link href="/" className="flex items-center gap-2.5 shrink-0">
              <PirLogo />
              <span className="hidden sm:inline text-[15px] font-semibold tracking-tight text-slate-900">
                The Pir
              </span>
            </Link>

            <nav aria-label="Role" className="flex h-full shrink-0 items-stretch">
              {roles.map((r) => (
                <Link
                  key={r.label}
                  href={r.href}
                  aria-current={r.active ? "page" : undefined}
                  className={`relative flex items-center px-2 sm:px-3 text-sm transition-colors ${
                    r.active
                      ? "text-slate-900 font-semibold after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:rounded-t after:bg-indigo-500"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {r.label}
                </Link>
              ))}
            </nav>

            <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3 whitespace-nowrap text-xs text-slate-600">
              <span className="hidden xl:inline text-slate-500">
                {stripe?.configured
                  ? stripe.provisioned
                    ? "Stripe billing connected"
                    : null
                  : "Demo mode"}
              </span>
              {stripe?.configured && !stripe.provisioned && (
                <button
                  type="button"
                  onClick={() => void provisionStripe()}
                  disabled={Boolean(busy)}
                  className="font-semibold text-amber-700 hover:text-amber-800 disabled:opacity-50"
                >
                  Activate billing
                </button>
              )}

              <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50">
                <span className="px-2.5 py-1.5 text-slate-700">
                  <span className="font-semibold text-slate-900">Day {currentDay}</span>
                  <span className="hidden lg:inline">
                    <span className="mx-2 text-slate-300">·</span>
                    1 USD = {(state?.currentSpotRate ?? 4.02).toFixed(2)} PLN
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void advanceDays(1)}
                  disabled={Boolean(busy) || currentDay >= 90}
                  className="border-l border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-white disabled:opacity-40"
                >
                  +1d
                </button>
                <button
                  type="button"
                  onClick={() => void advanceDays(10)}
                  disabled={Boolean(busy) || currentDay >= 90}
                  className="border-l border-slate-200 px-2.5 py-1.5 font-medium text-indigo-800 hover:bg-white disabled:opacity-40"
                >
                  +10d
                </button>
              </div>

              <button
                type="button"
                onClick={() => void refresh()}
                disabled={Boolean(busy)}
                title="Refresh"
                aria-label="Refresh"
                className="p-1.5 text-slate-500 hover:text-slate-800 disabled:opacity-40"
              >
                <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
              </button>
              <button
                type="button"
                onClick={() => void resetDemo(false)}
                disabled={Boolean(busy)}
                title="Reset demo"
                className="inline-flex items-center gap-1 p-1.5 text-slate-500 hover:text-rose-700 disabled:opacity-40"
              >
                <RotateCcw className="h-4 w-4" />
                <span className="hidden xl:inline">Reset</span>
              </button>
            </div>
          </div>
        </div>

        {/* Section tabs: plain text with an underline for the current page */}
        <div className="border-t border-slate-100">
          <nav
            aria-label="Section"
            className="mx-auto max-w-7xl px-4 sm:px-6 flex h-10 items-stretch gap-5 overflow-x-auto"
          >
            {subNav.map((s, i) => (
              <Link
                key={s.label}
                href={s.href}
                aria-current={s.active ? "page" : undefined}
                className={`relative flex items-center gap-1.5 whitespace-nowrap text-[13px] transition-colors ${
                  s.active
                    ? "text-slate-900 font-medium after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-slate-800"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {isSupplierSection && (
                  <span className={`text-[11px] ${s.done ? "text-emerald-600" : "text-slate-400"}`}>
                    {s.done ? "✓" : i + 1}
                  </span>
                )}
                {s.label}
              </Link>
            ))}
          </nav>
        </div>

        {busy && (
          <div className="h-[2px] w-full overflow-hidden bg-indigo-100" role="status" aria-label={busy}>
            <div className="h-full w-1/3 animate-pulse bg-indigo-400" />
          </div>
        )}
      </header>

      {busy && (
        <div className="mx-auto max-w-7xl w-full px-4 sm:px-6 pt-3 text-xs text-slate-500">
          {busy}
        </div>
      )}

      {toast && (
        <div className="mx-auto max-w-7xl w-full px-4 sm:px-6 pt-3">
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-lg border-l-[3px] bg-white px-4 py-2.5 text-[13px] shadow-sm ${
              toast.kind === "success"
                ? "border-emerald-400 text-emerald-800"
                : toast.kind === "error"
                  ? "border-rose-400 text-rose-800"
                  : "border-sky-400 text-sky-800"
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={clearToast}
              aria-label="Dismiss"
              className="rounded p-0.5 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-6">
        {children}
      </main>
    </div>
  );
}
