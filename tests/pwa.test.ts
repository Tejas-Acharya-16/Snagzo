import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import sharp from "sharp";
import manifest from "@/app/manifest";
import { serviceWorkerScript, SW_RULES } from "@/lib/pwa/serviceWorker";
import { isQuiet, QUIET_DAYS, showsIosHint } from "@/components/AppInstall";

const ORIGIN = "https://snagzo.test";

describe("web app manifest", () => {
  const m = manifest();

  it("has what Chrome and Safari need to install the store", () => {
    expect(m).toMatchObject({ id: "/", name: "Snagzo", short_name: "Snagzo", start_url: "/", scope: "/", display: "standalone" });
    expect(m.theme_color).toBe("#0D100E");
    expect(m.short_name!.length).toBeLessThanOrEqual(12);
    const sizes = (purpose: string) => m.icons!.filter((i) => i.purpose === purpose).map((i) => i.sizes);
    expect(sizes("any")).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(sizes("maskable")).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  });

  it("points only at files that exist, at the sizes it says", async () => {
    const files = [...m.icons!, ...m.screenshots!, ...m.shortcuts!.flatMap((s) => s.icons ?? [])];
    for (const f of files) {
      const path = `public${f.src}`;
      expect(existsSync(path), path).toBe(true);
      const meta = await sharp(path).metadata();
      expect(`${meta.width}x${meta.height}`, path).toBe(f.sizes);
    }
  });

  it("has phone and computer screenshots for Android's richer install sheet", () => {
    const shots = m.screenshots!;
    expect(shots.some((s) => s.form_factor === "narrow")).toBe(true);
    expect(shots.some((s) => s.form_factor === "wide")).toBe(true);
    for (const s of shots) {
      const [w, h] = s.sizes!.split("x").map(Number) as [number, number];
      expect(Math.max(w, h) / Math.min(w, h)).toBeLessThanOrEqual(2.3);
      expect(s.label).toBeTruthy();
    }
  });

  it("shortcuts go to pages that exist", () => {
    for (const s of m.shortcuts!) expect(existsSync(`src/app${s.url}/page.tsx`), s.url).toBe(true);
  });
});

// ---- the service worker, run in a pretend browser ----

type Req = { method: string; url: string; mode: string; destination: string; headers: Headers };
type Res = Response;

