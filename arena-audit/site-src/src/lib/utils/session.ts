import "server-only";

function base64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const str = btoa(String.fromCharCode(...arr));
  return str.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/").padEnd(str.length + ((4 - (str.length % 4)) % 4), "=");
  const bin = atob(padded);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function getKey(): Promise<CryptoKey> {
  const secret = process.env.LIVE_SESSION_SECRET;
  if (!secret || secret.startsWith("REPLACE_WITH")) {
    throw new Error("LIVE_SESSION_SECRET is not configured.");
  }
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export interface SessionPayload {
  userId: string;
  username: string;
  isAdmin: boolean;
  issuedAt: number;
  expiresAt: number;
}

export async function signSession(payload: SessionPayload): Promise<string> {
  const key = await getKey();
  const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));
  const sig = await crypto.subtle.sign("HMAC", key, payloadBytes);
  return `${base64url(payloadBytes)}.${base64url(sig)}`;
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const [payloadB64, sigB64] = token.split(".");
    if (!payloadB64 || !sigB64) return null;

    const key = await getKey();
    const payloadBytes = fromBase64url(payloadB64);
    const sig = fromBase64url(sigB64);

    const valid = await crypto.subtle.verify("HMAC", key, sig as BufferSource, payloadBytes as BufferSource);
    if (!valid) return null;

    const payload: SessionPayload = JSON.parse(new TextDecoder().decode(payloadBytes));
    if (Date.now() > payload.expiresAt) return null;

    return payload;
  } catch {
    return null;
  }
}
