import { describe, expect, it } from "vitest";
import raw from "@/data/products.json";
import { ProductSchema, priceOf, type Product } from "@/lib/products";
import { listingProblems, priceChangeProblem } from "@/lib/listingRules";
import {
  ModelInput, applyModel, applyStatus, buildModel, decodePhoto, inputFor, listingSig, modelsFrom, newModelKey, slug,
} from "@/lib/server/admin/listings";
import { GitHubCatalogue, MemoryCatalogue, formatProducts } from "@/lib/server/admin/catalogue";
import { MemoryAdminData, indiaDay } from "@/lib/server/admin/data";
import { adminConfigured, safeNext } from "@/lib/server/admin/auth";
import { countedPath, deviceOf, fingerprint, isBot, referrerHost } from "@/lib/server/analytics";

const catalogue = (raw as unknown[]).map((p) => ProductSchema.parse(p));

// A tiny valid WebP header ("RIFF....WEBP") padded to look like a photo, and a JPEG.
const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 "), Buffer.alloc(200, 7)]).toString("base64");
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 3)]).toString("base64");

function input(over: Partial<ModelInput> = {}): ModelInput {
  return ModelInput.parse({
    editing: null,
    brand: "Levi's", title: "511 slim jeans, mid blue", category: "jeans", fit: "men", material: "98% cotton", origin: "Bangladesh",
    mrp: 3999, grade: "small", off: 75, note: null, many: true,
    sizes: [
      { size: "30", status: "available", units: 4, measurements: { waist: 39, length: 104 } },
      { size: "32", status: "available", units: null, measurements: {} },
    ],
    photos: [{ upload: webp }, { upload: webp }, { upload: jpeg }],
    label: 1,
    flaws: [{ image: 2, x: 40, y: 60, at: { x: 52, y: 70 }, note: "A pulled thread on the left leg, about 1 cm.", side: "outside", fix: "thread" }],
    ...over,
  });
}

let n = 0;
const rand = () => `r${++n}`;
const NOW = "2026-12-26T10:00:00.000Z";

