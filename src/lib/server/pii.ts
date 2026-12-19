// Customer details encrypted at rest (AES-256-GCM), the WealthSense security-lib pattern.
// If the database or its service key ever leaks, names, phone numbers and addresses are unreadable without
// PII_KEY, which lives only in Cloudflare secrets (and the owner's password manager).
// Phone lookups ("is this a first order?", "whose referral code is this?") use an HMAC of the number with a
// second key, PII_HASH_KEY, so equal numbers match without the number itself being stored.
// No "server-only" here: scripts/orders.ts uses this on the owner's laptop to print the packing list.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

export type PiiKeys = { current: Buffer; previous: Buffer | null; hash: Buffer };

function key32(b64: string | undefined, name: string): Buffer | null {
  if (!b64?.trim()) return null;
  const k = Buffer.from(b64.trim(), "base64");
  if (k.length !== 32) throw new Error(`${name} must be 32 bytes, base64 encoded`);
  return k;
}

/** Null when encryption is not set up (local dev, tests). Throws on a malformed key rather than running half-protected. */
export function piiKeys(env: Record<string, string | undefined> = process.env): PiiKeys | null {
  const current = key32(env.PII_KEY, "PII_KEY");
  const hash = key32(env.PII_HASH_KEY, "PII_HASH_KEY");
  if (!current && !hash) return null;
  if (!current || !hash) throw new Error("Set both PII_KEY and PII_HASH_KEY, or neither");
  if (current.equals(hash)) throw new Error("PII_KEY and PII_HASH_KEY must be different keys");
  return { current, previous: key32(env.PII_KEY_PREVIOUS, "PII_KEY_PREVIOUS"), hash };
}

/** First 8 hex characters of the key's SHA-256: says which key sealed a value, so keys can be rotated. */
const keyId = (k: Buffer) => createHash("sha256").update(k).digest("hex").slice(0, 8);

/**
 * Seals a value. `context` (for example "order:SZ...") is authenticated but not stored: a sealed blob copied
 * onto another row will not open there.
 */
export function seal(value: unknown, context: string, keys: PiiKeys, iv: Buffer = randomBytes(12)): string {
  if (iv.length !== 12) throw new Error("IV must be 12 bytes"); // a fixed IV is only for the cross-language test vector
  const c = createCipheriv("aes-256-gcm", keys.current, iv);
  c.setAAD(Buffer.from(context, "utf8"));
  const ct = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return `${keyId(keys.current)}.${Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64url")}`;
}

export function open<T = unknown>(sealed: string, context: string, keys: PiiKeys): T {
  const [id, body] = sealed.split(".");
  const key = [keys.current, keys.previous].find((k): k is Buffer => Boolean(k) && keyId(k as Buffer) === id);
  if (!key || !body) throw new Error("No key for this sealed value");
  const raw = Buffer.from(body, "base64url");
  const d = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  d.setAAD(Buffer.from(context, "utf8"));
  d.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8")) as T;
}

/** The lookup value for a phone number: HMAC-SHA256 with PII_HASH_KEY. Without that key it cannot be reversed or guessed. */
export function phoneHash(phone: string, keys: PiiKeys): string {
  return createHmac("sha256", keys.hash).update(`phone:${phone.replace(/\D/g, "").slice(-10)}`).digest("hex");
}
