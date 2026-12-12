"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { AppState } from "@/lib/types";

interface ToastMessage {
  id: number;
  kind: "success" | "error" | "info";
  text: string;
}

interface TenorContextValue {
  state: AppState | null;
  loading: boolean;
  busy: string | null;
  toast: ToastMessage | null;
  clearToast: () => void;
  refresh: () => Promise<void>;
  provisionStripe: () => Promise<void>;
  onboardSupplier: (input: {
    name: string;
    country: string;
    homeCurrency: string;
    email: string;
  }) => Promise<boolean>;
  createInvoice: (input: {
    buyerId: string;
    amount: number;
    termsDays: number;
    description?: string;
    fixedDailyRate?: number;
  }) => Promise<string | null>;
  fixInvoiceRate: (invoiceId: string, dailyRate: number) => Promise<void>;
  approveInvoice: (invoiceId: string) => Promise<void>;
  acceptBid: (input: {
    invoiceId: string;
    bidId: string;
    enableFxCover: boolean;
  }) => Promise<void>;
  advanceDays: (days: number) => Promise<void>;
  syncInvoice: (invoiceId: string, localFallback?: boolean) => Promise<void>;
  resetDemo: (withSampleInvoice?: boolean) => Promise<void>;
}

const TenorContext = createContext<TenorContextValue | null>(null);

