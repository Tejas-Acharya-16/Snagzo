import { test, expect, type Page } from "@playwright/test";

// Test build: ordering open, demo payments (no money), memory store. Each test uses different pieces,
// because a piece bought in one test stays sold for the life of the test server.
const BAG = "snagzo:bag:v1";
const ADDR = { name: "Asha Rao", phone: "9876543210", line1: "12, 4th Cross, Jayanagar", city: "Bengaluru", pincode: "560041" };

async function add(page: Page, id: string) {
  await page.goto(`/p/${id}`);
  await page.locator(".buy").getByRole("button", { name: "Add to bag" }).click();
  await expect(page.locator(".buy").getByRole("link", { name: /In your bag/ })).toBeVisible();
}

async function fillAddress(page: Page, phone = ADDR.phone) {
  await page.getByLabel("Full name").fill(ADDR.name);
  await page.getByLabel("Mobile number").fill(phone);
  await page.getByLabel("Pincode").fill(ADDR.pincode);
  await page.getByLabel("House, building, street").fill(ADDR.line1);
  await page.getByLabel("City").fill(ADDR.city);
}

test("buy now, pay online (test payment), see the order and a referral code", async ({ page }) => {
  await page.goto("/p/smp-jeans-indigo-34");
  await page.locator(".buy").getByRole("button", { name: "Buy now" }).click();
  await expect(page).toHaveURL(/\/checkout$/);
  await fillAddress(page, "9000000011");
  const pay = page.getByRole("button", { name: /^Pay ₹/ });
  await expect(pay).toBeEnabled();
  await pay.click();
  await page.getByRole("button", { name: /\(test\)/ }).click();
  await expect(page).toHaveURL(/\/order\?id=SZ/);
  await expect(page.getByRole("heading", { name: /Order confirmed, Asha/ })).toBeVisible();
  await expect(page.locator(".ref-code")).toHaveText(/^R-[A-Z2-9]{6}$/);
  await expect(page.getByRole("link", { name: /^Bag/ })).not.toContainText(/\d/);
  // where the order is, and help with the order number filled in
  await expect(page.locator(".order-steps [aria-current=step]")).toContainText("Ordered");
  await expect(page.getByRole("link", { name: "Ask to cancel" })).toHaveAttribute("href", /^mailto:.+subject=Cancel%20order%20SZ/);
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
  const orderId = new URL(page.url()).searchParams.get("id")!;
  // the order is remembered on this device
  await page.goto("/order");
  await expect(page.getByRole("heading", { name: "Your orders on this device" })).toBeVisible();
  await expect(page.locator(".my-orders").getByRole("link", { name: orderId })).toBeVisible();
  // the piece is now sold everywhere
  await page.goto("/p/smp-jeans-indigo-34");
  await expect(page.locator(".buy").getByRole("button", { name: "Sold out" })).toBeDisabled();
});

test("after buying, the buyer rates the piece from the order page; it waits for a check", async ({ page }) => {
  await page.goto("/p/smp-overshirt-olive");
  await page.locator(".buy").getByRole("button", { name: "Buy now" }).click();
  await fillAddress(page, "9000000077");
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await page.getByRole("button", { name: /\(test\)/ }).click();
  await expect(page).toHaveURL(/\/order\?id=SZ/);
  const card = page.locator(".review-card");
  await expect(card.getByRole("heading", { name: "Rate your piece" })).toBeVisible();
  // the consent box starts unticked
  await expect(card.getByLabel("Show my name and review on Snagzo")).not.toBeChecked();
  await card.getByLabel("4 stars").check({ force: true });
  await expect(card.locator("label.on")).toHaveCount(4);
  await card.getByLabel("Your review").fill("Fits well. The loose thread was tiny and they fixed it.");
  await card.getByLabel("Last 4 digits of your phone number").fill("1111");
  await card.getByLabel("Show my name and review on Snagzo").check();
  await card.getByRole("button", { name: "Send review" }).click();
  await expect(card.getByRole("alert")).toContainText("don't match");
  await card.getByLabel("Last 4 digits of your phone number").fill("0077");
  await card.getByRole("button", { name: "Send review" }).click();
  await expect(page.getByRole("status")).toContainText("after a quick check");
  // a second review of the same piece is refused by the server
  const id = new URL(page.url()).searchParams.get("id");
  const again = await page.request.post("/api/review", {
    data: { orderId: id, phoneLast4: "0077", pieceId: "smp-overshirt-olive", name: "Asha", rating: 5, text: "Trying to post twice here.", consent: true },
  });
  expect(again.status()).toBe(409);
});

