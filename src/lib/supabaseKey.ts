/**
 * Headers that carry the Supabase server key. The new secret keys (sb_secret_...) go on `apikey` only, as Supabase
 * asks; the gateway fills in Authorization itself. The legacy service_role key is a JWT and also goes on Authorization.
 */
export function supabaseKeyHeaders(key: string): Record<string, string> {
  const jwt = /^eyJ[\w-]*\.[\w-]+\.[\w-]+$/.test(key);
  return jwt ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key };
}
