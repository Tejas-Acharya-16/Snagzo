import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// The real build, as it ships today: preview mode, sample pieces, ordering closed.
const PAGES = ["/", "/men", "/women", "/shop", "/p/smp-jeans-indigo", "/grades", "/about", "/guarantee", "/offers", "/refer", "/policies/returns", "/bag", "/checkout"];

test("home: store front with men, women, budgets and new pieces, no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Branded drip. Up to 90% off.");
  await expect(page.getByRole("heading", { name: "Brand quality, checked by hand" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "The Snagzo Guarantee" })).toBeVisible();
  await expect(page.getByRole("note")).toContainText("samples");
  await expect(page.getByRole("heading", { name: /Trust us/ })).toBeVisible();
  await expect(page.getByRole("list", { name: "Men categories", exact: true }).getByRole("link", { name: "Jeans", exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Women categories" }).getByRole("link", { name: "Dresses", exact: true })).toBeVisible();
  // the first buyers' reviews sit right under the hero, with the real average
  const band = page.locator(".reviews-band");
  await expect(band.locator(".reviews li")).toHaveCount(5);
  await expect(band.locator(".rev-score")).toContainText("4.5");
  await expect(band).toContainText("Bought a piece? Rate it from your order page.");
  await expect(page.getByRole("link", { name: /4\.5.*buyer rating/ })).toBeVisible();
  // no head counts and no "friends" note on the page
  await expect(page.locator("body")).not.toContainText(/first \d+ buyers|ratings, \d+ reviews|before the site opened/);
  await expect(band.getByRole("img", { name: "4.5 out of 5" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shop by budget" })).toBeVisible();
  for (const p of ["/", "/p/smp-jeans-indigo", "/women", "/checkout"]) {
    await page.goto(p);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, p).toBeLessThanOrEqual(0);
  }
});

test("brand tags list only brands that are on the rack, and filter by brand", async ({ page }) => {
  await page.goto("/");
  const tags = page.locator(".brand-tags");
  await expect(tags.getByRole("link", { name: /Levi's/ })).toBeVisible();
  await expect(tags).not.toContainText("Sample Brand");
  await tags.getByRole("link", { name: /Levi's/ }).click();
  await expect(page).toHaveURL(/brand=levis/);
  await expect(page.getByRole("status")).toHaveText("3 pieces, 1 sold out");
  await expect(page.locator(".card-brand").first()).toHaveText("Levi's");
  await page.goto("/");
  for (const b of ["Puma", "U.S. Polo Assn.", "Adidas", "H&M", "Zara"]) await expect(tags).toContainText(b);
});

test("brand names are highlighted in the card text; nothing is painted on the photos", async ({ page }) => {
  await page.goto("/shop");
  const cards = page.locator(".card");
  const n = await cards.count();
  for (let i = 0; i < Math.min(n, 6); i++) {
    await expect(cards.nth(i).locator(".card-brand mark")).not.toBeEmpty();
    await expect(cards.nth(i).locator(".card-img .brand-hang, .card-img .stamp")).toHaveCount(0);
  }
  // sample pieces say so in the text under the photo
  await expect(page.locator(".card-sample").first()).toHaveText("Sample");
  await page.goto("/p/smp-joggers-black");
  await expect(page.locator(".gallery-slide .brand-hang")).toHaveCount(0);
});

test("phone: app-style tab bar and a 120-minute pill; product pages keep their buy bar instead", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const tabs = page.getByRole("navigation", { name: "Quick links" });
  await expect(tabs).toBeVisible();
  for (const t of ["Home", "Men", "Women", "All brands", "Bag"]) await expect(tabs.getByRole("link", { name: t, exact: true })).toBeVisible();
  await expect(page.locator(".speed-pill")).toHaveText("120 min");
  await expect(page.getByRole("heading", { name: "Shop the fit" })).toBeVisible();
  await tabs.getByRole("link", { name: "Women", exact: true }).click();
  await expect(page).toHaveURL(/\/women$/);
  await expect(tabs.getByRole("link", { name: "Women", exact: true })).toHaveAttribute("aria-current", "page");
  await page.goto("/p/smp-tee-grey");
  await expect(page.getByRole("navigation", { name: "Quick links" })).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Quick links" })).toBeHidden();
});

test("the New Year offer sits after the first pieces until it ends, with a code to copy", async ({ page }) => {
  await page.goto("/");
  const band = page.getByRole("region", { name: "New Year offer" });
  if (Date.now() > new Date("2027-01-05T23:59:59+05:30").getTime()) {
    await expect(band).toHaveCount(0);
    return;
  }
  await expect(band).toBeVisible();
  await expect(band).toContainText("Extra 10% off above ₹1,499");
  await expect(band.getByRole("button", { name: "Copy code NEWYEAR27" })).toBeVisible();
  // the New Year look at the top: a kicker, the code as a ticket that jumps to the band, and the offers row
  await expect(page.locator(".ny-kicker")).toContainText("New Year drop");
  const ticket = page.locator(".ny-ticket");
  await expect(ticket).toContainText("NEWYEAR27");
  await expect(ticket).toHaveAttribute("href", "#ny-offer");
  const row = page.getByRole("region", { name: "Offers right now" });
  for (const t of ["NEWYEAR27", "Buy 3", "WELCOME100", "Refer a friend"]) await expect(row).toContainText(t);
  // the themed tile wall leads with a price pill and ends with a link to every piece
  await expect(page.locator(".ny-cat-big .ny-cat-price")).toContainText(/from ₹\d+/);
  await expect(page.locator(".ny-cat-all a")).toHaveAttribute("href", "/shop");
  const y = async (sel: string) => (await page.locator(sel).first().boundingBox())!.y;
  expect(await y("#new-h")).toBeLessThan(await y(".festive"));
  expect(await y(".festive")).toBeLessThan(await y(".promise"));
});

test("refer and earn is high on the home page: both people get ₹100", async ({ page }) => {
  await page.goto("/");
  const band = page.getByRole("region", { name: /Refer a friend\. You both get ₹100\./ });
  await expect(band).toBeVisible();
  await expect(band).toContainText("first order over ₹799");
  await band.getByRole("link", { name: "How refer and earn works" }).click();
  await expect(page).toHaveURL(/\/refer$/);
});

test("a fix never adds days to delivery", async ({ page }) => {
  await page.goto("/p/smp-overshirt-olive");
  await expect(page.locator("body")).not.toContainText(/working days/i);
  await expect(page.locator("body")).toContainText("photo of the fixed piece");
});

test("phone product page: one set of buy buttons at a time; measurements in cm and inches", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/p/smp-jeans-indigo");
  const bar = page.locator(".buybar");
  await page.locator(".buy").scrollIntoViewIfNeeded();
  await expect(bar).toHaveAttribute("data-hidden", "");
  await page.locator("footer").scrollIntoViewIfNeeded();
  await expect(bar).not.toHaveAttribute("data-hidden", "");
  await expect(page.locator(".measure")).toContainText("in)");
});

test("reviews and the promise show on the main pages, not at checkout", async ({ page }) => {
  for (const path of ["/men", "/women", "/shop", "/about", "/offers", "/refer", "/guarantee"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "What buyers say" }), path).toBeVisible();
    await expect(page.getByRole("heading", { name: /Trust us\./ }), path).toBeVisible();
  }
  await page.goto("/p/smp-jeans-indigo");
  await expect(page.getByRole("heading", { name: "What buyers say" })).toBeVisible();
  for (const path of ["/checkout", "/bag", "/policies/returns", "/grades"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "What buyers say" }), path).toHaveCount(0);
  }
  // checkout keeps the promise (owner's call), in a smaller version below the form
  await page.goto("/checkout");
  await expect(page.locator(".promise.compact").getByRole("heading", { name: /Trust us\./ })).toBeVisible();
});

test("brand names run in a strip under the hero and link to each brand", async ({ page }) => {
  // the strip moves; with reduced motion it stands still and scrolls instead
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".brand-run-copy")).toBeHidden();
  const run = page.getByRole("navigation", { name: "Shop by brand" });
  for (const b of ["Levi's", "Puma", "Adidas", "Zara"]) await expect(run.getByRole("link", { name: b, exact: true })).toHaveCount(1);
  await run.getByRole("link", { name: "Puma", exact: true }).click();
  await expect(page).toHaveURL(/brand=puma/);
});

