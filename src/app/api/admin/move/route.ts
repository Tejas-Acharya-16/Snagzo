import { z } from "zod";
import { api, json, readBody } from "@/lib/server/http";
import { adminCheck } from "@/lib/server/admin/route";
import { data } from "@/lib/server/admin/service";

export const dynamic = "force-dynamic";

const Body = z.object({
  id: z.string().min(3).max(40),
  action: z.enum(["pack", "ship", "deliver", "refunded"]),
  expected: z.string().min(3).max(20),
  courier: z.string().trim().max(60).optional(),
  tracking: z.string().trim().max(60).optional(),
});

const MESSAGES = {
  stale: "This order changed meanwhile. Reload to see where it is now.",
  bad: "That step isn't possible for this order.",
  missing: "That order wasn't found.",
} as const;

/** Packed, shipped, delivered, refunded: one step forward, only from the status the page showed. */
export const POST = api("admin-move", async (req) => {
  const who = await adminCheck(req);
  if (!who.ok) return who.res;
  const body = await readBody(req, Body);
  if (!body.ok) return body.res;
  const d = data();
  if (!d) return json({ error: "The database is not connected yet (docs/ADMIN.md)." }, 503);
  const { id, action, expected, courier, tracking } = body.data;
  if (action === "ship" && (!courier || !tracking)) return json({ error: "Add the courier and tracking number to mark it shipped." }, 400);
  const result = await d.moveOrder(id, action, expected, who.user.email, courier, tracking);
  if (result !== "ok") return json({ error: MESSAGES[result] }, result === "missing" ? 404 : 409);
  return json({ ok: true });
});
