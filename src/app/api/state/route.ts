import { connection, NextResponse } from "next/server";
import { getAppState } from "@/lib/service";

export async function GET() {
  await connection();
  try {
    const state = await getAppState();
    return NextResponse.json(state);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 500 }
    );
  }
}