test("lifestyle pictures are never product photos; no page says AI-generated; samples say sample", async ({ page }) => {
  for (const path of ["/", "/men", "/p/smp-jeans-indigo"]) {
    await page.goto(path);
    await expect(page.locator("body")).not.toContainText(/AI[- ]generated/i);
    for (const alt of await page.locator("img").evaluateAll((els) => els.map((e) => e.getAttribute("alt") ?? ""))) {
      expect(alt).not.toMatch(/AI[- ]generated/i);
    }
  }
  expect(await page.locator(".gallery img[src^='/look/']").count()).toBe(0);
  await expect(page.locator(".sample-note")).toHaveText("Sample listing. Not for sale.");
});

test("360° view: only the front photo loads on Data Saver until the buyer opens it, then it turns", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g" } }));
  const frames = new Set<string>();
  page.on("request", (r) => { const m = /\/sample\/turn\/(jeans-baggy-\d)\.webp/.exec(r.url()); if (m) frames.add(m[1]!); });
  await page.goto("/p/smp-jeans-indigo");
  await page.waitForTimeout(2500);
  expect([...frames]).toEqual([]); // the posed model photo shows; no turn frame yet
  const spin = page.locator(".spin");
  await spin.getByRole("button", { name: "360° view" }).click();
  await expect(spin.getByRole("button", { name: "Close 360°" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => frames.size).toBe(8);
  await spin.getByRole("button", { name: "Turn right" }).click();
  await expect(spin.locator(".spin-frame[data-show]")).toHaveCount(1);
  await spin.press("Escape");
  await expect(spin.getByRole("button", { name: "360° view" })).toHaveAttribute("aria-pressed", "false");
  await expect(spin.locator(".spin-frame[data-show]")).toHaveCount(0);
});

test("360° view: on a normal connection the frames load after the page, and cards never load them", async ({ page }) => {
  const frames: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/sample/turn/")) frames.push(new URL(r.url()).pathname); });
  await page.goto("/men");
  await expect(page.locator(".card").filter({ hasText: "Baggy jeans" }).first().locator(".chip-360")).toHaveText("360°");
  await page.waitForTimeout(2000);
  expect(frames).toEqual([]); // cards show the posed photo, never turn frames
  frames.length = 0;
  await page.goto("/p/smp-jeans-indigo");
  await expect.poll(() => new Set(frames.filter((f) => f.includes("/jeans-baggy-"))).size, { timeout: 8000 }).toBe(8);
});

test("360° view: a frame that fails says so, and a second try works; closing while loading stays closed", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g" } }));
  let broken = true;
  await page.route("**/sample/turn/bomber-3.webp", (r) => (broken ? r.abort() : r.continue()));
  await page.goto("/p/smp-bomber-black");
  const spin = page.locator(".spin");
  await spin.getByRole("button", { name: "360° view" }).click();
  await expect(spin.getByRole("status")).toContainText("did not load");
  broken = false;
  await spin.getByRole("button", { name: "360° view" }).click();
  await expect(spin.getByRole("button", { name: "Turn right" })).toBeVisible();
  await expect(spin.getByRole("status")).toHaveCount(0);

  // slow network: open, then close before the frames arrive
  await page.goto("/p/smp-shirt-satin");
  let letGo = () => {};
  const held = new Promise<void>((r) => { letGo = r; });
  await page.route("**/sample/turn/satin-*.webp", async (r) => { await held; await r.continue(); });
  await spin.getByRole("button", { name: "360° view" }).click();
  await spin.getByRole("button", { name: "Loading 360°" }).click();
  letGo();
  await expect(spin.locator(".spin-frame")).toHaveCount(8);
  await expect(spin.locator(".spin-frame[data-show]")).toHaveCount(0);
  await expect(spin.getByRole("button", { name: "360° view" })).toHaveAttribute("aria-pressed", "false");
});

