import Stripe from "stripe";
import { dbAll, dbRun, getStripeStateValue, setStripeStateValue } from "./db";
import { INITIAL_CREDIT_GRANT_USD } from "./domain";
import type { Company } from "./types";

let stripeClient: Stripe | null = null;

export function isStripeConfigured(): boolean {
  const key = process.env.STRIPE_SECRET_KEY ?? "";
  return key.startsWith("sk_test_") || key.startsWith("sk_live_");
}

export function getWebhookSecret(): string {
  return (
    process.env.STRIPE_WEBHOOK_SECRET ||
    process.env.stripe_webhook_secret ||
    ""
  );
}

export function isWebhookSecretConfigured(): boolean {
  const sec = getWebhookSecret();
  return sec.startsWith("whsec_");
}

export function isConnectEnabled(): boolean {
  return process.env.ENABLE_STRIPE_CONNECT === "true";
}

export function getStripeClient(): Stripe | null {
  if (!isStripeConfigured()) return null;
  if (!stripeClient) {
    stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY as string, {
      typescript: true,
    });
  }
  return stripeClient;
}

const COMPANY_ADDRESSES: Record<
  string,
  { line1: string; city: string; state?: string; postal_code: string; country: string }
> = {
  sup_krakow: {
    line1: "ul. Zabłocie 23",
    city: "Kraków",
    postal_code: "30-701",
    country: "PL",
  },
  buy_acme: {
    line1: "350 Fifth Avenue, Suite 4100",
    city: "New York",
    state: "NY",
    postal_code: "10118",
    country: "US",
  },
  buy_northwind: {
    line1: "1200 Harbor Blvd",
    city: "Seattle",
    state: "WA",
    postal_code: "98101",
    country: "US",
  },
  buy_globex: {
    line1: "Friedrichstraße 114A",
    city: "Berlin",
    postal_code: "10117",
    country: "DE",
  },
};

export interface ProvisionResult {
  provisioned: boolean;
  supplierCustomerId: string | null;
  financingMeterId: string | null;
  fxMeterId: string | null;
  subscriptionId: string | null;
  creditGrantId: string | null;
  warnings: string[];
}

/**
 * Idempotently provisions Stripe Customers, Billing Meters, Metered Prices,
 * Supplier Subscription, and optional Credit Grant + Connect accounts.
 */