describe("admin: building listings from the form", () => {
  it("makes one listing per size, tied by a group, with the photos in the first size's folder", () => {
    const r = buildModel(input(), catalogue, NOW, rand);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.key).toBe("levis-511-slim-jeans-mid");
    expect(r.listings.map((p) => p.id)).toEqual(["levis-511-slim-jeans-mid-30", "levis-511-slim-jeans-mid-32"]);
    expect(r.listings.every((p) => p.group === r.key && p.stock === "many" && !p.sample && p.aspect === 1.25)).toBe(true);
    expect(r.listings[0]!.photosFrom).toBeNull();
    expect(r.listings[1]!.photosFrom).toBe("levis-511-slim-jeans-mid-30");
    expect(r.files.map((f) => f.path)).toEqual([
      "public/products/levis-511-slim-jeans-mid-30/1-front-r1.webp",
      "public/products/levis-511-slim-jeans-mid-30/2-label-r2.webp",
      "public/products/levis-511-slim-jeans-mid-30/3-photo-r3.jpg",
    ]);
    expect(r.listings[0]!.labelPhoto).toBe("2-label-r2.webp");
    expect(r.units).toEqual({ "levis-511-slim-jeans-mid-30": 4, "levis-511-slim-jeans-mid-32": null });
    expect(priceOf(r.listings[0]!)).toBe(999);
  });

  it("uses the model key itself for a piece in one size", () => {
    const r = buildModel(input({ sizes: [{ size: "m", status: "available", units: null, measurements: {} }], many: false }), catalogue, NOW, rand);
    expect(r.ok && r.listings.map((p) => [p.id, p.size, p.group, p.stock])).toEqual([["levis-511-slim-jeans-mid", "M", null, "one"]]);
  });

  it("refuses what the shop's rules refuse", () => {
    const noSize = buildModel(input({ flaws: [{ image: 2, x: 1, y: 1, at: { x: 1, y: 1 }, note: "A small pulled thread on the leg.", side: "outside", fix: null }] }), catalogue, NOW, rand);
    expect(noSize.ok).toBe(false);
    expect(!noSize.ok && noSize.problems.join(" ")).toMatch(/size in mm or cm/);

    const onFront = buildModel(input({ flaws: [{ image: 0, x: 1, y: 1, at: null, note: "A small pulled thread, 1 cm.", side: "outside", fix: null }] }), catalogue, NOW, rand);
    expect(!onFront.ok && onFront.problems.join(" ")).toMatch(/photo 1 must be the clean piece/);
    expect(!onFront.ok && onFront.problems.join(" ")).toMatch(/no "at"/);

    const dupe = buildModel(input({ sizes: [
      { size: "M", status: "available", units: null, measurements: {} },
      { size: "m", status: "sold", units: null, measurements: {} },
    ] }), catalogue, NOW, rand);
    expect(!dupe.ok && dupe.problems).toContain("Each size can be added once.");

    const bad = buildModel(input({ photos: [{ upload: webp }, { upload: webp }, { upload: Buffer.from("<svg/>".repeat(30)).toString("base64") }] }), catalogue, NOW, rand);
    expect(!bad.ok && bad.problems.join(" ")).toMatch(/Photo 3: .*format/);
  });

  it("edits a model in place: ids, folder and date stay; a new size joins the group", () => {
    const first = buildModel(input(), catalogue, NOW, rand);
    if (!first.ok) throw new Error("setup");
    const after = applyModel(raw as unknown[], first.listings, first.replaced).map((p) => ProductSchema.parse(p));
    const model = modelsFrom(after).find((m) => m.key === first.key)!;
    const form = inputFor(model, { "levis-511-slim-jeans-mid-30": 4 });
    expect(form.sizes[0]!.units).toBe(4);
    expect(form.photos[0]).toEqual({ keep: expect.stringMatching(/^1-front-r\d+\.webp$/) });

    const edited = buildModel({
      ...form,
      off: 78,
      sizes: [...form.sizes, { size: "34", status: "available", units: 2, measurements: {} }],
      photos: [...form.photos, { upload: webp }],
    }, after, "2027-01-02T00:00:00.000Z", rand);
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.listings.map((p) => p.id)).toEqual(["levis-511-slim-jeans-mid-30", "levis-511-slim-jeans-mid-32", "levis-511-slim-jeans-mid-34"]);
    expect(edited.listings[0]!.addedAt).toBe(NOW);
    expect(edited.listings[2]!.addedAt).toBe("2027-01-02T00:00:00.000Z");
    expect(edited.files[0]!.path).toMatch(/^public\/products\/levis-511-slim-jeans-mid-30\/4-photo-r\d+\.webp$/);
    expect(edited.replaced).toHaveLength(2);
  });

  it("never raises a listed price or changes its tag price, and never drops a listed size", () => {
    const first = buildModel(input(), catalogue, NOW, rand);
    if (!first.ok) throw new Error("setup");
    const after = applyModel(raw as unknown[], first.listings, first.replaced).map((p) => ProductSchema.parse(p));
    const form = inputFor(modelsFrom(after).find((m) => m.key === first.key)!, {});
    const raised = buildModel({ ...form, off: 72 }, after, NOW, rand);
    expect(!raised.ok && raised.problems.join(" ")).toMatch(/can only go down/);
    const tag = buildModel({ ...form, mrp: 4999 }, after, NOW, rand);
    expect(!tag.ok && tag.problems.join(" ")).toMatch(/tag price of a listed piece/);
    const dropped = buildModel({ ...form, sizes: form.sizes.slice(0, 1) }, after, NOW, rand);
    expect(!dropped.ok && dropped.problems.join(" ")).toMatch(/can't be removed/);
  });

  it("refuses to edit a model that is gone, and a photo that is not the model's", () => {
    expect(buildModel(input({ editing: "nope-nope" }), catalogue, NOW, rand)).toEqual({ ok: false, problems: ["This piece is no longer in the catalogue. Reload the page."] });
    const hoalen = modelsFrom(catalogue).find((m) => m.key.startsWith("hoalen"))!;
    const form = inputFor(hoalen, {});
    const r = buildModel({ ...form, photos: [{ keep: "elsewhere.webp" }, ...form.photos.slice(1)] }, catalogue, NOW, rand);
    expect(!r.ok && r.problems.join(" ")).toMatch(/not one of this piece's photos/);
  });

  it("saving an existing listing unchanged gives the same listing back", () => {
    const hoalen = modelsFrom(catalogue).find((m) => m.key.startsWith("hoalen"))!;
    const r = buildModel(inputFor(hoalen, {}), catalogue, NOW, rand);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (const p of r.listings) {
      const before = catalogue.find((x) => x.id === p.id)!;
      expect(listingSig(p)).toBe(listingSig(before));
    }
  });
});

