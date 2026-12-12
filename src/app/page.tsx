"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useTenor } from "@/components/TenorContext";

export default function SupplierOnboardingEntryPage() {
  const router = useRouter();
  const { state, loading, busy, onboardSupplier } = useTenor();

  const [draft, setDraft] = useState<{
    name?: string;
    country?: string;
    homeCurrency?: string;
    email?: string;
  }>({});

  const name = draft.name ?? state?.supplier?.name ?? "Kraków Dev Studio";
  const country = draft.country ?? state?.supplier?.country ?? "PL";
  const homeCurrency =
    draft.homeCurrency ?? state?.supplier?.home_currency ?? "PLN";
  const email = draft.email ?? state?.supplier?.email ?? "finance@krakowdev.pl";

  if (loading || !state) {
    return (
      <div className="py-20 text-center text-sm text-slate-500">
        Loading your workspace...
      </div>
    );
  }

  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onboardSupplier({ name, country, homeCurrency, email });
    if (ok) {
      router.push("/supplier");
    }
  };

  const journeySteps = [
    {
      step: "1",
      title: "Onboard Business",
      desc: "Set your company & home payout currency",
      done: state.onboarded,
      active: true,
    },
    {
      step: "2",
      title: "Send Invoice",
      desc: "Create a Net-30 to Net-90 invoice link",
      done: state.invoices.length > 0,
      active: false,
    },
    {
      step: "3",
      title: "Buyer Approves",
      desc: "One click unlocks competitive lender offers",
      done: state.invoices.some((i) =>
        ["approved", "listed", "financed", "paid"].includes(i.status)
      ),
      active: false,
    },
    {
      step: "4",
      title: "Cash Early + Rate Lock",
      desc: "Get ~90% today, pay only per day used",
      done: state.invoices.some((i) => ["financed", "paid"].includes(i.status)),
      active: false,
    },
  ];

  return (
    <div className="space-y-6">
      {/* End-to-End Journey Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              Welcome to Tenor — Invoice Billing &amp; Instant Working Capital
            </h1>
            <p className="text-xs text-slate-500">
              Turn 60-day cross-border invoices into day-1 cash in your local
              currency, with zero lock-in contracts.
            </p>
          </div>
          {state.onboarded && (
            <Link
              href="/supplier"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition"
            >
              Go to Send &amp; Manage Invoices
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {journeySteps.map((item) => (
            <div
              key={item.step}
              className={`rounded-xl border p-3.5 transition ${
                item.done
                  ? "border-emerald-200 bg-emerald-50/60"
                  : item.active
                    ? "border-indigo-300 bg-indigo-50/50"
                    : "border-slate-200 bg-slate-50/50"
              }`}
            >
              <div className="flex items-center gap-2">
                {item.done ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                      item.active
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {item.step}
                  </span>
                )}
                <span className="text-xs font-bold text-slate-900">
                  {item.title}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Supplier Onboarding Form + Benefits */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={(e) => void handleOnboard(e)}
          className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Step 1: Onboard Your Business for Invoice Billing
                </h2>
                <p className="text-xs text-slate-500">
                  Set up your billing profile and local currency preferences.
                </p>
              </div>
            </div>
            {state.onboarded && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" /> Onboarded
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Business Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder="e.g. Kraków Dev Studio"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Billing Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
                placeholder="finance@company.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Country
              </label>
              <select
                value={country}
                onChange={(e) => setDraft((d) => ({ ...d, country: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="PL">Poland (PL)</option>
                <option value="DE">Germany (DE)</option>
                <option value="GB">United Kingdom (UK)</option>
                <option value="US">United States (US)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Home Currency (Payout &amp; Rate Lock)
              </label>
              <select
                value={homeCurrency}
                onChange={(e) => setDraft((d) => ({ ...d, homeCurrency: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="PLN">Polish Złoty (PLN)</option>
                <option value="EUR">Euro (EUR)</option>
                <option value="GBP">British Pound (GBP)</option>
                <option value="USD">US Dollar (USD)</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-indigo-950">
              <Sparkles className="h-4 w-4 text-indigo-600 shrink-0" />
              <span>
                Includes <strong>$500 in starter fee credits</strong> — try
                early cash &amp; rate protection with zero monthly commitment.
              </span>
            </div>
            <span className="font-mono text-xs font-bold text-indigo-700">
              Balance: ${state.clock.credit_balance_usd.toFixed(0)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500">
              You&apos;ll be able to send your first USD invoice right away.
            </p>
            <button
              type="submit"
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-40 transition"
            >
              {state.onboarded
                ? "Update Profile & Go to Invoices"
                : "Complete Onboarding & Start Invoicing"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Plain-English Value Explainer */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900">
            How Tenor Works for Suppliers
          </h3>

          <div className="space-y-3.5 text-xs text-slate-600">
            <div className="flex gap-3">
              <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-slate-900">
                  Priced on your buyer&apos;s credit, not yours
                </div>
                <p className="mt-0.5">
                  Once your buyer clicks Approve, lenders compete to give you
                  the lowest daily rate.
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <Lock className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-slate-900">
                  Lock your exchange rate on Day 1
                </div>
                <p className="mt-0.5">
                  Protect your margin against USD/{homeCurrency} swings while
                  waiting 30–90 days for payment.
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <Clock className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-slate-900">
                  Pay only for the days used
                </div>
                <p className="mt-0.5">
                  No 3% flat fees or early repayment penalties. If your buyer
                  pays in 20 days instead of 60, fees stop on Day 20.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100">
            <Link
              href="/buyer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
            >
              Preview what your Buyer sees →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
