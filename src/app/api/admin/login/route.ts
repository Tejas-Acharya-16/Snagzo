import { cookies } from "next/headers";
import { z } from "zod";
import { ACCESS_COOKIE, REFRESH_COOKIE, REFRESH_MAX_AGE, adminConfigured, cookieOptions, signIn } from "@/lib/server/admin/auth";
import { api, json, logLine, overLimit, readBody, sameOrigin } from "@/lib/server/http";

export const dynamic = "force-dynamic";

const Body = z.object({ email: z.string().trim().email().max(200), password: z.string().min(1).max(200) });

export const POST = api("admin-login", async (req) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  if (await overLimit(req, "admin")) return json({ error: "Too many tries. Wait a minute and try again." }, 429);
  if (!adminConfigured()) return json({ error: "The admin page is not set up on this site yet (see docs/ADMIN.md)." }, 503);
  const body = await readBody(req, Body);
  if (!body.ok) return json({ error: "Enter your email and password." }, 400);
  const result = await signIn(body.data.email, body.data.password);
  if (!result.ok) {
    logLine("warn", { route: "admin-login", msg: "admin sign-in refused", reason: result.reason });
    if (result.reason === "unavailable") return json({ error: "Sign-in is not reachable right now. Try again in a minute." }, 503);
    // the same answer for a wrong password and for an account that is not an admin
    return json({ error: "That email and password don't open the admin page." }, 401);
  }
  const jar = await cookies();
  jar.set(ACCESS_COOKIE, result.tokens.access, cookieOptions(result.tokens.expiresIn));
  jar.set(REFRESH_COOKIE, result.tokens.refresh, cookieOptions(REFRESH_MAX_AGE));
  return json({ ok: true });
});
