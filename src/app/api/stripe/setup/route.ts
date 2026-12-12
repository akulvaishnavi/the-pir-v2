import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/seed";
import { ensureStripeInfrastructure } from "@/lib/stripe";
import { getAppState } from "@/lib/service";

export async function POST() {
  try {
    await ensureSeeded();
    const provision = await ensureStripeInfrastructure();
    const state = await getAppState();
    return NextResponse.json({ provision, state });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 500 }
    );
  }
}
