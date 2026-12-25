/**
 * Headers that carry the Supabase server key. The new secret keys (sb_secret_...) go on `apikey` only, as Supabase
 * asks; the gateway fills in Authorization itself. The legacy service_role key is a JWT and also goes on Authorization.
 */
export function supabaseKeyHeaders(key: string): Record<string, string> {
  const jwt = /^eyJ[\w-]*\.[\w-]+\.[\w-]+$/.test(key);
  return jwt ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key };
}

/**
 * The Supabase project address from SUPABASE_URL. Accepts the full https://<ref>.supabase.co address, the bare
 * project ref, or a dashboard link to the project, and gives back https://<ref>.supabase.co (no trailing slash).
 * Null when it is none of these, so the store reports "not set up" instead of failing on every request.
 */
export function supabaseUrl(raw: string | undefined | null): string | null {
  const v = (raw ?? "").trim().replace(/\/+$/, "");
  if (!v) return null;
  if (/^[a-z0-9]{20}$/.test(v)) return `https://${v}.supabase.co`;
  const dash = /^https?:\/\/(?:app\.)?supabase\.com\/dashboard\/project\/([a-z0-9]{20})/.exec(v);
  if (dash) return `https://${dash[1]}.supabase.co`;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.hostname === "localhost" || u.hostname === "127.0.0.1" ? u.origin : null;
  } catch {
    return null;
  }
}
