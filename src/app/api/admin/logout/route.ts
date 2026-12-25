import { cookies } from "next/headers";
import { ACCESS_COOKIE, REFRESH_COOKIE, signOut } from "@/lib/server/admin/auth";
import { api, json, sameOrigin } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export const POST = api("admin-logout", async (req) => {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  const jar = await cookies();
  await signOut(jar.get(ACCESS_COOKIE)?.value);
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
  return json({ ok: true });
});
