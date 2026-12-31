import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Test build: the admin page signs in with a fixed test owner and saves listings to memory (nothing is committed).
// Screenshots for the owner's review go to e2e-shots/admin (uploaded by CI like the other screenshots).
const OWNER = { email: "owner@snagzo.test", password: "test-owner-password" };
const SHOTS = "e2e-shots/admin";
mkdirSync(SHOTS, { recursive: true });

async function signIn(page: Page, next = "/admin") {
  await page.goto(`/admin/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL((url) => url.pathname === next);
}

/** A plain photo made in the browser, the way a phone photo would arrive. */
async function photo(page: Page, colour: string, name: string) {
  const data = await page.evaluate(async (c) => {
    const cv = document.createElement("canvas");
    cv.width = 900; cv.height = 1200;
    const x = cv.getContext("2d")!;
    x.fillStyle = c; x.fillRect(0, 0, 900, 1200);
    x.fillStyle = "#fff"; x.fillRect(300, 300, 300, 400);
    return cv.toDataURL("image/jpeg", 0.9).split(",")[1]!;
  }, colour);
  return { name, mimeType: "image/jpeg", buffer: Buffer.from(data, "base64") };
}

test("admin pages need the owner's sign-in; the API refuses everyone else", async ({ page, request }) => {
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Forders$/);
  await expect(page.getByRole("heading", { name: "Snagzo admin" })).toBeVisible();
  // the shop's header, bottom bar and chat are not on admin pages
  await expect(page.locator(".site-header, .tabbar, .topbar")).toHaveCount(0);
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password").fill("wrong password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator(".adm-msg[role=alert]")).toHaveText("That email and password don't open the admin page.");

  const save = await request.post("/api/admin/status", { data: { id: "smp-tee-ink", status: "sold" } });
  expect(save.status()).toBe(401);
  const other = await request.post("/api/admin/status", { data: { id: "smp-tee-ink", status: "sold" }, headers: { Origin: "https://evil.example" } });
  expect(other.status()).toBe(403);
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
});

test("the owner adds a piece in two sizes with photos and a pinned flaw", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "/admin/products/new");
  await page.locator("input[type=file]").setInputFiles([
    await photo(page, "#2f4a6b", "front.jpg"), await photo(page, "#7a5c3e", "label.jpg"), await photo(page, "#556b2f", "flaw.jpg"),
  ]);
  await expect(page.locator(".adm-photo")).toHaveCount(3);
  await page.getByLabel("Brand (from the label)").fill("Levi's");
  await page.getByLabel("Title", { exact: true }).fill("511 slim jeans, mid blue");
  await page.getByLabel("Type").selectOption("jeans");
  await page.getByRole("group", { name: "How the price shows" }).getByRole("button", { name: "Tag price with a discount" }).click();
  await page.getByLabel("Price on the tag (₹)").fill("3999");
  await expect(page.getByText(/Shoppers pay ₹999/)).toBeVisible();
  await page.getByRole("group", { name: "Sizes" }).getByRole("button", { name: "M · 30", exact: true }).click();
  await page.getByRole("group", { name: "Sizes" }).getByRole("button", { name: "L · 32", exact: true }).click();
  await page.screenshot({ path: `${SHOTS}/2-add-piece-top.png`, fullPage: false });

  // without a size in the flaw note, the shop's rules refuse it, in plain words
  await page.locator(".adm-pinbox").nth(0).click({ position: { x: 120, y: 160 } });
  await page.locator(".adm-pinbox").nth(1).click({ position: { x: 150, y: 220 } });
  await page.getByLabel("What it is, where, and how big").fill("A small pulled thread on the left leg.");
  await page.getByRole("button", { name: "Save and put on the shop" }).click();
  await expect(page.locator(".adm-msg[role=alert]")).toContainText("flaw note needs a size in mm or cm");

  await page.getByLabel("What it is, where, and how big").fill("A small pulled thread on the left leg, about 1 cm.");
  await page.screenshot({ path: `${SHOTS}/3-add-piece-flaw.png`, fullPage: true });
  await page.getByRole("button", { name: "Save and put on the shop" }).click();
  await expect(page.getByRole("heading", { name: "Piece saved" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("The shop is updating");

  await page.goto("/admin/products");
  const card = page.locator(".adm-model", { hasText: "Levi's 511 slim jeans" });
  await expect(card).toContainText("updating on the shop");
  await expect(card.getByRole("group", { name: "Size M" })).toBeVisible();
  await expect(card.getByRole("group", { name: "Size L" })).toBeVisible();
});

test("the owner marks a size sold out and keeps a private count", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "/admin/products");
  const card = page.locator(".adm-model", { hasText: "Hoalen" });
  const xl = card.getByRole("group", { name: "Size XL" });
  // the catalogue may already have it sold out (between drops), so put it back first
  if ((await xl.getByRole("button", { name: "Sold out" }).getAttribute("aria-pressed")) === "true") {
    await xl.getByRole("button", { name: "In stock" }).click();
    await expect(xl.getByRole("button", { name: "In stock" })).toHaveAttribute("aria-pressed", "true");
  }
  await xl.getByRole("button", { name: "Sold out" }).click();
  await expect(xl.getByRole("button", { name: "Sold out" })).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByRole("status").first()).toContainText("Saved. The shop is updating");
  const count = card.getByLabel("How many M you have (shoppers see it only at 3 or fewer)");
  await count.fill("6");
  await count.press("Enter");
  await expect(card.getByText("Count saved. Only you see it.")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/4-products.png`, fullPage: true });
  // shoppers never see a big count
  await page.goto("/p/hoalen-overshirt-blue-m");
  await expect(page.locator("main")).not.toContainText(/6 (left|in stock)/);
  await expect(page.locator(".few-left")).toHaveCount(0);

  // a real low count shows, on the piece and in the bag, and goes away when the owner clears it
  await page.goto("/admin/products");
  await count.fill("2");
  await count.press("Enter");
  await expect(card.getByText('Count saved. Shoppers now see "Only 2 left in size M."')).toBeVisible();
  await page.goto("/p/hoalen-overshirt-blue-m");
  await expect(page.locator("main .few-left")).toHaveText("Only 2 left in size M.");
  await page.screenshot({ path: `${SHOTS}/4b-few-left.png` });
  await page.goto("/p/hoalen-overshirt-blue-l");
  await expect(page.locator(".few-left")).toHaveCount(0);
  await page.goto("/admin/products");
  await count.fill("");
  await count.press("Enter");
  await expect(card.getByText("Count cleared.")).toBeVisible();
  await page.goto("/p/hoalen-overshirt-blue-m");
  await expect(page.locator(".few-left")).toHaveCount(0);
});

