import { NextRequest, NextResponse } from "next/server";
import { advanceSimulationDays, getAppState } from "@/lib/service";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { days?: number };
    const days = typeof body.days === "number" ? body.days : 1;
    const result = await advanceSimulationDays(days);
    const state = await getAppState();
    return NextResponse.json({ ...result, state });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 400 }
    );
  }
}