test("360° view on a phone: a sideways swipe turns the piece, an up swipe still scrolls the page", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto("/p/smp-bomber-black");
  const spin = page.locator(".spin");
  await spin.getByRole("button", { name: "360° view" }).tap();
  await expect(spin.getByRole("button", { name: "Turn right" })).toBeVisible();
  await page.waitForTimeout(2700); // the opening turn ends on the front
  const box = (await spin.boundingBox())!;
  const cdp = await ctx.newCDPSession(page);
  const swipe = async (dx: number, dy: number) => {
    const x = box.x + box.width / 2 - dx / 2;
    const y = box.y + box.height / 2 - dy / 2;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 10; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / 10, y: y + (dy * i) / 10 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await swipe(160, 0);
  await expect(spin.locator(".spin-frame[data-show]")).not.toHaveAttribute("src", /bomber-0/);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await swipe(0, -200);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(50);
  await ctx.close();
});

test("men and women are separate; unisex shows in both", async ({ page }) => {
  await page.goto("/women");
  await expect(page.getByRole("link", { name: /Polka-dot midi dress/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Baggy jeans, dark indigo/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Oversized tee, heather grey/ }).first()).toBeVisible();
  await page.goto("/men");
  await expect(page.getByRole("link", { name: /Baggy jeans, dark indigo/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Polka-dot midi dress/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Oversized tee, heather grey/ }).first()).toBeVisible();
});

