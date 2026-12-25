import "server-only";
import { testMode } from "@/config/site";
import { supabaseKeyHeaders, supabaseUrl } from "@/lib/supabaseKey";

/**
 * Who may open /admin. Sign-in is Supabase Auth (email and password; the owner adds himself in the Supabase
 * dashboard, so his password never passes through anyone else). Being signed in is not enough: the user must also
 * be in the `admins` table (supabase/migrations/008_admin.sql), checked with the service role on every request.
 * The tokens live only in httpOnly, Secure, SameSite=Strict cookies, so page scripts can never read them.
 */

export const ACCESS_COOKIE = "__Host-snz-admin";
export const REFRESH_COOKIE = "__Host-snz-admin-r";
/** Supabase access tokens last an hour; the refresh token is kept for a week, then the owner signs in again. */
export const REFRESH_MAX_AGE = 7 * 24 * 3600;

export type Tokens = { access: string; refresh: string; expiresIn: number };
export type AdminUser = { id: string; email: string };

/** Test mode only (local demo and browser tests): a fixed owner, never on a deploy (next.config.mjs refuses one). */
export const TEST_ADMIN = { email: "owner@snagzo.test", password: "test-owner-password", id: "00000000-0000-4000-8000-000000000001" };
const TEST_ACCESS = "test-admin-access";
const TEST_REFRESH = "test-admin-refresh";

function config(): { url: string; service: string; apikey: string } | null {
  const url = supabaseUrl(process.env.SUPABASE_URL);
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !service) return null;
  // The auth endpoints only need a key that names the project. The anon key is enough; the service key works too.
  return { url, service, apikey: process.env.SUPABASE_ANON_KEY || service };
}

/** True when the admin page can work at all on this deploy. */
export function adminConfigured(): boolean {
  return testMode || config() !== null;
}

async function auth(path: string, init: RequestInit & { token?: string } = {}): Promise<Response | null> {
  const c = config();
  if (!c) return null;
  try {
    return await fetch(`${c.url}/auth/v1/${path}`, {
      ...init,
      headers: {
        apikey: c.apikey,
        "Content-Type": "application/json",
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return null;
  }
}

function tokensFrom(body: unknown): Tokens | null {
  const b = body as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown } | null;
  if (!b || typeof b.access_token !== "string" || typeof b.refresh_token !== "string") return null;
  return { access: b.access_token, refresh: b.refresh_token, expiresIn: typeof b.expires_in === "number" ? b.expires_in : 3600 };
}

/** Is this Supabase user in the admins table? Read with the service role; RLS keeps everyone else out. */
async function isAdmin(userId: string): Promise<boolean> {
  const c = config();
  if (!c || !/^[0-9a-f-]{36}$/i.test(userId)) return false;
  try {
    const res = await fetch(`${c.url}/rest/v1/admins?user_id=eq.${userId}&select=user_id&limit=1`, {
      headers: supabaseKeyHeaders(c.service),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return false;
    const rows = (await res.json()) as unknown[];
    return Array.isArray(rows) && rows.length === 1;
  } catch {
    return false;
  }
}

export type SignInResult = { ok: true; tokens: Tokens } | { ok: false; reason: "wrong" | "not-admin" | "unavailable" };

export async function signIn(email: string, password: string): Promise<SignInResult> {
  if (testMode) {
    return email === TEST_ADMIN.email && password === TEST_ADMIN.password
      ? { ok: true, tokens: { access: TEST_ACCESS, refresh: TEST_REFRESH, expiresIn: 3600 } }
      : { ok: false, reason: "wrong" };
  }
  const res = await auth("token?grant_type=password", { method: "POST", body: JSON.stringify({ email, password }) });
  if (!res) return { ok: false, reason: "unavailable" };
  if (res.status === 400 || res.status === 401 || res.status === 422) return { ok: false, reason: "wrong" };
  if (!res.ok) return { ok: false, reason: "unavailable" };
  const tokens = tokensFrom(await res.json().catch(() => null));
  if (!tokens) return { ok: false, reason: "unavailable" };
  const user = await userFor(tokens.access);
  if (!user) {
    await signOut(tokens.access);
    return { ok: false, reason: "not-admin" };
  }
  return { ok: true, tokens };
}

/** The signed-in admin for an access token, or null (expired, revoked, or not in the admins table). */
export async function userFor(access: string | undefined): Promise<AdminUser | null> {
  if (!access) return null;
  if (testMode) return access === TEST_ACCESS ? { id: TEST_ADMIN.id, email: TEST_ADMIN.email } : null;
  const res = await auth("user", { token: access });
  if (!res || !res.ok) return null;
  const u = (await res.json().catch(() => null)) as { id?: unknown; email?: unknown } | null;
  if (!u || typeof u.id !== "string") return null;
  if (!(await isAdmin(u.id))) return null;
  return { id: u.id, email: typeof u.email === "string" ? u.email : "" };
}

export async function refreshTokens(refresh: string | undefined): Promise<Tokens | null> {
  if (!refresh) return null;
  if (testMode) return refresh === TEST_REFRESH ? { access: TEST_ACCESS, refresh: TEST_REFRESH, expiresIn: 3600 } : null;
  const res = await auth("token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: refresh }) });
  if (!res || !res.ok) return null;
  return tokensFrom(await res.json().catch(() => null));
}

/** Ends the session on Supabase too, so a copied refresh token stops working. */
export async function signOut(access: string | undefined): Promise<void> {
  if (!access || testMode) return;
  await auth("logout?scope=local", { method: "POST", token: access });
}

export function cookieOptions(maxAge: number) {
  return { httpOnly: true, secure: true, sameSite: "strict" as const, path: "/", maxAge };
}

/** Only paths inside /admin may be a "next" target, so a link can never bounce the owner to another site. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/admin") || next.startsWith("//") || /[\\\s]/.test(next)) return "/admin";
  return next;
}
