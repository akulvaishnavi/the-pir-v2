import { connection, NextRequest, NextResponse } from "next/server";
import { createTradeInvoice, getAppState } from "@/lib/service";

export async function GET() {
  await connection();
  try {
    const state = await getAppState();
    return NextResponse.json({ invoices: state.invoices });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      buyerId?: string;
      amount?: number;
      termsDays?: number;
      description?: string;
      fixedDailyRate?: number;
    };

    if (!body.buyerId || typeof body.amount !== "number") {
      return NextResponse.json(
        { error: "buyerId and numeric amount are required." },
        { status: 400 }
      );
    }

    const result = await createTradeInvoice({
      buyerId: body.buyerId,
      amount: body.amount,
      termsDays: body.termsDays,
      description: body.description,
      fixedDailyRate: body.fixedDailyRate,
    });
    const state = await getAppState();
    return NextResponse.json({ ...result, state }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 400 }
    );
  }
}
