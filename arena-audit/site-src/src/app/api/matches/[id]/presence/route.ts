// Chat/presence API disabled — these endpoints were ~80% of worker traffic
// due to bot abuse (72× CPU-limit crashes in 30 min). Original handler kept
// in route.ts.bak for reference; restore by swapping files.
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ error: "Chat is disabled." }, { status: 410 });
}

export async function POST() {
  return NextResponse.json({ error: "Chat is disabled." }, { status: 410 });
}
