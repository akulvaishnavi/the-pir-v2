import { NextRequest, NextResponse } from "next/server";
import {
  getAppState,
  settleInvoicePaid,
  syncInvoiceFromStripe,
} from "@/lib/service";
import { isStripeConfigured } from "@/lib/stripe";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as {
      localFallback?: boolean;
    };

    if (isStripeConfigured() && !body.localFallback) {
      try {
        const result = await syncInvoiceFromStripe(id);
        const state = await getAppState();
        return NextResponse.json({ ...result, state });
      } catch (err) {
        return NextResponse.json(
          { error: (err as Error).message },
          { status: 400 }
        );
      }
    }

    // Explicit local settlement only when Stripe keys aren't configured
    if (!isStripeConfigured() && body.localFallback) {
      const result = await settleInvoicePaid({
        invoiceId: id,
        stripeRef: "local_sim_payment",
      });
      const state = await getAppState();
      return NextResponse.json({
        status: result.invoice?.status ?? "paid",
        settled: result.settled,
        state,
      });
    }

    return NextResponse.json(
      {
        error:
          "Invoice is not yet paid in Stripe. Pay via the Hosted Invoice link first.",
      },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 400 }
    );
  }
}