test("buy 3 gets the extra discount, coupon applies, totals match the server", async ({ page }) => {
  for (const id of ["smp-shirt-sky", "smp-jeans-ice", "smp-dress-navy"]) await add(page, id);
  await page.goto("/bag");
  await expect(page.locator(".bag-sum")).toContainText("Buy any 3, get 10% extra off");
  await page.getByRole("link", { name: "Checkout" }).click();
  await fillAddress(page, "9000000022");
  await page.getByRole("button", { name: /WELCOME100/ }).click();
  await expect(page.locator(".ok-msg")).toContainText("applied");
  await expect(page.locator(".co-side .sum")).toContainText("₹100 off your first order");
  await expect(page.locator(".co-side .sum")).toContainText("Buy any 3");
});

test("cash on delivery shows its fee before ordering and places the order", async ({ page }) => {
  await add(page, "smp-joggers-black");
  await page.goto("/checkout");
  await fillAddress(page, "9000000033");
  await page.getByText("Cash on delivery", { exact: true }).click();
  await expect(page.locator(".co-side .sum")).toContainText("Cash on delivery fee");
  await page.getByRole("button", { name: /Place order, pay ₹[\d,]+ on delivery/ }).click();
  await expect(page.getByRole("heading", { name: /Order placed, Asha/ })).toBeVisible();
});

test("a chosen fix is added to the bag and the checkout total", async ({ page }) => {
  await page.goto("/p/smp-top-blush");
  await page.locator(".fix-opt").getByRole("checkbox").check();
  await page.locator(".buy").getByRole("button", { name: "Add to bag" }).click();
  await page.goto("/bag");
  await expect(page.locator(".bag-sum")).toContainText("Fix before shipping (1 piece)");
  await expect(page.locator(".bag-sum")).toContainText("₹29");
  await page.getByRole("link", { name: "Checkout" }).click();
  await expect(page.locator(".co-side .sum")).toContainText("Fix before shipping (1 piece)");
  await expect(page.locator(".co-side")).toContainText("We send you a photo of each fixed piece");
  // a one-of-a-kind piece is held while the buyer pays, and the page says so
  await expect(page.locator(".co-side")).toContainText("One-of-a-kind pieces are held for you for 15 minutes while you pay.");
});

test("wrong pincode and phone are caught with clear messages", async ({ page }) => {
  await add(page, "smp-top-blush");
  await page.goto("/checkout");
  await fillAddress(page, "12345");
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await expect(page.locator(".form-err")).toBeVisible();
  await page.getByLabel("Mobile number").fill("9000000044");
  await page.getByLabel("Pincode").fill("110001");
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await expect(page.getByText(/We deliver in Karnataka for now/).first()).toBeVisible();
});

test("a tampered bag cannot buy a sold piece or a fake one", async ({ page, request }) => {
  await page.goto("/");
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify(["smp-tee-ink", "x", 5, null, "<img src=x onerror=alert(1)>", "smp-tee-grey"])), BAG);
  await page.goto("/bag");
  await expect(page.locator(".bag-list li")).toHaveCount(1);
  const r = await request.post("/api/checkout", {
    headers: { "Content-Type": "application/json" },
    data: { ids: ["smp-tee-ink"], code: "", payment: "prepaid", address: { ...ADDR, email: "", line2: "", state: "Karnataka" } },
  });
  expect(r.status()).toBe(409);
});

test("the server ignores prices sent by the browser", async ({ request }) => {
  const r = await request.post("/api/quote", { headers: { "Content-Type": "application/json" }, data: { ids: ["smp-tee-grey"], price: 1, total: 1, payment: "prepaid" } });
  const body = await r.json();
  expect(body.quote.itemsTotal).toBeGreaterThan(100);
});