test("shop: category, budget and filters respond at once and ignore junk in the address", async ({ page }) => {
  await page.goto("/men");
  const count = page.getByRole("status");
  const before = await count.textContent();
  await page.getByRole("group", { name: "Category" }).getByRole("button", { name: "Shirts", exact: true }).click();
  await expect(count).toHaveText("2 pieces");
  await expect(page).toHaveURL(/cat=shirt/);
  await page.getByLabel("Budget").selectOption("499");
  await expect(count).toHaveText("1 piece");
  await page.getByLabel("Budget").selectOption("299");
  await expect(page.getByRole("heading", { name: "Nothing matches those filters." })).toBeVisible();
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(count).toHaveText(before!);
  await page.goto("/men?grade=%3Cscript%3E&sort=zzz&cat=nope&max=7&brand=%22%3E");
  await expect(count).toHaveText(before!);
});

test("cards show the clean first photo, the price and the discount, not the flaw text", async ({ page }) => {
  await page.goto("/men");
  const card = page.locator(".card").first();
  await expect(card.locator("img").first()).toHaveAttribute("src", /^\/sample\/photos\/[a-z-]+-front\.webp$/);
  expect(await card.locator("img").count()).toBe(1); // no hover swap to the flaw close-up
  await expect(card.locator(".off")).toHaveText(/\d+% off/);
  await expect(card).not.toContainText("about");
});

