import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { ProductSchema } from "../src/lib/products";

// The offline listing maker: photos from npm run photos in, a valid listing out.
test("listing maker turns photos and taps into a listing the site accepts", async ({ page }) => {
  const src = mkdtempSync(join(tmpdir(), "snz-"));
  const colours = ["#3355aa", "#334488", "#222222", "#888833"];
  for (const [i, c] of colours.entries()) {
    writeFileSync(join(src, `p${i}.jpg`), await sharp({ create: { width: 900, height: 1200, channels: 3, background: c } }).jpeg().toBuffer());
  }
  const id = "tool-test-piece";
  execFileSync("node", ["scripts/add-photos.mjs", id, ...colours.map((_, i) => join(src, `p${i}.jpg`))]);
  const dir = resolve("public/products", id);
  try {
    await page.goto("file://" + resolve("tools/listing-maker.html"));
    await page.setInputFiles("#files", readdirSync(dir).map((f) => join(dir, f)));
    await expect(page.locator("#label")).toHaveValue("3-label.webp");

    // photo 1 stays clean: a tap there does not add a flaw
    let box = (await page.locator("#photo").boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await expect(page.locator("#flaws li")).toHaveCount(0);
    // pin the flaw on the close-up (photo 4)
    await page.locator("#thumbs button").nth(3).click();
    box = (await page.locator("#photo").boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.6);
    await page.getByLabel("What it is").fill("Ink stain");
    await page.getByLabel("Size", { exact: true }).fill("2 cm");
    await page.getByLabel("Where").fill("on the left knee");
    await page.getByLabel("Can we fix it? (paid, optional)").selectOption("darn");
    await page.getByRole("button", { name: "Show where on photo 1" }).click();
    await expect(page.locator("#hint2")).toContainText("Tap where flaw 1 is on photo 1");
    box = (await page.locator("#photo").boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.7);
    await expect(page.locator("#grade")).toHaveValue("medium");

    await page.getByLabel("Brand (as on the label)").fill("Levi's");
    await page.getByLabel("Title").fill("511 slim jeans");
    await page.getByLabel("Type").selectOption("jeans");
    await page.getByLabel("Size on the tag").fill("32");
    await page.getByLabel("Price printed on the tag (₹)").fill("3299");
    await page.getByLabel("Country of origin (from the label)").fill("Bangladesh");
    await page.getByLabel("Waist").fill("41");
    await page.getByLabel("Inseam").fill("78");
    await expect(page.locator("#price")).toContainText("₹719");
    await expect(page.locator("#checks li.bad")).toHaveCount(0);
    await expect(page.locator("#copy")).toBeEnabled();

    const json = JSON.parse((await page.locator("#out").textContent())!.replace(/,\s*$/, ""));
    const parsed = ProductSchema.safeParse(json);
    expect(parsed.success).toBe(true);
    expect(json.id).toBe("levi-s-511-slim-jeans-32");
    expect(json.origin).toBe("Bangladesh");
    expect(json.off).toBe(78);
    expect(json.defects[0].side).toBe("outside");
    expect(json.defects[0].fix).toBe("darn");
    expect(json.defects[0].image).toBe(3);
    expect(json.defects[0].at.x).toBeCloseTo(55, 0);
    expect(json.defects[0].note).toBe("Ink stain about 2 cm on the left knee.");
    expect(json.defects[0].x).toBeCloseTo(40, 0);
    expect(json.defects[0].y).toBeCloseTo(60, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(src, { recursive: true, force: true });
  }
});
