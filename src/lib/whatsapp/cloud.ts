// WhatsApp order updates through Meta's WhatsApp Cloud API (no middleman, no monthly fee; Meta charges per
// template message). OFF until the owner sets the switches below as Cloudflare secrets. Setup: docs/WHATSAPP.md.
import { createHmac, timingSafeEqual } from "node:crypto";

export type WaEnv = {
  /** "1" turns buyer messages on. Anything else: nothing is sent. */
  WHATSAPP_ON?: string;
  /** Permanent system-user token from Meta Business settings (Cloudflare secret, never in the repo). */
  WHATSAPP_TOKEN?: string;
  /** The "Phone number ID" shown in WhatsApp Manager > API setup (not the phone number itself). */
  WHATSAPP_PHONE_ID?: string;
  /** App secret, to check that webhook calls really come from Meta. */
  WHATSAPP_APP_SECRET?: string;
  /** Any long random text; the same text goes in the webhook settings in the Meta app. */
  WHATSAPP_VERIFY_TOKEN?: string;
};

export const GRAPH = "https://graph.facebook.com/v21.0";

export function waReady(env: WaEnv): boolean {
  return env.WHATSAPP_ON === "1" && Boolean(env.WHATSAPP_TOKEN?.trim()) && /^\d{6,20}$/.test(env.WHATSAPP_PHONE_ID?.trim() ?? "");
}

/** Indian 10-digit mobile -> "91XXXXXXXXXX". Anything else is refused (never send to a number we cannot read). */
export function toWaNumber(phone: string): string | null {
  const d = phone.replace(/\D/g, "");
  if (/^[6-9]\d{9}$/.test(d)) return "91" + d;
  if (/^91[6-9]\d{9}$/.test(d)) return d;
  return null;
}

export type TemplateSend = {
  to: string;
  name: string;
  lang?: string;
  /** values for {{1}}, {{2}}, ... in the body, in order */
  body: string[];
  /** quick-reply buttons: the payload that comes back when the buyer taps button i */
  quickReplies?: string[];
  /** dynamic part of a URL button (index 0), e.g. the order id at the end of the order page link */
  urlSuffix?: string;
};

/** The JSON body Meta expects for one template message. Kept separate so the tests can check it. */
export function templatePayload(t: TemplateSend) {
  const components: Record<string, unknown>[] = [];
  if (t.body.length) components.push({ type: "body", parameters: t.body.map((text) => ({ type: "text", text: clip(text) })) });
  (t.quickReplies ?? []).forEach((payload, i) =>
    components.push({ type: "button", sub_type: "quick_reply", index: String(i), parameters: [{ type: "payload", payload }] }));
  if (t.urlSuffix) components.push({ type: "button", sub_type: "url", index: String(t.quickReplies?.length ?? 0), parameters: [{ type: "text", text: t.urlSuffix }] });
  return {
    messaging_product: "whatsapp", recipient_type: "individual", to: t.to, type: "template",
    template: { name: t.name, language: { code: t.lang ?? "en" }, components },
  };
}

/** Template values may not hold new lines, tabs or more than 4 spaces in a row, and stay short. */
function clip(s: string): string {
  return s.replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").slice(0, 200);
}

export type Sender = (t: TemplateSend) => Promise<void>;

export function makeSender(env: WaEnv, fetchImpl: typeof fetch = fetch): Sender | null {
  if (!waReady(env)) return null;
  const token = env.WHATSAPP_TOKEN!.trim();
  const phoneId = env.WHATSAPP_PHONE_ID!.trim();
  return async (t) => {
    const f = fetchImpl;
    const res = await f(`${GRAPH}/${phoneId}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(templatePayload(t)),
    });
    if (!res.ok) throw new Error(`whatsapp replied ${res.status}`);
  };
}

/** Meta signs every webhook body with the app secret (X-Hub-Signature-256: sha256=<hex>). */
export function validSignature(rawBody: string, header: string | null, appSecret: string | undefined): boolean {
  if (!header || !appSecret) return false;
  const m = /^sha256=([0-9a-f]{64})$/.exec(header.trim());
  if (!m) return false;
  const want = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  const got = Buffer.from(m[1]!, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}
