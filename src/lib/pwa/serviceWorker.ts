/**
 * The service worker that makes Snagzo installable and gives it an offline page (served at /sw.js).
 *
 * Rules, safest first:
 * - Money, orders and personal details always go to the network: /api, /checkout, /bag, /order and every
 *   non-GET request are never answered from a cache. Razorpay and anything else on another origin is not touched.
 * - Pages always come from the network first, so prices, stock and offers are never stale. Only a few pages with
 *   no prices or stock on them (FAQ, grades, guarantee, policies) keep a copy for reading offline.
 * - Build files (/_next/static, names change every build) and fonts are cached once and reused.
 * - Banner and sample pictures are shown from the cache and refreshed in the background.
 * - With no connection, a page that has no saved copy shows /offline.
 *
 * A new deploy stamps a new VERSION, so the browser installs the new worker on its next check; it takes over at
 * once (skipWaiting + clients.claim) and drops the old saved pages. Nobody stays on an old version, because pages
 * never came from the cache while online in the first place.
 *
 * To switch it off in an emergency: set PWA_KILL_SWITCH to true and deploy. Every visitor's worker then empties
 * its caches and unregisters itself on the next visit.
 */

export const PWA_KILL_SWITCH = false;

export const SW_RULES = {
  offline: "/offline",
  /** never answered from a cache, not even offline (they get the offline page instead of an old copy) */
  networkOnly: ["/api/", "/checkout", "/bag", "/order", "/refer", "/admin", "/sw.js", "/manifest.webmanifest"],
  /** pages with no prices or stock: a copy is kept so they can be read offline */
  readOffline: ["/faq", "/grades", "/guarantee", "/about", "/small-flaw", "/policies/"],
  /** cache once, reuse (their names change when their content does, or they hardly change) */
  staticFiles: ["/_next/static/", "/fonts/"],
  /** shown from the cache, refreshed in the background */
  pictures: ["/look/", "/sample/"],
  maxStatic: 150,
  maxPictures: 60,
} as const;

/** The worker's source code, with the build's version stamped in. Plain ES2020, no imports. */
export function serviceWorkerScript(version: string, killSwitch = PWA_KILL_SWITCH): string {
  const v = JSON.stringify(String(version).replace(/[^\w.-]/g, "").slice(0, 40) || "dev");
  if (killSwitch) {
    return `// Snagzo service worker: switched off. Empties its caches and unregisters.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith("snagzo-")) await caches.delete(key);
    await self.registration.unregister();
  })());
});
`;
  }
  return `// Snagzo service worker, version ${v}. Generated from src/lib/pwa/serviceWorker.ts; read the rules there.
const VERSION = ${v};
const RULES = ${JSON.stringify(SW_RULES)};
const STATIC = "snagzo-static-v1";
const PICTURES = "snagzo-pictures-v1";
const PAGES = "snagzo-pages-" + VERSION;

const starts = (path, list) => list.some((p) => path === p.replace(/\\/$/, "") || path.startsWith(p));

/** What to do with a request: "page", "static", "picture" or null (leave it to the browser). */
function route(request) {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return null;
  if (request.mode === "navigate") return "page";
  // Next.js page data for in-app navigation: always live
  if (request.headers.get("RSC") || url.searchParams.has("_rsc")) return null;
  if (starts(url.pathname, RULES.networkOnly)) return null;
  if (starts(url.pathname, RULES.staticFiles)) return "static";
  if (starts(url.pathname, RULES.pictures) && request.destination === "image") return "picture";
  return null;
}

const storable = (res) =>
  res && res.ok && res.type === "basic" && !/no-store|private/i.test(res.headers.get("Cache-Control") || "") && !res.headers.has("Set-Cookie");

async function trim(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function page(event) {
  const url = new URL(event.request.url);
  const key = url.origin + url.pathname;
  const keep = starts(url.pathname, RULES.readOffline) && !starts(url.pathname, RULES.networkOnly);
  try {
    const res = (await event.preloadResponse) || (await fetch(event.request));
    if (keep && storable(res)) {
      const copy = res.clone();
      event.waitUntil(caches.open(PAGES).then((c) => c.put(key, copy)));
    }
    return res;
  } catch (err) {
    const cache = await caches.open(PAGES);
    const saved = keep ? await cache.match(key) : undefined;
    return saved || (await cache.match(RULES.offline)) ||
      new Response("You are offline. Check your connection and try again.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}

async function staticFile(event) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(event.request);
  if (hit) return hit;
  const res = await fetch(event.request);
  if (storable(res)) {
    const copy = res.clone();
    event.waitUntil(cache.put(event.request, copy).then(() => trim(STATIC, RULES.maxStatic)));
  }
  return res;
}

async function picture(event) {
  const cache = await caches.open(PICTURES);
  const hit = await cache.match(event.request);
  const fresh = fetch(event.request).then((res) => {
    if (storable(res)) {
      const copy = res.clone();
      return cache.put(event.request, copy).then(() => trim(PICTURES, RULES.maxPictures)).then(() => res);
    }
    return res;
  });
  if (hit) {
    event.waitUntil(fresh.catch(() => undefined));
    return hit;
  }
  return fresh;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    // the offline page and the files it needs (its CSS, script chunks and fonts)
    const res = await fetch(RULES.offline, { cache: "reload" });
    if (!res.ok) throw new Error("offline page missing");
    const html = await res.clone().text();
    await (await caches.open(PAGES)).put(RULES.offline, res);
    const files = new Set();
    for (const m of html.matchAll(/(?:href|src)="(\\/(?:_next\\/static|fonts)\\/[^"?#]+)"/g)) files.add(m[1]);
    const cache = await caches.open(STATIC);
    await Promise.all([...files].map((f) => cache.add(f).catch(() => undefined)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith("snagzo-pages-") && key !== PAGES) await caches.delete(key);
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const kind = route(event.request);
  if (kind === "page") event.respondWith(page(event));
  else if (kind === "static") event.respondWith(staticFile(event));
  else if (kind === "picture") event.respondWith(picture(event));
});

// Friday drop alerts: the push carries nothing; ask the shop what to say, and open the newest pieces on a tap.
self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let d = { title: "The Friday drop is live", body: "See what is new on Snagzo.", url: "/shop?sort=new" };
    try {
      const r = await fetch("/api/drops/latest", { cache: "no-store" });
      if (r.ok) d = Object.assign(d, await r.json());
    } catch (e) {}
    const url = typeof d.url === "string" && d.url.startsWith("/") && !d.url.startsWith("//") ? d.url : "/shop?sort=new";
    await self.registration.showNotification(String(d.title).slice(0, 60), { body: String(d.body).slice(0, 120), icon: "/icon1.png", badge: "/icon1.png", tag: "friday-drop", data: { url } });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/shop?sort=new";
  event.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) {
      if (new URL(c.url).origin === self.location.origin && "focus" in c) { await c.navigate(url); return c.focus(); }
    }
    return self.clients.openWindow(url);
  })());
});
`;
}