test("an order moves from packed to shipped with a tracking number, and the dashboard counts it", async ({ page, browser }) => {
  // a shopper on a phone browses and places a cash-on-delivery order (a normal phone browser, so the visits count;
  // the test browser itself is never counted)
  const phone = await browser.newContext({
    userAgent: "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
    viewport: { width: 390, height: 844 },
  });
  const shopper = await phone.newPage();
  await shopper.goto("/");
  for (const [p, r] of [["/", "https://l.instagram.com/"], ["/men", null], ["/p/hoalen-overshirt-blue-s", null]] as const) {
    const res = await shopper.request.post("/api/v", { data: { p, r }, headers: { Origin: new URL(shopper.url()).origin } });
    expect(res.status()).toBe(204);
  }
  await shopper.goto("/p/hoalen-overshirt-blue-s");
  await shopper.locator(".buy").getByRole("button", { name: "Add to bag" }).click();
  await shopper.goto("/checkout");
  await shopper.getByLabel("Full name").fill("Meera K");
  await shopper.getByLabel("Mobile number").fill("9000000077");
  await shopper.getByLabel("Pincode").fill("560034");
  await shopper.getByLabel("House, building, street").fill("8, 2nd Main, Koramangala");
  await shopper.getByLabel("City").fill("Bengaluru");
  await shopper.getByText("Cash on delivery", { exact: true }).click();
  await shopper.getByRole("button", { name: /Place order, pay ₹[\d,]+ on delivery/ }).click();
  await expect(shopper.getByRole("heading", { name: /Order placed, Meera/ })).toBeVisible();
  await phone.close();

  await signIn(page, "/admin/orders");
  const order = page.locator(".adm-order", { hasText: "Meera K" });
  await expect(order).toContainText("Cash on delivery, to pack");
  await expect(order).toContainText("Koramangala");
  await order.getByRole("button", { name: "Mark packed" }).click();
  await expect(page.locator(".adm-order", { hasText: "Meera K" })).toHaveCount(0); // moved on to "To ship"
  await page.goto("/admin/orders?tab=ship");
  const packed = page.locator(".adm-order", { hasText: "Meera K" });
  await expect(packed.getByRole("button", { name: "Mark shipped" })).toBeDisabled();
  await packed.getByLabel("Tracking number").fill("SR123456789");
  await page.screenshot({ path: `${SHOTS}/5-orders.png`, fullPage: true });
  await packed.getByRole("button", { name: "Mark shipped" }).click();
  await expect(page.locator(".adm-order", { hasText: "Meera K" })).toHaveCount(0);
  await page.goto("/admin/orders?tab=way");
  await expect(page.locator(".adm-order", { hasText: "Meera K" })).toContainText("Sent with Shiprocket, tracking SR123456789");

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.locator(".adm-stat", { hasText: "Orders" }).first()).toContainText(/[1-9]/);
  await expect(page.locator(".adm-stat", { hasText: "Visitors" }).first()).toContainText(/[1-9]/);
  await expect(page.locator("section", { hasText: "Where visitors came from" })).toContainText("instagram.com");
  await page.screenshot({ path: `${SHOTS}/1-dashboard.png`, fullPage: true });
});
