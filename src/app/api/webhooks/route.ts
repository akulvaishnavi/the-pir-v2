import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { dbRun } from "@/lib/db";
import { settleInvoicePaid } from "@/lib/service";
import {
  getStripeClient,
  getWebhookSecret,
  isWebhookSecretConfigured,
} from "@/lib/stripe";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const sig = req.headers.get("stripe-signature");
  const stripe = getStripeClient();

  let event: Stripe.Event;

  if (stripe && isWebhookSecretConfigured()) {
    if (!sig) {
      return NextResponse.json(
        { error: "Missing stripe-signature header." },
        { status: 400 }
      );
    }
    try {
      event = stripe.webhooks.constructEvent(
        rawBody,
        sig,
        getWebhookSecret()
      );
    } catch (err) {
      return NextResponse.json(
        { error: `Webhook signature verification failed: ${(err as Error).message}` },
        { status: 400 }
      );
    }
  } else {
    try {
      event = JSON.parse(rawBody) as Stripe.Event;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }
  }

  try {
    switch (event.type) {
      case "invoice.finalized": {
        const inv = event.data.object as Stripe.Invoice;
        await dbRun(
          `UPDATE invoices
           SET hosted_url = COALESCE($1, hosted_url)
           WHERE stripe_invoice_id = $2`,
          [inv.hosted_invoice_url ?? null, inv.id]
        );
        break;
      }
      case "invoice.paid": {
        const inv = event.data.object as Stripe.Invoice;
        const tenorInvoiceId = inv.metadata?.tenor_invoice_id;
        await settleInvoicePaid({
          invoiceId: tenorInvoiceId,
          stripeInvoiceId: inv.id,
          stripeRef: inv.id,
        });
        break;
      }
      case "invoice.payment_failed": {
        const inv = event.data.object as Stripe.Invoice;
        await dbRun(
          `UPDATE invoices SET status = 'failed' WHERE stripe_invoice_id = $1`,
          [inv.id]
        );
        break;
      }
      default:
        break;
    }

    return NextResponse.json({ received: true, type: event.type });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 500 }
    );
  }
}