describe("admin: catalogue file changes", () => {
  it("puts a new model at the top and an edited model where it was", () => {
    const a = { id: "aaa" }, b = { id: "bbb" }, c = { id: "ccc" };
    const listing = (id: string) => ({ id }) as unknown as Product;
    expect(applyModel([a, b, c], [listing("new")], [])).toEqual([{ id: "new" }, a, b, c]);
    expect(applyModel([a, b, c], [listing("bbb"), listing("bbb-2")], ["bbb"])).toEqual([a, { id: "bbb" }, { id: "bbb-2" }, c]);
  });
  it("switches one listing's status and leaves the rest alone", () => {
    const list = [{ id: "aaa", status: "available" }, { id: "bbb", status: "available" }];
    expect(applyStatus(list, "bbb", "sold")).toEqual([{ id: "aaa", status: "available" }, { id: "bbb", status: "sold" }]);
    expect(applyStatus(list, "zzz", "sold")).toBeNull();
  });
  it("writes products.json the way it is written by hand", () => {
    expect(formatProducts([{ id: "a" }])).toBe('[\n  {\n    "id": "a"\n  }\n]\n');
  });
  it("makes short, unique keys", () => {
    expect(slug("U.S. Polo Assn. Polo T-shirt, navy")).toBe("us-polo-assn-polo-t-shirt-navy");
    expect(newModelKey("Zara", "Blazer", new Set(["zara-blazer"]))).toBe("zara-blazer-2");
    expect(newModelKey("Zara", "Blazer", new Set(["zara-blazer-m"]))).toBe("zara-blazer-2");
    expect(newModelKey("A very long brand name", "and an even longer title for it", new Set()).length).toBeLessThanOrEqual(24);
  });
});

describe("admin: photos", () => {
  it("accepts WebP and JPEG only, and nothing too large", () => {
    expect(typeof decodePhoto(webp) === "object" && (decodePhoto(webp) as { ext: string }).ext).toBe("webp");
    expect((decodePhoto(`data:image/jpeg;base64,${jpeg}`) as { ext: string }).ext).toBe("jpg");
    expect(decodePhoto("not base64 !!")).toMatch(/did not upload/);
    expect(decodePhoto(Buffer.alloc(720 * 1024).toString("base64"))).toMatch(/over 700 KB/);
  });
});

