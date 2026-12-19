import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import { buildOpenApi } from "@/lib/openapi";

describe("API spec", () => {
  it("docs/api/openapi.json matches the schemas in the code (run npm run openapi if this fails)", () => {
    const committed = JSON.parse(readFileSync("docs/api/openapi.json", "utf8"));
    expect(committed).toEqual(JSON.parse(JSON.stringify(buildOpenApi())));
  });
  it("documents every API route in the app", () => {
    const paths = Object.keys(buildOpenApi().paths).sort();
    expect(paths).toEqual(["/api/checkout", "/api/health", "/api/order/{id}", "/api/payment/verify", "/api/quote", "/api/review", "/api/stock", "/api/support", "/api/support/order", "/api/webhooks/razorpay"]);
  });
});
