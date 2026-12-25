import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// The installable web app on the real build: manifest, service worker, offline page and the install card.
// Pictures of the install flow go to e2e-shots/pwa (uploaded by CI so the owner can see them).
const SHOTS = "e2e-shots/pwa";
const PHONE = { width: 390, height: 844 };
const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";

/** Waits until the service worker controls the page. */
async function controlled(page: Page) {
  await page.waitForFunction(async () => {
    await navigator.serviceWorker.ready;
    return !!navigator.serviceWorker.controller;
  }, undefined, { timeout: 15_000 }).catch(async () => {
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 15_000 });
  });
}

/** Opens a page and waits until it has counted itself (the card waits for the second page of a visit). */
async function visit(page: Page, path: string) {
  await page.goto(path);
  await page.waitForFunction(() => Number(sessionStorage.getItem("snagzo:views:v1")) > 0);
}

/** Pretends to be Chrome offering an install, the way Android Chrome does once a site is installable. */
async function fakeInstallOffer(page: Page, outcome: "accepted" | "dismissed" = "dismissed") {
  await page.addInitScript((o) => {
    (window as unknown as { __prompted: number }).__prompted = 0;
    window.addEventListener("DOMContentLoaded", () => {
      const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & Record<string, unknown>;
      e.prompt = async () => void ((window as unknown as { __prompted: number }).__prompted += 1);
      e.userChoice = Promise.resolve({ outcome: o });
      window.dispatchEvent(e);
    });
  }, outcome);
}

test("Chrome finds the store installable: manifest, icons, iPhone tags", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", /manifest\.webmanifest/);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0D100E");
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "Snagzo");

  const res = await page.request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest).toMatchObject({ name: "Snagzo", display: "standalone", start_url: "/" });
  for (const icon of [...manifest.icons, ...manifest.screenshots]) expect((await page.request.get(icon.src)).ok(), icon.src).toBe(true);

  await controlled(page);
  const cdp = await page.context().newCDPSession(page);
  const { errors } = await cdp.send("Page.getAppManifest");
  expect(errors).toEqual([]);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  // a test browser is a private window; Chrome reports that, and it says nothing about the site
  const real = installabilityErrors.filter((e) => e.errorId !== "in-incognito");
  expect(real).toEqual([]);
});

test("service worker: live pages online, offline page without a connection, never an old checkout", async ({ page, context }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/faq");
  await controlled(page);
  await page.goto("/faq"); // now through the worker, so a copy is kept
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Questions");

  const sw = await page.request.get("/sw.js");
  expect(sw.headers()["cache-control"]).toContain("no-cache");
  expect(await sw.text()).toContain('networkOnly":["/api/","/checkout","/bag","/order"');

  await context.setOffline(true);
  await page.goto("/shop");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You are offline");
  await page.screenshot({ path: `${SHOTS}/offline-page.jpg`, quality: 80 });
  await page.goto("/checkout");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You are offline");
  await page.goto("/faq");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Questions");

  await context.setOffline(false);
  await page.goto("/shop");
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("You are offline");
  // the API is never answered from a cache
  const cached = await page.evaluate(async () => {
    const paths: string[] = [];
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) paths.push(new URL(r.url).pathname);
    return paths;
  });
  expect(cached).toContain("/offline");
  expect(cached.filter((p) => /^\/(api|checkout|bag|order)/.test(p))).toEqual([]);
});

test("Android: the install card waits for a second page, installs on a tap, and stays away after Not now", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await fakeInstallOffer(page);
  await visit(page, "/");
  await expect(page.locator(".install-card")).toHaveCount(0); // not on the first page
  await page.getByRole("navigation", { name: "Quick links" }).getByRole("link", { name: "Men", exact: true }).click();
  const card = page.getByRole("region", { name: "Add Snagzo to your home screen" });
  await expect(card).toBeVisible();
  await expect(card).toContainText("No app store needed");
  // it sits above the tab bar and the chat button, not on them
  const box = (await card.boundingBox())!;
  const tabs = (await page.locator(".tabbar").boundingBox())!;
  const chat = (await page.locator(".chat-fab").boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(tabs.y);
  expect(box.y + box.height).toBeLessThanOrEqual(chat.y);
  await page.screenshot({ path: `${SHOTS}/android-install-card.jpg`, quality: 80 });
  const axe = await new AxeBuilder({ page }).include(".install-card").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  await card.getByRole("button", { name: "Add to home screen" }).click();
  await expect(card).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __prompted: number }).__prompted)).toBe(1);

  // dismissed in Chrome's own sheet counts as "not now": quiet on the next pages
  await page.goto("/women");
  await page.goto("/shop");
  await expect(page.locator(".install-card")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("snagzo:install:v1"))).toMatch(/^\d+$/);
});

test("Android: Not now hides the card for good this month; never on product or checkout pages", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await fakeInstallOffer(page);
  await page.goto("/");
  await page.goto("/p/smp-jeans-indigo");
  await expect(page.locator(".install-card")).toHaveCount(0);
  await page.goto("/checkout");
  await expect(page.locator(".install-card")).toHaveCount(0);
  await page.goto("/offers");
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.locator(".install-card")).toHaveCount(0);
  await page.goto("/men");
  await expect(page.locator(".install-card")).toHaveCount(0);
});

test("iPhone Safari: a Share, then Add to Home Screen tip", async ({ browser }) => {
  const context = await browser.newContext({ userAgent: IPHONE_SAFARI, viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await visit(page, "/");
  await page.goto("/women");
  const card = page.getByRole("region", { name: "Add Snagzo to your home screen" });
  await expect(card).toContainText("Tap Share");
  await expect(card).toContainText("then Add to Home Screen");
  await page.screenshot({ path: `${SHOTS}/iphone-add-to-home-screen.jpg`, quality: 80 });
  await card.getByRole("button", { name: "Got it" }).click();
  await page.goto("/shop");
  await expect(page.locator(".install-card")).toHaveCount(0);
  await context.close();
});

test("desktop: the card sits bottom left, clear of the chat button", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await fakeInstallOffer(page);
  await visit(page, "/");
  await page.goto("/grades");
  const card = page.locator(".install-card");
  await expect(card).toBeVisible();
  const box = (await card.boundingBox())!;
  const chat = (await page.locator(".chat-fab").boundingBox())!;
  expect(box.x + box.width).toBeLessThan(chat.x);
  await page.screenshot({ path: `${SHOTS}/desktop-install-card.jpg`, quality: 80 });
});
