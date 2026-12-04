import "server-only";

/**
 * Password hashing using PBKDF2 via Web Crypto. Deliberately not bcrypt or
 * argon2 — those need native modules, which don't run on Cloudflare
 * Workers. PBKDF2-SHA256 with a per-user random salt is available in the
 * Workers runtime and is a reasonable fit here.
 *
 * Stored format: pbkdf2$<iterations>$<saltBase64>$<hashBase64>
 */

const ITERATIONS = 100_000;
const KEY_LENGTH_BITS = 256;

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function fromBase64(str: string): Uint8Array {
  return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    keyMaterial,
    KEY_LENGTH_BITS
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${toBase64(salt)}$${toBase64(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [scheme, iterationsRaw, saltB64, hashB64] = stored.split("$");
    if (scheme !== "pbkdf2") return false;

    const iterations = Number(iterationsRaw);
    const salt = fromBase64(saltB64);
    const expected = fromBase64(hashB64);
    const actual = await derive(password, salt, iterations);

    if (actual.length !== expected.length) return false;
    // Constant-time comparison, so response timing doesn't leak how much
    // of the hash matched.
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
    return diff === 0;
  } catch {
    return false;
  }
}

// Unambiguous alphabet — no O/0, I/1/l — because these codes get typed by
// hand and read off screenshots.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/**
 * A personal invite code for a new user, e.g. "ARENA-7K4QM9XZ". Uniqueness
 * is ultimately enforced by the unique index on arena_live_users, so the
 * caller retries on collision rather than trusting randomness alone.
 */
export function generateInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const code = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
  return `ARENA-${code}`;
}

/** The bootstrap code that lets the very first people in. */
export function getSeedInviteCode(): string | null {
  const seed = process.env.SEED_INVITE_CODE?.trim();
  if (!seed || seed.startsWith("REPLACE_WITH")) return null;
  return seed;
}
