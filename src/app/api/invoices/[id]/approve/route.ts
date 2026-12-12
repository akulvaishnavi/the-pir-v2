import { NextRequest, NextResponse } from "next/server";
import { approveInvoiceAndGenerateBids, getAppState } from "@/lib/service";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = await approveInvoiceAndGenerateBids(id);
    const state = await getAppState();
    return NextResponse.json({ ...result, state });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 400 }
    );
  }
}
