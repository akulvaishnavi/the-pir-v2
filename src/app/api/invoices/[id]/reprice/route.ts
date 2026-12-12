import { NextRequest, NextResponse } from "next/server";
import { getAppState, repriceOverdueFinancing } from "@/lib/service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as { dailyRate?: number };
    if (typeof body.dailyRate !== "number") {
      return NextResponse.json(
        { error: "Numeric dailyRate is required." },
        { status: 400 }
      );
    }
    const result = await repriceOverdueFinancing(id, body.dailyRate);
    const state = await getAppState();
    return NextResponse.json({ ...result, state });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 400 }
    );
  }
}