describe("listing rules", () => {
  it("are the same rules npm run validate uses", () => {
    const p = catalogue.find((x) => !x.sample)!;
    expect(listingProblems(p, () => 1000)).toEqual([]);
    expect(listingProblems(p, () => null).join(" ")).toMatch(/missing image/);
    expect(listingProblems(p, () => 900 * 1024).join(" ")).toMatch(/over 700 KB/);
  });
  it("allow a lower price and refuse a higher one", () => {
    const p = catalogue.find((x) => !x.sample)!;
    const tagged = { ...p, mrp: 3999, off: 75, price: null };
    expect(priceChangeProblem(tagged, { ...tagged, off: 76 })).toBeNull();
    expect(priceChangeProblem(tagged, { ...tagged, off: 74 })).toMatch(/only go down/);
    const set = { ...p, mrp: null, off: null, price: 799 };
    expect(priceChangeProblem(set, { ...set, price: 749 })).toBeNull();
    expect(priceChangeProblem(set, { ...set, price: 899 })).toMatch(/only go down/);
    expect(priceChangeProblem(set, tagged)).toMatch(/set price can't get a tag price/);
  });
});

describe("admin: saving to GitHub", () => {
  type Call = { url: string; method: string; body?: unknown };
  function fakeGitHub(opts: { refMovesOnce?: boolean } = {}) {
    const calls: Call[] = [];
    let head = "c1";
    let moved = false;
    const files: Record<string, string> = { c1: JSON.stringify([{ id: "aaa" }]), c2: JSON.stringify([{ id: "zzz" }, { id: "aaa" }]) };
    const fetchFn = (async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url: url.replace("https://api.github.com/repos/o/r/", ""), method, body });
      const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
      if (url.endsWith("git/ref/heads/main")) return ok({ object: { sha: head } });
      if (url.includes("contents/src/data/products.json")) return ok({ content: Buffer.from(files[url.split("ref=")[1]!]!).toString("base64"), encoding: "base64" });
      if (url.endsWith("git/blobs")) return ok({ sha: "blob1" }, 201);
      if (url.includes("git/commits/")) return ok({ tree: { sha: "tree-" + url.split("/").pop() } });
      if (url.endsWith("git/trees")) return ok({ sha: "newtree" }, 201);
      if (url.endsWith("git/commits")) return ok({ sha: "newcommit" }, 201);
      if (url.endsWith("git/refs/heads/main")) {
        if (opts.refMovesOnce && !moved) { moved = true; head = "c2"; return ok({ message: "not a fast forward" }, 422); }
        return ok({ ref: "refs/heads/main" });
      }
      return ok({}, 404);
    }) as unknown as typeof fetch;
    return { calls, fetchFn };
  }

  it("uploads photos, writes products.json and moves the branch in one commit", async () => {
    const gh = fakeGitHub();
    const repo = new GitHubCatalogue("t", "o/r", "main", gh.fetchFn);
    const out = await repo.save("Admin: add", (list) => [{ id: "new" }, ...list], [{ path: "public/products/x/1.webp", base64: webp }]);
    expect(out.commit).toBe("newcommit");
    const tree = gh.calls.find((c) => c.url === "git/trees")!.body as { base_tree: string; tree: { path: string; content?: string }[] };
    expect(tree.base_tree).toBe("tree-c1");
    expect(tree.tree.map((t) => t.path)).toEqual(["public/products/x/1.webp", "src/data/products.json"]);
    expect(JSON.parse(tree.tree[1]!.content!)).toEqual([{ id: "new" }, { id: "aaa" }]);
    const ref = gh.calls.find((c) => c.method === "PATCH")!.body as { force: boolean };
    expect(ref.force).toBe(false);
  });

  it("starts again on top of a change someone else pushed meanwhile, without losing it", async () => {
    const gh = fakeGitHub({ refMovesOnce: true });
    const repo = new GitHubCatalogue("t", "o/r", "main", gh.fetchFn);
    await repo.save("Admin: add", (list) => [{ id: "new" }, ...list], []);
    const trees = gh.calls.filter((c) => c.url === "git/trees").map((c) => JSON.parse((c.body as { tree: { content: string }[] }).tree[0]!.content));
    expect(trees).toEqual([[{ id: "new" }, { id: "aaa" }], [{ id: "new" }, { id: "zzz" }, { id: "aaa" }]]);
    expect(gh.calls.filter((c) => c.url === "git/blobs")).toHaveLength(0);
  });

  it("says when the token is missing or wrong", async () => {
    const repo = new GitHubCatalogue("t", "o/r", "main", (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch);
    await expect(repo.read()).rejects.toMatchObject({ kind: "not-set-up" });
  });

  it("keeps changes in memory in test mode", async () => {
    const repo = new MemoryCatalogue([{ id: "aaa" }]);
    await repo.save("m", (l) => [...l, { id: "bbb" }], [{ path: "p", base64: "" }]);
    expect((await repo.read()).products).toEqual([{ id: "aaa" }, { id: "bbb" }]);
    expect(repo.commits).toEqual([{ message: "m", files: ["p"] }]);
  });
});

describe("admin: visitor count", () => {
  it("leaves out bots and link previews", () => {
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(true);
    expect(isBot("WhatsApp/2.23.20.0 A")).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot("Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36")).toBe(false);
  });
  it("tells phones, tablets and computers apart", () => {
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; SM-A546E) Chrome/131.0 Mobile Safari/537.36")).toBe("phone");
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148")).toBe("phone");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; SM-X710) Chrome/131.0 Safari/537.36")).toBe("tablet");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36")).toBe("computer");
  });
  it("keeps only the site name of where a visitor came from", () => {
    expect(referrerHost("https://l.instagram.com/?u=https%3A%2F%2Fsnagzo", "snagzo.snagzoindia.workers.dev")).toBe("instagram.com");
    expect(referrerHost("android-app://com.instagram.android/", "x")).toBe("instagram.com");
    expect(referrerHost("https://www.google.com/", "x")).toBe("google.com");
    expect(referrerHost("https://t.co/abc", "x")).toBe("x.com");
    expect(referrerHost("https://snagzo.snagzoindia.workers.dev/men", "snagzo.snagzoindia.workers.dev")).toBeNull();
    expect(referrerHost("javascript:alert(1)", "x")).toBeNull();
    expect(referrerHost(null, "x")).toBeNull();
  });
  it("counts shop pages only, without query strings", () => {
    expect(countedPath("/p/hoalen-overshirt-blue-m?ref=R-1")).toEqual({ path: "/p/hoalen-overshirt-blue-m", piece: "hoalen-overshirt-blue-m" });
    expect(countedPath("/men")).toEqual({ path: "/men", piece: null });
    expect(countedPath("/admin/orders")).toBeNull();
    expect(countedPath("/api/v")).toBeNull();
    expect(countedPath("//evil.example")).toBeNull();
    expect(countedPath("https://evil.example/")).toBeNull();
    expect(countedPath("/<script>")).toBeNull();
  });
  it("sends the database a one-way hash, never the address", async () => {
    const fp = await fingerprint("203.0.113.9", "Mozilla/5.0 test browser");
    expect(fp).toMatch(/^[0-9a-f]{64}$/);
    expect(fp).not.toContain("203");
    expect(await fingerprint("203.0.113.9", "Mozilla/5.0 test browser")).toBe(fp);
  });
});

