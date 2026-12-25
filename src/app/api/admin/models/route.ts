import { api, json } from "@/lib/server/http";
import { adminCheck, readLarge } from "@/lib/server/admin/route";
import { ModelInput, applyModel, buildModel, listingSig } from "@/lib/server/admin/listings";
import { catalogueErrorMessage, currentCatalogue, data, repo } from "@/lib/server/admin/service";

export const dynamic = "force-dynamic";

const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, "0")).join("");

/** Add a new piece or save changes to one. One commit; the site rebuilds itself from it. */
export const POST = api("admin-models", async (req) => {
  const who = await adminCheck(req);
  if (!who.ok) return who.res;
  const body = await readLarge(req, ModelInput);
  if (!body.ok) return body.res;
  try {
    const r = repo();
    const { products } = await currentCatalogue(r);
    const built = buildModel(body.data, products, new Date().toISOString(), rand);
    if (!built.ok) return json({ error: "Please fix these first.", problems: built.problems }, 422);
    const verb = body.data.editing ? "Update" : "Add";
    const sizes = built.listings.map((p) => p.size).join(", ");
    const saved = await r.save(
      `Admin: ${verb.toLowerCase()} ${built.listings[0]!.brand} ${built.listings[0]!.title} (${sizes})\n\nSaved from /admin by ${who.user.email}.`,
      (raw) => applyModel(raw, built.listings, built.replaced),
      built.files,
    );
    // private counts go to the database only, never into the public repository
    const d = data();
    let countsSaved = true;
    if (d) {
      for (const [id, units] of Object.entries(built.units)) await d.setStock(id, units).catch(() => { countsSaved = false; });
    }
    return json({ ok: true, key: built.key, ids: built.listings.map((p) => p.id), sig: listingSig(built.listings[0]!), commit: saved.commit, countsSaved });
  } catch (e) {
    const m = catalogueErrorMessage(e);
    if (m) return json({ error: m.error }, m.status);
    throw e;
  }
});