test("product page: clean first photo, then the flaw box with inside/outside before the buy buttons", async ({ page }) => {
  await page.goto("/p/smp-tee-grey");
  const first = page.locator(".gallery-slide img").first();
  await expect(first).toHaveAttribute("src", "/sample/photos/tee-grey-front.webp");
  // the flaw close-up comes second, with a red ring that can be switched off
  const flawSlide = page.locator(".gallery-slide.is-flaw").first();
  await expect(flawSlide.locator(".flaw-marks")).toHaveCount(1);
  await expect(flawSlide.locator(".ring-label")).toHaveText("Loose thread, 2 cm");
  await expect(flawSlide.locator(".real-size")).toContainText("Real size 2 cm");
  await expect(flawSlide.locator(".where-inset")).toHaveCount(1);
  await flawSlide.getByRole("button", { name: "Hide mark" }).click();
  await expect(flawSlide.locator(".flaw-marks")).toHaveCount(0);
  const box = page.locator(".flawbox");
  await expect(box).toContainText("About the flaw");
  await expect(box).toContainText("Inside, not seen when worn");
  await expect(page.locator(".saving")).toContainText("You save");
  await expect(page.locator(".price-low")).toContainText("Lowest price on Snagzo in the last 30 days");
  await expect(page.locator(".guarantee-badge")).toContainText("Snagzo Guarantee");
  await expect(page.locator(".guarantee-badge")).toContainText("Original, guaranteed");
  await box.getByRole("button", { name: /See it/ }).click();
  await expect(box.locator("figcaption")).toContainText("Loose thread");
  await expect(box.locator(".flawbox-photo .ring")).toHaveCount(1);
  await expect(page.locator(".buy").getByRole("button", { name: "Sample piece, not for sale" })).toBeDisabled();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("the guarantee page states Snagzo's own terms, not the brand's warranty", async ({ page }) => {
  await page.goto("/guarantee");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Snagzo Guarantee");
  await expect(page.locator("main")).toContainText("not the brand's warranty");
  await expect(page.locator("main")).toContainText("30-day stitch guarantee");
  await page.goto("/policies/terms");
  await expect(page.locator("main")).toContainText("The brand's warranty does not apply");
});

test("fix it before we ship: offered where possible, honest where not", async ({ page }) => {
  await page.goto("/p/smp-jeans-indigo");
  const fix = page.locator(".fix-opt");
  await expect(fix).toContainText("Fix it before we ship");
  await expect(fix).toContainText("+₹149");
  await expect(fix).toContainText("Darn the hole");
  await expect(fix.getByRole("checkbox")).not.toBeChecked(); // never pre-ticked
  await expect(page.locator(".size-compare")).toContainText("Smaller than a ₹5 coin");
  await page.goto("/p/smp-joggers-black");
  await expect(page.locator(".fix-none")).toContainText("cannot be fixed");
  await expect(page.locator(".size-compare")).toContainText("Much smaller than a ₹5 coin");
});

test("inside flaws: own filter and a home page strip", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Flaws nobody sees when you wear it" })).toBeVisible();
  await page.goto("/shop?side=inside");
  await expect(page.getByRole("status")).toHaveText("2 pieces, 1 sold out");
  await expect(page.getByLabel("Only flaws on the inside")).toBeChecked();
});

test("sold pieces say so", async ({ page }) => {
  await page.goto("/p/smp-tee-ink");
  await expect(page.locator(".buy").getByRole("button", { name: "Sold out" })).toBeDisabled();
  // sold-out pieces stay in listings, last, with a tag; a filter hides them
  await page.goto("/women");
  await expect(page.locator(".card").last().locator(".state")).toHaveText("Sold out");
  await page.getByLabel("Hide sold-out pieces").check();
  await expect(page.locator(".card-sold")).toHaveCount(0);
});

test("delivery: 120 minutes in Bengaluru, checked by pincode", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".trust")).toContainText("120-minute delivery");
  await expect(page.getByRole("heading", { name: "Top brands" })).toBeVisible();
  await page.goto("/p/smp-jeans-indigo");
  const pin = page.getByLabel("Check your pincode");
  await pin.fill("560034");
  await expect(page.locator("#deliver-result")).toContainText("Delivered within 120 minutes");
  await pin.fill("575001");
  await expect(page.locator("#deliver-result")).toContainText("1 to 3 days");
  await pin.fill("110001");
  await expect(page.locator("#deliver-result")).toContainText("do not deliver here yet");
});

test("bag and checkout are closed in preview, and the API refuses orders", async ({ page, request }) => {
  await page.goto("/bag");
  await expect(page.getByRole("heading", { name: "Ordering opens with the first drop." })).toBeVisible();
  await page.goto("/checkout");
  await expect(page.getByRole("heading", { name: "Ordering opens with the first drop." })).toBeVisible();
  const r = await request.post("/api/checkout", { data: { ids: ["smp-shirt-sky"], payment: "prepaid", address: {} } });
  expect(r.status()).toBeGreaterThanOrEqual(400);
});

test("unknown pages show a real 404", async ({ page }) => {
  expect((await page.goto("/nope"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "That page is not here." })).toBeVisible();
  expect((await page.goto("/p/does-not-exist"))?.status()).toBe(404);
  expect((await page.goto("/policies/zzz"))?.status()).toBe(404);
});

test("security headers are sent and nothing loads from another site while browsing", async ({ page }) => {
  const hosts = new Set<string>();
  page.on("request", (r) => hosts.add(new URL(r.url()).host));
  const res = await page.goto("/");
  const h = res!.headers();
  expect(h["content-security-policy"]).toContain("default-src 'self'");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-powered-by"]).toBeUndefined();
  await page.goto("/women");
  await page.goto("/p/smp-jeans-indigo");
  expect([...hosts]).toEqual(["localhost:3100"]);
});

test("keyboard: the first Tab stop is the skip link", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
});

test("no console errors on the main pages", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  for (const p of PAGES) await page.goto(p);
  expect(errors).toEqual([]);
});

for (const [name, size] of [["phone", { width: 390, height: 844 }], ["laptop", { width: 1360, height: 860 }]] as const) {
  test(`accessibility (axe) on ${name}: no serious or critical problems`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize(size);
    for (const p of PAGES) {
      await page.goto(p);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${p}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target}`)).toEqual([]);
    }
  });
}
