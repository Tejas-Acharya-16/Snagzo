import { expect, test } from "@playwright/test";

// Fit Studio on the first real piece. The 3D figure needs WebGL, so these checks read the words, which every phone gets.
test.describe("Fit Studio", () => {
  test("gives a size and places the flaw for a typed height and weight", async ({ page }) => {
    await page.goto("/p/hoalen-overshirt-blue-m");
    await page.getByRole("button", { name: "Try it on your size" }).click();
    await page.getByLabel("Height, cm").fill("175");
    await page.getByLabel("Weight, kg").fill("70");
    await expect(page.getByText("5 ft 9 in")).toBeVisible();
    await page.getByRole("button", { name: "Show my fit" }).click();
    await expect(page.locator(".fit-answer")).toContainText("best fit");
    await expect(page.getByText("Nobody sees these flaws when you wear it.")).toBeVisible();
    await expect(page.locator(".fit-flaws li")).toHaveCount(2);
    await expect(page.getByText("We do not save them.")).toBeVisible();
  });

  test("never guesses for sizes that are not measured yet", async ({ page }) => {
    await page.goto("/p/hoalen-overshirt-blue-m");
    await page.getByRole("button", { name: "Try it on your size" }).click();
    await page.getByLabel("Height, cm").fill("185");
    await page.getByLabel("Weight, kg").fill("95");
    await page.getByRole("button", { name: "Show my fit" }).click();
    await expect(page.locator(".fit-answer")).toContainText("Size M is not your fit.");
    await expect(page.locator(".fit-answer")).toContainText("not measured yet");
    await expect(page.locator(".fit-lines li.fit-bad")).toHaveCount(1);
  });

  test("refuses numbers outside the range without calling the server", async ({ page }) => {
    await page.goto("/p/hoalen-overshirt-blue-m");
    await page.getByRole("button", { name: "Try it on your size" }).click();
    await page.getByLabel("Height, cm").fill("90");
    await page.getByLabel("Weight, kg").fill("70");
    await page.getByRole("button", { name: "Show my fit" }).click();
    await expect(page.locator(".fit-error")).toContainText("Type a height from 140 to 210 cm");
  });

  test("the fit API validates its input", async ({ request }) => {
    const bad = await request.post("/api/fit", { data: { pieceId: "hoalen-overshirt-blue-m", heightCm: 20, weightKg: 70, shape: "male" } });
    expect(bad.status()).toBe(400);
    const none = await request.post("/api/fit", { data: { pieceId: "no-such-piece", heightCm: 170, weightKg: 70, shape: "male" } });
    expect(none.status()).toBe(404);
    const ok = await request.post("/api/fit", { data: { pieceId: "hoalen-overshirt-blue-m", heightCm: 170, weightKg: 70, shape: "male" } });
    expect(ok.status()).toBe(200);
    expect((await ok.json()).source).toBe("edge");
  });
});

test.describe("Flaws hard to see, and Friday alerts", () => {
  test("the shop can show only pieces whose flaws are hard to see when worn", async ({ page }) => {
    await page.goto("/shop");
    const all = await page.locator(".card").count();
    await page.getByText("Flaws hard to see when worn").click();
    await expect(page).toHaveURL(/side=unseen/);
    const some = await page.locator(".card").count();
    expect(some).toBeGreaterThan(0);
    expect(some).toBeLessThanOrEqual(all);
  });

  test("Friday alerts ask for sizes and say plainly when they are not set up yet", async ({ page }) => {
    await page.goto("/");
    const canPush = await page.evaluate(() => "PushManager" in window && "Notification" in window);
    if (!canPush) {
      // a browser without web push shows no button at all, rather than one that cannot work
      await expect(page.getByRole("button", { name: "Tell me on Friday" })).toHaveCount(0);
      return;
    }
    if ((await page.evaluate(() => Notification.permission)) === "denied") {
      // headless browsers start with notifications blocked: the strip says so instead of offering a button that cannot work
      await expect(page.getByText("Notifications are blocked for Snagzo")).toBeVisible();
      return;
    }
    await page.getByRole("button", { name: "Tell me on Friday" }).click();
    await page.locator(".drop-sizes label", { hasText: /^M$/ }).click();
    await page.getByRole("button", { name: "Turn on Friday alerts" }).click();
    await expect(page.getByText("Drop alerts are coming soon.")).toBeVisible();
  });

  test("the drop summary the alert shows is public and has no personal data", async ({ request }) => {
    const r = await request.get("/api/drops/latest");
    expect(r.ok()).toBe(true);
    const d = await r.json();
    expect(Object.keys(d).sort()).toEqual(["body", "count", "title", "url"]);
    expect(d.url).toBe("/shop?sort=new");
  });
});

test("photo try-on stays hidden and refuses photos until it is set up", async ({ page, request }) => {
  expect(await (await request.get("/api/tryon")).json()).toEqual({ on: false });
  const r = await request.post("/api/tryon", { data: { pieceId: "hoalen-overshirt-blue-m", photo: "AAAA", consent: true } });
  expect(r.status()).toBe(503);
  await page.goto("/p/hoalen-overshirt-blue-m");
  await page.getByRole("button", { name: "Try it on your size" }).click();
  await page.getByLabel("Height, cm").fill("175");
  await page.getByLabel("Weight, kg").fill("70");
  await page.getByRole("button", { name: "Show my fit" }).click();
  await expect(page.locator(".fit-answer")).toBeVisible();
  await expect(page.getByText("See it on me")).toHaveCount(0);
});