describe("admin: numbers and fulfilment in memory (same rules as 008_admin.sql)", () => {
  it("adds up visitors once a day, orders, sales and top pieces", async () => {
    const d = new MemoryAdminData();
    const today = indiaDay();
    const orders = [
      { id: "S1", createdAt: new Date().toISOString(), status: "paid", payment: "prepaid", total: 799, items: [{ id: "a-m" }] },
      { id: "S2", createdAt: new Date().toISOString(), status: "cod_placed", payment: "cod", total: 799, items: [{ id: "a-m" }] },
      { id: "S3", createdAt: new Date().toISOString(), status: "pending_payment", payment: "prepaid", total: 799, items: [{ id: "a-l" }] },
    ];
    d.ordersFor = () => orders;
    d.setStatus = (id, s) => { orders.find((o) => o.id === id)!.status = s; };
    await d.recordView({ path: "/", piece: null, fp: "a".repeat(64), referrer: "instagram.com", device: "phone" });
    await d.recordView({ path: "/p/a-m", piece: "a-m", fp: "a".repeat(64), referrer: null, device: "phone" });
    await d.recordView({ path: "/p/a-m", piece: "a-m", fp: "b".repeat(64), referrer: null, device: "computer" });
    const dash = await d.dashboard(indiaDay(Date.now() - 6 * 86_400_000), today);
    expect(dash).toMatchObject({ visitors: 2, views: 3, orders: 2, revenue: 1598, prepaid: 1, cod: 1 });
    expect(dash.daily).toHaveLength(7);
    expect(dash.pieces_viewed[0]).toEqual({ id: "a-m", views: 2, visitors: 2 });
    expect(dash.pieces_ordered[0]).toEqual({ id: "a-m", orders: 2 });
    expect(dash.referrers).toEqual([{ host: "instagram.com", visitors: 1 }]);
    expect(dash.devices).toEqual({ phone: 1, computer: 1 });

    expect(await d.moveOrder("S1", "ship", "paid", "me")).toBe("bad");
    expect(await d.moveOrder("S1", "pack", "cod_placed", "me")).toBe("stale");
    expect(await d.moveOrder("S1", "pack", "paid", "me")).toBe("ok");
    expect(await d.moveOrder("S1", "ship", "packed", "me", "Shiprocket", "")).toBe("bad");
    expect(await d.moveOrder("S1", "ship", "packed", "me", "Shiprocket", "SR1")).toBe("ok");
    expect(await d.shipments(["S1", "S2"])).toEqual({ S1: { courier: "Shiprocket", tracking: "SR1" } });
    expect(await d.moveOrder("nope", "pack", "paid", "me")).toBe("missing");
  });
});

describe("admin: sign-in safety", () => {
  it("only sends the owner back to admin pages after sign-in", () => {
    expect(safeNext("/admin/orders")).toBe("/admin/orders");
    expect(safeNext("https://evil.example")).toBe("/admin");
    expect(safeNext("//evil.example")).toBe("/admin");
    expect(safeNext("/admin\\@evil")).toBe("/admin");
    expect(safeNext(null)).toBe("/admin");
  });
  it("is off until the database secrets exist", () => {
    expect(adminConfigured()).toBe(false);
  });
});

describe("admin: set price (no tag price shown)", () => {
  it("lists a piece at a set price with no tag price or discount", () => {
    const r = buildModel(input({ mrp: null, off: null, price: 799 }), catalogue, NOW, rand);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.listings.every((p) => p.mrp === null && p.off === null && p.price === 799 && priceOf(p) === 799)).toBe(true);
  });
  it("needs one or the other, not both or neither", () => {
    expect(ModelInput.safeParse({ ...input(), mrp: 3999, off: 75, price: 799 }).success).toBe(false);
    expect(ModelInput.safeParse({ ...input(), mrp: null, off: null, price: null }).success).toBe(false);
  });
});
