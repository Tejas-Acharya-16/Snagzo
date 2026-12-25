import { z } from "zod";
import { api, json, readBody } from "@/lib/server/http";
import { adminCheck } from "@/lib/server/admin/route";
import { data } from "@/lib/server/admin/service";

export const dynamic = "force-dynamic";

const Body = z.object({ id: z.string().regex(/^[a-z0-9-]{3,32}$/), units: z.number().int().min(0).max(100_000).nullable() });

/** The private count of one size. Stored in the database only; shoppers never see it. */
export const POST = api("admin-stock", async (req) => {
  const who = await adminCheck(req);
  if (!who.ok) return who.res;
  const body = await readBody(req, Body);
  if (!body.ok) return body.res;
  const d = data();
  if (!d) return json({ error: "The database is not connected yet (docs/ADMIN.md)." }, 503);
  await d.setStock(body.data.id, body.data.units);
  return json({ ok: true });
});
