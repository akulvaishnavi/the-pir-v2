import { NextRequest, NextResponse } from "next/server";
import { acceptBidAndActivate, getAppState } from "@/lib/service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      bidId?: string;
      enableFxCover?: boolean;
    };

    if (!body.bidId) {
      return NextResponse.json(
        { error: "bidId is required." },
        { status: 400 }
      );
    }

    const result = await acceptBidAndActivate({
      invoiceId: id,
      bidId: body.bidId,
      enableFxCover: body.enableFxCover ?? true,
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
