import { z } from "zod";
import { api, json, readBody } from "@/lib/server/http";
import { adminCheck } from "@/lib/server/admin/route";
import { applyStatus } from "@/lib/server/admin/listings";
import { catalogueErrorMessage, repo } from "@/lib/server/admin/service";

export const dynamic = "force-dynamic";

const Body = z.object({ id: z.string().regex(/^[a-z0-9-]{3,32}$/), status: z.enum(["available", "sold"]) });

/** The sold-out switch for one size. */
export const POST = api("admin-status", async (req) => {
  const who = await adminCheck(req);
  if (!who.ok) return who.res;
  const body = await readBody(req, Body);
  if (!body.ok) return body.res;
  const { id, status } = body.data;
  try {
    let missing = false;
    const saved = await repo().save(
      `Admin: ${id} ${status === "sold" ? "sold out" : "back in stock"}\n\nSaved from /admin by ${who.user.email}.`,
      (raw) => {
        const next = applyStatus(raw, id, status);
        if (!next) { missing = true; return raw; }
        return next;
      },
      [],
    );
    if (missing) return json({ error: "That listing is not in the catalogue. Reload the page." }, 404);
    return json({ ok: true, commit: saved.commit });
  } catch (e) {
    const m = catalogueErrorMessage(e);
    if (m) return json({ error: m.error }, m.status);
    throw e;
  }
});
