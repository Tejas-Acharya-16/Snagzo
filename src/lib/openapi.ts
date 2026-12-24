// The public API, described as OpenAPI 3.1 from the same zod schemas the routes use to check requests,
// so the document cannot drift from the code (tests/openapi.test.ts fails if docs/api/openapi.json is stale).
// Regenerate with `npm run openapi`.
import { z } from "zod";
import { site } from "@/config/site";
import { CheckoutBody, QuoteBody, VerifyBody } from "@/lib/server/orders";
import { ReviewIn } from "@/lib/server/reviews";
import { TrackBody } from "@/lib/support/orderLookup";
import { SupportBody } from "@/lib/support/schema";
import { LIMITS } from "@/lib/server/http";

const schema = (s: z.ZodType) => z.toJSONSchema(s, { io: "input", unrepresentable: "any" });

const errorBody = { type: "object", properties: { error: { type: "string" }, requestId: { type: "string" } }, required: ["error"] };
const err = (description: string) => ({ description, content: { "application/json": { schema: errorBody } } });
const ok = (description: string, properties: Record<string, unknown> = {}) => ({
  description, content: { "application/json": { schema: { type: "object", properties } } },
});
const common = {
  "400": err("The body failed validation; `issues` lists the fields."),
  "403": err("Sent from another site."),
  "413": err("Body over 16 KB."),
  "415": err("Body was not JSON."),
  "429": err("Rate limit for this kind of request."),
  "503": err("A service is unavailable (circuit open) or something failed on our side. Carries the request id."),
};
const body = (s: z.ZodType) => ({ required: true, content: { "application/json": { schema: schema(s) } } });
const limit = (k: keyof typeof LIMITS) => `Limit: ${LIMITS[k]} requests a minute per address.`;

export function buildOpenApi() {
  return {
    openapi: "3.1.0",
    info: {
      title: "Snagzo API",
      version: "1",
      description: "The endpoints the Snagzo pages call. Every response carries x-request-id. Prices are always recomputed on the server.",
      license: { name: "MIT (code only; the Snagzo name and content are not licensed)" },
    },
    servers: [{ url: site.url }],
    paths: {
      "/api/quote": { post: { summary: "Price a bag", description: limit("quote"), requestBody: body(QuoteBody), responses: { "200": ok("Quote, open payment methods and pieces taken meanwhile."), "409": err("A piece is sold or unknown."), ...common } } },
      "/api/checkout": {
        post: {
          summary: "Place an order",
          description: `Holds the pieces for 15 minutes and starts payment. ${limit("checkout")}`,
          parameters: [{ name: "Idempotency-Key", in: "header", required: false, description: "16 to 64 letters, digits or dashes. A repeat with the same key and body gets the first answer (header Idempotent-Replayed: true).", schema: { type: "string", pattern: "^[A-Za-z0-9-]{16,64}$" } }],
          requestBody: body(CheckoutBody),
          responses: { "200": ok("Order placed; `next` says what the page does now.", { orderId: { type: "string" }, next: { enum: ["razorpay", "demo", "done"] } }), "409": err("Pieces held or sold by someone else, or the same key is still running."), "422": err("The idempotency key was used for a different order."), ...common },
        },
      },
      "/api/payment/verify": { post: { summary: "Confirm a payment from the browser", description: `Checks the Razorpay signature against our own order record. ${limit("verify")}`, requestBody: body(VerifyBody), responses: { "200": ok("Paid."), "404": err("No such order."), "409": err("Order cannot be paid, or the piece went to another buyer (refund)."), ...common } } },
      "/api/webhooks/razorpay": { post: { summary: "Razorpay webhook", description: "HMAC-SHA256 of the raw body with the webhook secret, in x-razorpay-signature. Safe to receive twice.", responses: { "200": ok("Handled or ignored."), "401": err("Bad signature."), "413": err("Body over 64 KB."), "503": err("Store unavailable; Razorpay retries.") } } },
      "/api/order/{id}": { get: { summary: "Order status for its page", description: `No phone or street address in the answer. ${limit("order")}`, parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", pattern: "^SZ[A-Z0-9x]{8,20}$" } }], responses: { "200": ok("First name, city, items, totals and status."), "404": err("Not found."), "429": common["429"], "503": common["503"] } } },
      "/api/stock": { get: { summary: "Pieces sold or being paid for", responses: { "200": ok("Ids that cannot be bought right now.", { unavailable: { type: "array", items: { type: "string" } } }), "503": common["503"] } } },
      "/api/review": { post: { summary: "Review a piece you bought", description: `Needs the order number and the last 4 digits of its phone. Saved for approval. ${limit("review")}`, requestBody: body(ReviewIn), responses: { "200": ok("Saved for approval."), "404": err("Order and phone do not match."), "409": err("Order not paid, or already reviewed."), ...common } } },
      "/api/support": { post: { summary: "Ask the AI helper", description: `No tools, no order access, nothing stored. Falls back to fixed answers when the model is down. ${limit("chat")}`, requestBody: body(SupportBody), responses: { "200": ok("A reply."), ...common } } },
      "/api/support/order": { post: { summary: "Track an order from the chat", description: `Needs the order number and the phone on it. ${limit("track")}`, requestBody: body(TrackBody), responses: { "200": ok("found: false, or the status without contact details."), ...common } } },
      "/api/health": { get: { summary: "Health check for uptime monitors", description: "Never touches the database.", responses: { "200": ok("Version, which parts are set up, circuit breaker states.") } } },
    },
  };
}