export function TenorProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback(
    (kind: ToastMessage["kind"], text: string) => {
      setToast({ id: Date.now(), kind, text });
    },
    []
  );

  const clearToast = useCallback(() => setToast(null), []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch state");
      setState(data as AppState);
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/state", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to fetch state");
        if (!cancelled) setState(data as AppState);
      })
      .catch((err: unknown) => {
        if (!cancelled) showToast("error", (err as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const provisionStripe = useCallback(async () => {
    setBusy("Provisioning Stripe Customers, Meters & Subscription...");
    try {
      const res = await fetch("/api/stripe/setup", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Stripe setup failed");
      setState(data.state);
      const warns = data.provision?.warnings?.length
        ? ` (${data.provision.warnings.join("; ")})`
        : "";
      showToast(
        data.provision?.provisioned ? "success" : "info",
        data.provision?.provisioned
          ? `Stripe test infrastructure provisioned${warns}`
          : `Running in local mode${warns}`
      );
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }, [showToast]);

  const onboardSupplier = useCallback(
    async (input: {
      name: string;
      country: string;
      homeCurrency: string;
      email: string;
    }): Promise<boolean> => {
      setBusy("Setting up your invoice & payout account...");
      try {
        const res = await fetch("/api/onboarding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Onboarding failed");
        setState(data.state);
        showToast(
          "success",
          `${data.supplier.name} is onboarded and ready to send invoices.`
        );
        return true;
      } catch (err) {
        showToast("error", (err as Error).message);
        return false;
      } finally {
        setBusy(null);
      }
    },
    [showToast]
  );

  const createInvoice = useCallback(
    async (input: {
      buyerId: string;
      amount: number;
      termsDays: number;
      description?: string;
      fixedDailyRate?: number;
    }): Promise<string | null> => {
      setBusy("Creating & finalizing Stripe Invoice...");
      try {
        const res = await fetch("/api/invoices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to create invoice");
        setState(data.state);
        showToast(
          data.stripeCreated ? "success" : "info",
          data.stripeCreated
            ? `Created Stripe Invoice ${data.invoice.invoice_number} (${data.invoice.stripe_invoice_id})`
            : data.warning || `Created invoice ${data.invoice.invoice_number}`
        );
        return data.invoice.id as string;
      } catch (err) {
        showToast("error", (err as Error).message);
        return null;
      } finally {
        setBusy(null);
      }
    },
    [showToast]
  );

  const fixInvoiceRate = useCallback(
    async (invoiceId: string, dailyRate: number) => {
      setBusy("Updating your fixed daily rate for this buyer...");
      try {
        const res = await fetch(`/api/invoices/${invoiceId}/fix-rate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dailyRate }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to update rate");
        setState(data.state);
        showToast(
          "success",
          `Fixed rate set to ${(dailyRate * 100).toFixed(3)}%/day for ${data.invoice.invoice_number}.`
        );
      } catch (err) {
        showToast("error", (err as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [showToast]
  );

  const approveInvoice = useCallback(
    async (invoiceId: string) => {
      setBusy("Recording Buyer Approval & generating financier bids...");
      try {
        const res = await fetch(`/api/invoices/${invoiceId}/approve`, {
          method: "POST",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Approval failed");
        setState(data.state);
        showToast(
          "success",
          `Buyer approved ${data.invoice.invoice_number}. ${data.bids.length} financier bids received!`
        );
      } catch (err) {
        showToast("error", (err as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [showToast]
  );

  const acceptBid = useCallback(
    async (input: {
      invoiceId: string;
      bidId: string;
      enableFxCover: boolean;
    }) => {
      setBusy("Funding advance & activating daily usage meters...");
      try {
        const res = await fetch(`/api/invoices/${input.invoiceId}/accept-bid`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bidId: input.bidId,
            enableFxCover: input.enableFxCover,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Accept bid failed");
        setState(data.state);
        showToast(
          "success",
          `Advanced $${data.financing.principal.toLocaleString()}! Meters armed${data.fxCover ? ` + FX locked at ${data.fxCover.locked_rate.toFixed(4)} USD/PLN` : ""}.`
        );
      } catch (err) {
        showToast("error", (err as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [showToast]
  );

  const advanceDays = useCallback(
    async (days: number) => {
      setBusy(`Advancing clock +${days} day${days > 1 ? "s" : ""} & emitting Stripe meter events...`);
      try {
        const res = await fetch("/api/sim/advance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ days }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Advance failed");
        setState(data.state);
        showToast(
          "success",
          `Day ${data.currentDay}: emitted ${data.eventsEmitted} meter event(s) (${data.stripeEventsSent} sent to Stripe).`
        );
      } catch (err) {
        showToast("error", (err as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [showToast]
  );

  const syncInvoice = useCallback(
    async (invoiceId: string, localFallback = false) => {
      setBusy("Checking Stripe invoice payment & running settlement...");
      try {
        const res = await fetch(`/api/invoices/${invoiceId}/sync`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ localFallback }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Sync failed");
        setState(data.state);
        if (data.settled) {
          showToast(
            "success",
            "Invoice paid! Meters stopped, financier repaid, and ledger balanced."
          );
        } else {
          showToast(
            "info",
            `Stripe invoice status is currently "${data.status}". Pay on the Hosted Invoice link first.`
          );
        }
      } catch (err) {
        showToast("error", (err as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [showToast]
  );

  const resetDemo = useCallback(
    async (withSampleInvoice = false) => {
      setBusy("Resetting demo state to Day 0...");
      try {
        const res = await fetch("/api/reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ withSampleInvoice }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Reset failed");
        setState(data.state);
        showToast(
          "info",
          withSampleInvoice
            ? "Demo reset to Day 0 with a pre-approved sample invoice."
            : "Demo reset cleanly to Day 0."
        );
      } catch (err) {
        showToast("error", (err as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [showToast]
  );

  return (
    <TenorContext.Provider
      value={{
        state,
        loading,
        busy,
        toast,
        clearToast,
        refresh,
        provisionStripe,
        onboardSupplier,
        createInvoice,
        fixInvoiceRate,
        approveInvoice,
        acceptBid,
        advanceDays,
        syncInvoice,
        resetDemo,
      }}
    >
      {children}
    </TenorContext.Provider>
  );
}

export function useTenor() {
  const ctx = useContext(TenorContext);
  if (!ctx) throw new Error("useTenor must be used within TenorProvider");
  return ctx;
}
