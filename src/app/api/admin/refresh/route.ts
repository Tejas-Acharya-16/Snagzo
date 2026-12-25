import { cookies } from "next/headers";
import { ACCESS_COOKIE, REFRESH_COOKIE, REFRESH_MAX_AGE, cookieOptions, refreshTokens, safeNext, userFor } from "@/lib/server/admin/auth";
import { api } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** The admin session ran out: renew it with the refresh cookie and go back, or go to sign-in. */
export const GET = api("admin-refresh", async (req) => {
  const url = new URL(req.url);
  const next = safeNext(url.searchParams.get("next"));
  const jar = await cookies();
  const tokens = await refreshTokens(jar.get(REFRESH_COOKIE)?.value);
  const go = (path: string) => new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });
  if (!tokens || !(await userFor(tokens.access))) {
    jar.delete(ACCESS_COOKIE);
    jar.delete(REFRESH_COOKIE);
    return go(`/admin/login?next=${encodeURIComponent(next)}`);
  }
  jar.set(ACCESS_COOKIE, tokens.access, cookieOptions(tokens.expiresIn));
  jar.set(REFRESH_COOKIE, tokens.refresh, cookieOptions(REFRESH_MAX_AGE));
  return go(next);
});
