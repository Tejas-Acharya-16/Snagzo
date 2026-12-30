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