export async function ensureStripeInfrastructure(): Promise<ProvisionResult> {
  const stripe = getStripeClient();
  const warnings: string[] = [];

  if (!stripe) {
    return {
      provisioned: false,
      supplierCustomerId: null,
      financingMeterId: null,
      fxMeterId: null,
      subscriptionId: null,
      creditGrantId: null,
      warnings: ["STRIPE_SECRET_KEY is not configured; running local-only mode."],
    };
  }

  // 1. Ensure Customers for Supplier & Buyers
  const companies = await dbAll<Company>(
    `SELECT * FROM companies ORDER BY id ASC`
  );
  let supplierCustomerId: string | null = null;

  for (const company of companies) {
    if (company.role === "financier") continue;

    let customerId = company.stripe_customer_id;
    const addr = COMPANY_ADDRESSES[company.id] ?? {
      line1: "100 Commerce Way",
      city: "New York",
      state: "NY",
      postal_code: "10001",
      country: company.country === "UK" ? "GB" : company.country,
    };

    if (customerId) {
      try {
        const existing = await stripe.customers.retrieve(customerId);
        if ("deleted" in existing && existing.deleted) {
          customerId = null;
        } else if (!existing.address?.line1) {
          await stripe.customers.update(customerId, {
            name: company.name,
            address: addr,
          });
        }
      } catch {
        customerId = null;
      }
    }

    if (!customerId) {
      const created = await stripe.customers.create({
        name: company.name,
        email: company.email,
        address: addr,
        metadata: {
          tenor_company_id: company.id,
          tenor_role: company.role,
          country: company.country,
          home_currency: company.home_currency,
        },
      });
      customerId = created.id;
      await dbRun(
        `UPDATE companies SET stripe_customer_id = $1 WHERE id = $2`,
        [customerId, company.id]
      );
    }

    if (company.role === "supplier") {
      supplierCustomerId = customerId;
    }
  }

  // Optional Connect Express accounts when ENABLE_STRIPE_CONNECT=true
  if (isConnectEnabled()) {
    for (const company of companies) {
      if (company.role === "buyer") continue;
      if (!company.stripe_account_id) {
        try {
          const acct = await stripe.accounts.create({
            type: "express",
            country: company.country === "UK" ? "GB" : company.country,
            email: company.email,
            capabilities: {
              transfers: { requested: true },
            },
            metadata: {
              tenor_company_id: company.id,
              tenor_role: company.role,
            },
          });
          await dbRun(
            `UPDATE companies SET stripe_account_id = $1 WHERE id = $2`,
            [acct.id, company.id]
          );
        } catch (err) {
          warnings.push(
            `Connect account creation skipped for ${company.name}: ${(err as Error).message}`
          );
        }
      }
    }
  }

  // 2. Ensure Both Billing Meters (`financing_dollar_days`, `fx_cover_dollar_days`)
  let financingMeterId = await getStripeStateValue("financing_meter_id");
  let fxMeterId = await getStripeStateValue("fx_meter_id");

  const existingMeters = await stripe.billing.meters.list({ limit: 50 });
  const findActiveMeter = (eventName: string) =>
    existingMeters.data.find(
      (m) => m.event_name === eventName && m.status === "active"
    );

  if (!financingMeterId) {
    const found = findActiveMeter("financing_dollar_days");
    if (found) {
      financingMeterId = found.id;
    } else {
      const created = await stripe.billing.meters.create({
        display_name: "Financing Dollar-Days",
        event_name: "financing_dollar_days",
        default_aggregation: { formula: "sum" },
        customer_mapping: {
          event_payload_key: "stripe_customer_id",
          type: "by_id",
        },
        value_settings: { event_payload_key: "value" },
      });
      financingMeterId = created.id;
    }
    await setStripeStateValue("financing_meter_id", financingMeterId);
  }

  if (!fxMeterId) {
    const found = findActiveMeter("fx_cover_dollar_days");
    if (found) {
      fxMeterId = found.id;
    } else {
      const created = await stripe.billing.meters.create({
        display_name: "FX Cover Dollar-Days",
        event_name: "fx_cover_dollar_days",
        default_aggregation: { formula: "sum" },
        customer_mapping: {
          event_payload_key: "stripe_customer_id",
          type: "by_id",
        },
        value_settings: { event_payload_key: "value" },
      });
      fxMeterId = created.id;
    }
    await setStripeStateValue("fx_meter_id", fxMeterId);
  }

  // 3. Product & Metered Prices
  let productId = await getStripeStateValue("product_id");
  if (!productId) {
    const product = await stripe.products.create({
      name: "The Pir usage-based receivables plan",
      description:
        "Daily metered financing and FX cover dollar-days for cross-border invoices.",
    });
    productId = product.id;
    await setStripeStateValue("product_id", productId);
  }

  let financingPriceId = await getStripeStateValue("financing_price_id");
  if (!financingPriceId) {
    const price = await stripe.prices.create({
      product: productId,
      currency: "usd",
      billing_scheme: "per_unit",
      // 0.033% per dollar-day = 0.033 cents per $1 dollar-day
      unit_amount_decimal: Stripe.Decimal.from("0.033"),
      recurring: {
        interval: "month",
        usage_type: "metered",
        meter: financingMeterId,
      },
      nickname: "Financing Dollar-Days (avg 0.033%/day)",
    });
    financingPriceId = price.id;
    await setStripeStateValue("financing_price_id", financingPriceId);
  }

  let fxPriceId = await getStripeStateValue("fx_price_id");
  if (!fxPriceId) {
    const price = await stripe.prices.create({
      product: productId,
      currency: "usd",
      billing_scheme: "per_unit",
      // 0.00219% per dollar-day = 0.00219 cents per $1 dollar-day
      unit_amount_decimal: Stripe.Decimal.from("0.00219"),
      recurring: {
        interval: "month",
        usage_type: "metered",
        meter: fxMeterId,
      },
      nickname: "FX Cover Dollar-Days (8% vol daily premium)",
    });
    fxPriceId = price.id;
    await setStripeStateValue("fx_price_id", fxPriceId);
  }

  // 4. Supplier Subscription with both metered prices
  let subscriptionId = await getStripeStateValue("subscription_id");
  if (subscriptionId) {
    try {
      const sub = await stripe.subscriptions.retrieve(subscriptionId);
      if (sub.status === "canceled") subscriptionId = null;
    } catch {
      subscriptionId = null;
    }
  }

  if (!subscriptionId && supplierCustomerId) {
    const sub = await stripe.subscriptions.create({
      customer: supplierCustomerId,
      items: [{ price: financingPriceId }, { price: fxPriceId }],
      metadata: { tenor_plan: "usage_based_receivables" },
    });
    subscriptionId = sub.id;
    await setStripeStateValue("subscription_id", subscriptionId);
  }

  // 5. Optional Credit Grant ($500 promo credits for metered usage)
  let creditGrantId = await getStripeStateValue("credit_grant_id");
  if (!creditGrantId && supplierCustomerId) {
    try {
      const grant = await stripe.billing.creditGrants.create({
        customer: supplierCustomerId,
        name: "The Pir launch credits ($500)",
        category: "promotional",
        amount: {
          type: "monetary",
          monetary: {
            currency: "usd",
            value: INITIAL_CREDIT_GRANT_USD * 100,
          },
        },
        applicability_config: {
          scope: { price_type: "metered" },
        },
      });
      creditGrantId = grant.id;
      await setStripeStateValue("credit_grant_id", creditGrantId);
    } catch (err) {
      warnings.push(
        `Credit grant creation skipped (${(err as Error).message}); using local credit tracking.`
      );
    }
  }

  return {
    provisioned: true,
    supplierCustomerId,
    financingMeterId,
    fxMeterId,
    subscriptionId,
    creditGrantId,
    warnings,
  };
}

