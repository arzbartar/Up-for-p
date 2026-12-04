import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifySession } from "@/lib/utils/session";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

/**
 * Crypto premium payments for the app ($2 → 3 months premium).
 *
 * GET  /api/app/premium/pay   → user's own requests + wallet addresses
 * POST { txRef, wallet? }     → submit a payment request (pending until an
 *                               admin approves it in the panel)
 *
 * Wallet addresses come from env (set in CF dashboard):
 *   PREMIUM_WALLET_USDT (TRC-20), PREMIUM_WALLET_BTC, PREMIUM_WALLET_ETH
 * Price: PREMIUM_PRICE_USD (default "2").
 * Duration: PREMIUM_PAYMENT_MONTHS (default 3).
 */

const bodySchema = z.object({
  txRef: z.string().trim().min(6).max(200),
  wallet: z.string().trim().max(40).optional(),
});

const WALLETS: Record<string, string | undefined> = {
  "USDT (ERC-20)": process.env.PREMIUM_WALLET_USDT || "0x6464d8b47a03aa25546db92918796572d408ef4d",
  "USDC (ERC-20)": process.env.PREMIUM_WALLET_USDC || "0x6464d8b47a03aa25546db92918796572d408ef4d",
  "BNB (BEP-20)": process.env.PREMIUM_WALLET_BNB || "0x6464d8b47a03aa25546db92918796572d408ef4d",
  "TRX (TRON)": process.env.PREMIUM_WALLET_TRX || "TYRhsQFDp59MVsobXWVU8WXD7qGJjn6Zpm",
};
const PRICE_USD = process.env.PREMIUM_PRICE_USD || "2";
const MONTHS = Number(process.env.PREMIUM_PAYMENT_MONTHS || "3");

export async function GET(req: NextRequest) {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const auth = req.headers.get("authorization") || "";
    const session = auth.startsWith("Bearer ") ? await verifySession(auth.slice(7)) : null;
    if (!session || session.expiresAt < Date.now()) {
      return NextResponse.json({ error: "Sign-in required." }, { status: 401 });
    }
    const { data } = await supabase
      .from("arena_live_payment_requests")
      .select("id, tx_ref, wallet, status, created_at, reviewed_at")
      .eq("user_id", session.userId)
      .order("created_at", { ascending: false })
      .limit(10);
    return NextResponse.json({
      price_usd: PRICE_USD,
      months: MONTHS,
      wallets: Object.fromEntries(Object.entries(WALLETS).filter(([, v]) => !!v)),
      requests: data ?? [],
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const auth = req.headers.get("authorization") || "";
    const session = auth.startsWith("Bearer ") ? await verifySession(auth.slice(7)) : null;
    if (!session || session.expiresAt < Date.now()) {
      return NextResponse.json({ error: "Sign-in required." }, { status: 401 });
    }
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter the transaction reference (txid)." }, { status: 400 });
    }
    // One pending request at a time.
    const { count } = await supabase
      .from("arena_live_payment_requests")
      .select("id", { count: "exact", head: true })
      .eq("user_id", session.userId)
      .eq("status", "pending");
    if ((count ?? 0) > 0) {
      return NextResponse.json({ error: "You already have a pending payment request." }, { status: 409 });
    }
    const { error } = await supabase.from("arena_live_payment_requests").insert({
      user_id: session.userId,
      tx_ref: parsed.data.txRef,
      wallet: parsed.data.wallet || null,
    } as never);
    if (error) throw new Error("Could not submit payment request.");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