test("forged payment confirmation is refused", async ({ request }) => {
  const r = await request.post("/api/payment/verify", { headers: { "Content-Type": "application/json" }, data: { orderId: "SZABCDEFGH12345678", razorpay_payment_id: "pay_x", razorpay_signature: "00" } });
  expect(r.status()).toBe(404);
  const w = await request.post("/api/webhooks/razorpay", { headers: { "Content-Type": "application/json", "x-razorpay-signature": "00" }, data: { event: "payment.captured" } });
  expect(w.status()).toBe(401);
});

test("corrupt storage does not break the bag", async ({ page }) => {
  await page.goto("/");
  await page.evaluate((k) => localStorage.setItem(k, "{{{ not json"), BAG);
  await page.goto("/bag");
  await expect(page.getByRole("heading", { name: "Your bag is empty." })).toBeVisible();
});

test("a friend's referral link fills the code at checkout", async ({ page }) => {
  await page.goto("/?ref=R-ABCDEF");
  await page.waitForFunction(() => localStorage.getItem("snagzo:ref:v1") === "R-ABCDEF");
  await add(page, "smp-jeans-indigo");
  await page.goto("/checkout");
  await expect(page.getByLabel("Coupon or referral code")).toHaveValue("R-ABCDEF");
});

test("the home page shows how far the bag is from the New Year code, counted like the server", async ({ page }) => {
  if (Date.now() > new Date("2027-01-05T23:59:59+05:30").getTime()) return;
  await page.goto("/");
  await expect(page.locator(".offer-bar")).toHaveCount(0); // empty bag: no bar
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify(["smp-tee-grey"])), BAG);
  await page.goto("/");
  const bar = page.locator(".offer-bar");
  await expect(bar).toContainText(/Add ₹[\d,]+ more to get 10% extra off/);
  await expect(bar.getByRole("link", { name: "Bag 1" })).toHaveAttribute("href", "/bag");
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify(["smp-bomber-black", "smp-jeans-ice", "smp-overshirt-olive", "smp-shirt-satin"])), BAG);
  await page.goto("/");
  await expect(bar).toContainText("Unlocked: use NEWYEAR27 for 10% extra off");
});

test("a code that does not fit the cart never blocks paying; the fix can be removed at checkout", async ({ page }) => {
  await page.goto("/p/hoalen-overshirt-blue-xl");
  await page.locator(".fix-opt").getByRole("checkbox").check();
  await page.locator(".buy").getByRole("button", { name: "Add to bag" }).click();
  await page.goto("/checkout");
  await fillAddress(page, "9000000077");
  await page.getByRole("button", { name: /Remove the fix for Hoalen/ }).click();
  await expect(page.getByRole("button", { name: /^Pay ₹799$/ })).toBeVisible();
  // SNAG5 needs ₹1,499: the list says how much more is needed instead of offering it as a tap
  await expect(page.getByRole("button", { name: /^SNAG5/ })).toHaveCount(0);
  await expect(page.locator(".coupon-later").filter({ hasText: "SNAG5" })).toContainText("Add ₹700 more to your bag to use it.");
  // typed anyway: the message shows, and clearing the box clears it
  const box = page.getByLabel("Coupon or referral code");
  await box.fill("SNAG5");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.locator(".field-err")).toContainText("SNAG5 needs a cart of");
  await box.fill("");
  await expect(page.locator(".field-err")).toHaveCount(0);
  // a code left in place is dropped at pay time instead of stopping the order
  await box.fill("SNAG5");
  await page.getByRole("button", { name: "Apply" }).click();
  await page.getByRole("button", { name: /^Pay ₹799$/ }).click();
  await page.getByRole("button", { name: /\(test\)/ }).click();
  await expect(page).toHaveURL(/\/order\?id=SZ/);
});