export async function fetchStripeCreditBalanceUsd(
  customerId: string | null
): Promise<number | null> {
  const stripe = getStripeClient();
  if (!stripe || !customerId) return null;
  try {
    const summary = await stripe.billing.creditBalanceSummaries.retrieve({
      customer: customerId,
      filter: {
        type: "applicability_scope",
        applicability_scope: { price_type: "metered" },
      },
    });
    const usdBal = summary.balances.find(
      (b: Stripe.Billing.CreditBalanceSummary.Balance) =>
        b.available_balance?.monetary?.currency === "usd"
    );
    if (usdBal?.available_balance?.monetary) {
      return usdBal.available_balance.monetary.value / 100;
    }
    return null;
  } catch {
    return null;
  }
}

export async function createAndFinalizeStripeInvoice(params: {
  buyerCompanyId?: string;
  buyerName?: string;
  buyerCustomerId: string;
  amountUsd: number;
  description: string;
  daysUntilDue: number;
  tenorInvoiceId: string;
  invoiceNumber: string;
}): Promise<{ stripeInvoiceId: string; hostedUrl: string } | null> {
  const stripe = getStripeClient();
  if (!stripe) return null;

  // Ensure buyer customer has a valid export address (required for India-domiciled Stripe accounts)
  const existingCust = await stripe.customers.retrieve(params.buyerCustomerId);
  if (!("deleted" in existingCust && existingCust.deleted) && !existingCust.address?.line1) {
    const addr = (params.buyerCompanyId && COMPANY_ADDRESSES[params.buyerCompanyId]) || {
      line1: "350 Fifth Avenue, Suite 4100",
      city: "New York",
      state: "NY",
      postal_code: "10118",
      country: "US",
    };
    await stripe.customers.update(params.buyerCustomerId, {
      name: params.buyerName ?? existingCust.name ?? "Acme Retail Inc.",
      address: addr,
    });
  }

  const amountCents = Math.round(params.amountUsd * 100);
  const draftInvoice = await stripe.invoices.create({
    customer: params.buyerCustomerId,
    collection_method: "send_invoice",
    days_until_due: params.daysUntilDue,
    auto_advance: true,
    currency: "usd",
    description: params.description,
    metadata: {
      tenor_invoice_id: params.tenorInvoiceId,
      tenor_invoice_number: params.invoiceNumber,
    },
  });

  await stripe.invoiceItems.create({
    customer: params.buyerCustomerId,
    invoice: draftInvoice.id,
    amount: amountCents,
    currency: "usd",
    description: `${params.invoiceNumber} — ${params.description}`,
  });

  const finalized = await stripe.invoices.finalizeInvoice(draftInvoice.id);
  return {
    stripeInvoiceId: finalized.id,
    hostedUrl: finalized.hosted_invoice_url ?? "",
  };
}

export async function emitStripeMeterEvent(params: {
  eventName: "financing_dollar_days" | "fx_cover_dollar_days";
  stripeCustomerId: string;
  valueDollarDays: number;
  identifier: string;
}): Promise<{ id: string } | null> {
  const stripe = getStripeClient();
  if (!stripe) return null;

  const event = await stripe.billing.meterEvents.create({
    event_name: params.eventName,
    identifier: params.identifier,
    timestamp: Math.floor(Date.now() / 1000),
    payload: {
      stripe_customer_id: params.stripeCustomerId,
      value: String(Math.max(1, Math.round(params.valueDollarDays))),
    },
  });

  return { id: event.identifier };
}

export async function fetchStripeFxQuoteUsdPln(): Promise<{
  rate: number;
  quoteId: string;
} | null> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || !isStripeConfigured()) return null;

  const previewVersion =
    process.env.STRIPE_FX_QUOTES_VERSION ??
    "2025-03-31.preview;fx_quotes_beta=v1";

  try {
    const body = new URLSearchParams();
    body.set("to_currency", "pln");
    body.append("from_currencies[]", "usd");
    body.set("lock_duration", "day");

    const res = await fetch("https://api.stripe.com/v1/fx_quotes", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Stripe-Version": previewVersion,
      },
      body: body.toString(),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      id?: string;
      rates?: { usd?: { exchange_rate?: number } };
    };
    const rate = data.rates?.usd?.exchange_rate;
    if (typeof rate === "number" && rate > 0 && data.id) {
      return { rate, quoteId: data.id };
    }
    return null;
  } catch {
    return null;
  }
}

export async function tryCreateConnectTransfer(params: {
  destinationAccountId: string | null;
  amountUsd: number;
  description: string;
  transferGroup: string;
}): Promise<string | null> {
  const stripe = getStripeClient();
  if (!stripe || !isConnectEnabled() || !params.destinationAccountId) {
    return null;
  }
  try {
    const transfer = await stripe.transfers.create({
      amount: Math.round(params.amountUsd * 100),
      currency: "usd",
      destination: params.destinationAccountId,
      description: params.description,
      transfer_group: params.transferGroup,
    });
    return transfer.id;
  } catch {
    return null;
  }
}
