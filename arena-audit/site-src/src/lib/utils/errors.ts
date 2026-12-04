import "server-only";
import { NextResponse } from "next/server";

export function toSafeErrorResponse(err: unknown): NextResponse {
  if (err instanceof Error) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
}