test("checkout answers the pincode at once and fills what it already tells us", async ({ page }) => {
  await page.goto("/p/hoalen-overshirt-blue-l");
  await page.locator(".buy").getByRole("button", { name: "Add to bag" }).click();
  await page.goto("/checkout");
  const pin = page.getByLabel("Pincode");
  await pin.fill("110001");
  await expect(page.locator(".eta-none")).toContainText("We do not deliver here yet.");
  await pin.fill("560034");
  await expect(page.locator(".eta-express")).toBeVisible();
  await expect(page.locator(".eta-express .eta-by")).toHaveText(/^Get it (today|tomorrow, \w{3}, \d{1,2} \w{3})$/);
  await expect(page.getByLabel("City")).toHaveValue("Bengaluru");
  await expect(page.getByLabel("State")).toHaveValue("Karnataka");
});

test("honest nudges: the delivery cut-off, the guarantee by the bag's checkout, and no hold line for a size with many", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/p/hoalen-overshirt-blue-s");
  // worked out from the stated express hours, never a timer
  await expect(page.locator(".deliver-cutoff")).toHaveText(/^Order (before 9 pm and it reaches Bengaluru today|now and it reaches Bengaluru tomorrow)\.$/);
  // no count entered, so no low-stock line
  await expect(page.locator(".few-left")).toHaveCount(0);
  await page.locator(".buy").getByRole("button", { name: "Add to bag" }).click();
  await page.goto("/bag");
  await expect(page.locator(".bag-sum .g-line")).toHaveText("Not as shown? Full refund within 7 days of delivery, under the Snagzo Guarantee.");
  await page.goto("/checkout");
  await expect(page.locator(".co-side")).toContainText("By placing the order you agree to the terms and returns policy.");
  // sizes the owner has several of are never held, so the page does not say they are
  await expect(page.locator(".co-side")).not.toContainText("held for you");
});

test("more than one of a size: pick a number, change it in the bag, totals and Buy 3 follow; a one-of-a-kind piece has no number", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/p/hoalen-overshirt-blue-xxl");
  const pick = page.locator(".buy").getByRole("group", { name: "How many of size XXL" });
  await expect(pick.locator("output")).toHaveText("1");
  await expect(pick.getByRole("button", { name: "One fewer" })).toBeDisabled();
  await pick.getByRole("button", { name: "One more" }).click();
  await expect(pick.locator("output")).toHaveText("2");
  await page.locator(".buy").getByRole("button", { name: "Add to bag" }).click();
  await expect(page.locator(".buy .qty-label")).toHaveText("In your bag");
  await expect(page.getByRole("link", { name: "Bag, 2 pieces" }).first()).toBeVisible();

  await page.goto("/bag");
  const line = page.locator(".bag-list li", { hasText: "Plaid flannel overshirt" });
  await expect(line.locator("output")).toHaveText("2");
  await expect(line.locator(".card-price .now")).toHaveText("₹1,598");
  await expect(page.locator(".nudges")).toContainText("Add 1 more piece to get 10% extra off.");
  await line.getByRole("button", { name: "One more" }).click();
  await expect(line.locator("output")).toHaveText("3");
  await expect(page.locator(".bag-sum")).toContainText("Price (3 pieces)");
  await expect(page.locator(".bag-sum")).toContainText("₹2,158"); // 3 x 799 = 2,397, less 10% (239) for Buy any 3
  await page.screenshot({ path: "e2e-shots/bag-quantity.png" });

  await page.goto("/checkout");
  await expect(page.locator(".co-items")).toContainText("Quantity 3");
  await expect(page.locator(".co-side .sum")).toContainText("₹2,158");

  // back to one, then out
  await page.goto("/bag");
  await line.getByRole("button", { name: "One fewer" }).click();
  await line.getByRole("button", { name: "One fewer" }).click();
  await expect(line.locator("output")).toHaveText("1");
  await expect(line.getByRole("button", { name: "One fewer" })).toBeDisabled();
  await line.getByRole("button", { name: /^Remove/ }).click();

  // a one-of-a-kind piece shows no number to pick
  await page.goto("/p/smp-overshirt-olive");
  await expect(page.locator(".buy .qty")).toHaveCount(0);
});