function fakeWorld(online = { value: true }) {
  const stores = new Map<string, Map<string, Res>>();
  const key = (r: string | Req) => new URL(typeof r === "string" ? r : r.url, ORIGIN).href;
  const caches = {
    async open(name: string) {
      if (!stores.has(name)) stores.set(name, new Map());
      const s = stores.get(name)!;
      return {
        match: async (r: string | Req) => s.get(key(r))?.clone(),
        put: async (r: string | Req, res: Res) => void s.set(key(r), res),
        add: async (r: string) => void s.set(key(r), await fetchFn(r)),
        keys: async () => [...s.keys()],
        delete: async (k: string) => s.delete(key(k)),
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (n: string) => stores.delete(n),
  };
  const served: string[] = [];
  const fetchFn = async (r: string | Req): Promise<Res> => {
    if (!online.value) throw new TypeError("Failed to fetch");
    const url = new URL(key(r));
    served.push(url.pathname);
    if (url.pathname === "/offline") {
      return new Response('<link rel="stylesheet" href="/_next/static/css/a1.css"><script src="/_next/static/chunks/b2.js"></script>', {
        headers: { "Content-Type": "text/html" },
      });
    }
    const res = new Response(`network ${url.pathname}`, { headers: url.pathname === "/no-store" ? { "Cache-Control": "no-store" } : {} });
    Object.defineProperty(res, "type", { value: "basic" });
    return res;
  };
  const listeners: Record<string, (e: unknown) => void> = {};
  const self = {
    location: { origin: ORIGIN },
    registration: { navigationPreload: { enable: async () => undefined }, unregister: async () => true },
    clients: { claim: async () => undefined },
    skipWaiting: async () => undefined,
    addEventListener: (type: string, fn: (e: unknown) => void) => void (listeners[type] = fn),
  };
  return { stores, caches, fetchFn, listeners, self, served, online };
}

function boot(script = serviceWorkerScript("test-1")) {
  const w = fakeWorld();
  new Function("self", "caches", "fetch", "Response", "URL", script)(w.self, w.caches, w.fetchFn, Response, URL);
  const lifecycle = async (type: "install" | "activate") => {
    let job: Promise<unknown> = Promise.resolve();
    w.listeners[type]!({ waitUntil: (p: Promise<unknown>) => (job = p) });
    await job;
  };
  /** Sends one request through the worker. Returns null when the worker leaves it to the browser. */
  const request = async (path: string, o: Partial<Req> & { rsc?: boolean } = {}) => {
    const req: Req = {
      method: o.method ?? "GET",
      url: new URL(path, ORIGIN).href,
      mode: o.mode ?? "cors",
      destination: o.destination ?? "",
      headers: new Headers(o.rsc ? { RSC: "1" } : {}),
    };
    let answer: Promise<Res> | null = null;
    const later: Promise<unknown>[] = [];
    w.listeners.fetch!({ request: req, preloadResponse: Promise.resolve(undefined), respondWith: (p: Promise<Res>) => (answer = p), waitUntil: (p: Promise<unknown>) => later.push(p) });
    if (!answer) return null;
    const res = await answer;
    await Promise.all(later);
    return res as Res;
  };
  const page = (path: string) => request(path, { mode: "navigate", destination: "document" });
  return { ...w, lifecycle, request, page };
}

describe("service worker", () => {
  it("saves the offline page and the files it needs when it installs", async () => {
    const sw = boot();
    await sw.lifecycle("install");
    expect([...sw.stores.get("snagzo-pages-test-1")!.keys()]).toEqual([`${ORIGIN}/offline`]);
    expect([...sw.stores.get("snagzo-static-v1")!.keys()].sort()).toEqual([`${ORIGIN}/_next/static/chunks/b2.js`, `${ORIGIN}/_next/static/css/a1.css`]);
  });

  it("never touches money, orders, personal details, other sites or page data", async () => {
    const sw = boot();
    for (const path of ["/api/quote", "/api/checkout", "/checkout", "/bag", "/order?id=SZ-1", "/refer", "/sw.js", "/manifest.webmanifest"]) {
      expect(await sw.request(path), path).toBeNull();
    }
    expect(await sw.request("/api/order", { method: "POST" })).toBeNull();
    expect(await sw.request("/checkout", { method: "POST", mode: "navigate" })).toBeNull();
    expect(await sw.request("https://checkout.razorpay.com/v1/checkout.js")).toBeNull();
    expect(await sw.request("/faq?_rsc=abc")).toBeNull();
    expect(await sw.request("/faq", { rsc: true })).toBeNull();
    expect(sw.stores.size).toBe(0);
  });

  it("always loads pages from the network while online, and keeps copies only of pages without prices", async () => {
    const sw = boot();
    await sw.lifecycle("install");
    for (const path of ["/", "/shop", "/p/smp-jeans-indigo", "/checkout", "/order", "/faq", "/policies/returns"]) {
      expect(await (await sw.page(path))!.text(), path).toBe(`network ${path}`);
    }
    const saved = [...sw.stores.get("snagzo-pages-test-1")!.keys()].map((k) => new URL(k).pathname).sort();
    expect(saved).toEqual(["/faq", "/offline", "/policies/returns"]);
  });

  it("offline: shows a saved copy if there is one, otherwise the offline page; never an old checkout", async () => {
    const sw = boot();
    await sw.lifecycle("install");
    await sw.page("/faq");
    await sw.page("/checkout");
    sw.online.value = false;
    expect(await (await sw.page("/faq?from=menu"))!.text()).toBe("network /faq");
    for (const path of ["/", "/p/smp-jeans-indigo", "/checkout", "/grades"]) {
      expect(await (await sw.page(path))!.text(), path).toContain("/_next/static/css/a1.css");
    }
  });

  it("does not keep a page the server marks no-store", async () => {
    // a policy page answered with no-store stays out of the cache
    const script = serviceWorkerScript("t").replace('readOffline":[', 'readOffline":["/no-store",');
    const sw2 = boot(script);
    await sw2.page("/no-store");
    expect(sw2.stores.get("snagzo-pages-t")?.size ?? 0).toBe(0);
  });

  it("reuses build files and fonts, and shows pictures from the cache while refreshing them", async () => {
    const sw = boot();
    await sw.request("/_next/static/chunks/c3.js");
    await sw.request("/_next/static/chunks/c3.js");
    expect(sw.served.filter((p) => p === "/_next/static/chunks/c3.js")).toHaveLength(1);
    await sw.request("/look/hero.webp", { destination: "image" });
    await sw.request("/fonts/archivo-latin.woff2");
    sw.online.value = false;
    expect(await (await sw.request("/look/hero.webp", { destination: "image" }))!.text()).toBe("network /look/hero.webp");
    expect(await (await sw.request("/fonts/archivo-latin.woff2"))!.text()).toBe("network /fonts/archivo-latin.woff2");
  });

  it("drops the last version's saved pages when a new version takes over", async () => {
    const old = boot(serviceWorkerScript("old"));
    await old.lifecycle("install");
    const sw = boot(serviceWorkerScript("new"));
    for (const [name, store] of old.stores) sw.stores.set(name, store);
    await sw.lifecycle("install");
    await sw.lifecycle("activate");
    expect([...sw.stores.keys()].sort()).toEqual(["snagzo-pages-new", "snagzo-static-v1"]);
  });

  it("stamps a safe version and has an off switch that empties the caches", async () => {
    expect(serviceWorkerScript('a"b;</script>')).toContain('const VERSION = "abscript";');
    const off = boot(serviceWorkerScript("x", true));
    off.stores.set("snagzo-static-v1", new Map());
    off.stores.set("other-app", new Map());
    await off.lifecycle("activate");
    expect([...off.stores.keys()]).toEqual(["other-app"]);
    expect(off.listeners.fetch).toBeUndefined();
  });

  it("lists the offline page and the never-cache pages that exist", () => {
    expect(existsSync("src/app/offline/page.tsx")).toBe(true);
    for (const p of ["/checkout", "/bag", "/order", "/refer"]) expect(existsSync(`src/app${p}/page.tsx`), p).toBe(true);
    expect(SW_RULES.networkOnly).toContain("/api/");
  });
});

describe("install hint", () => {
  const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
  it("shows the Share tip on iPhone browsers that can add to the home screen, not in app browsers", () => {
    expect(showsIosHint(SAFARI)).toBe(true);
    expect(showsIosHint(SAFARI.replace("Version/18.2", "CriOS/131.0"))).toBe(true);
    expect(showsIosHint("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15", 5)).toBe(true);
    expect(showsIosHint("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15", 0)).toBe(false);
    expect(showsIosHint(`${SAFARI} Instagram 360.0.0.0`)).toBe(false);
    expect(showsIosHint("Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS]")).toBe(false);
    expect(showsIosHint("Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36")).toBe(false);
  });

  it("stays quiet for 30 days after Not now, and for good after installing", () => {
    const now = Date.UTC(2026, 11, 25);
    expect(isQuiet(null, now)).toBe(false);
    expect(isQuiet("installed", now)).toBe(true);
    expect(isQuiet(String(now - (QUIET_DAYS - 1) * 86_400_000), now)).toBe(true);
    expect(isQuiet(String(now - (QUIET_DAYS + 1) * 86_400_000), now)).toBe(false);
    expect(isQuiet("garbage", now)).toBe(false);
  });
});
