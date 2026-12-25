import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCESS_COOKIE, REFRESH_COOKIE, userFor, type AdminUser } from "./auth";

/**
 * For admin pages (server components). Returns the signed-in admin, or sends the browser to refresh its session
 * (a route handler, because pages cannot set cookies) or to the sign-in page.
 */
export async function requireAdmin(path: string): Promise<AdminUser> {
  const jar = await cookies();
  const user = await userFor(jar.get(ACCESS_COOKIE)?.value);
  if (user) return user;
  const next = encodeURIComponent(path);
  if (jar.get(REFRESH_COOKIE)?.value) redirect(`/api/admin/refresh?next=${next}`);
  redirect(`/admin/login?next=${next}`);
}

/** For admin API routes: the admin, or null (the route answers 401). Never refreshes; the page does that. */
export async function adminFromRequest(): Promise<AdminUser | null> {
  const jar = await cookies();
  return userFor(jar.get(ACCESS_COOKIE)?.value);
}
