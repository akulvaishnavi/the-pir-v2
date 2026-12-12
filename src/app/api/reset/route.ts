import { NextRequest, NextResponse } from "next/server";
import { getAppState, resetDemoState } from "@/lib/service";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      withSampleInvoice?: boolean;
    };
    await resetDemoState({
      withSampleInvoice: Boolean(body.withSampleInvoice),
    });
    const state = await getAppState();
    return NextResponse.json({ ok: true, state });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 500 }
    );
  }
}
