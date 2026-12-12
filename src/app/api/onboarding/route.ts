import { NextRequest, NextResponse } from "next/server";
import { getAppState, onboardSupplier } from "@/lib/service";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      name?: string;
      country?: string;
      homeCurrency?: string;
      email?: string;
    };

    if (!body.name || !body.email) {
      return NextResponse.json(
        { error: "Business name and email are required." },
        { status: 400 }
      );
    }

    const result = await onboardSupplier({
      name: body.name,
      country: body.country || "PL",
      homeCurrency: body.homeCurrency || "PLN",
      email: body.email,
    });

    const state = await getAppState();
    return NextResponse.json({ ...result, state });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 400 }
    );
  }
}
