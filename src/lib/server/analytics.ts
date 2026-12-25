import "server-only";

/**
 * The visitor count behind the admin dashboard. No cookies, no third-party script, nothing stored on the visitor's
 * device. The Worker sends the database a one-way hash of address + browser; the database salts it with a random
 * value that changes every day and is deleted after two days (008_admin.sql), so a visitor is counted once a day
 * and can never be followed across days. Raw addresses are never stored.
 */

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp|telegram|discord|curl|wget|python|axios|node-fetch|go-http|java\/|okhttp|monitor|uptime|pingdom|scan/i;

export function isBot(ua: string): boolean {
  return !ua || ua.length < 20 || BOT.test(ua);
}

export function deviceOf(ua: string): "phone" | "tablet" | "computer" {
  if (/ipad|tablet|kindle|silk|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android|windows phone/i.test(ua)) return "phone";
  return "computer";
}

const APP_REFERRERS: Record<string, string> = {
  "com.instagram.android": "instagram.com",
  "com.facebook.katana": "facebook.com",
  "com.google.android.gm": "mail.google.com",
  "com.whatsapp": "whatsapp.com",
  "com.google.android.googlequicksearchbox": "google.com",
};

/** Where a visitor came from, as a bare site name ("instagram.com"); null for direct visits and our own pages. */
export function referrerHost(ref: string | null | undefined, ownHost: string): string | null {
  if (!ref) return null;
  try {
    const u = new URL(ref);
    if (u.protocol === "android-app:") return APP_REFERRERS[u.hostname] ?? u.hostname.slice(0, 100);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    const host = u.hostname.toLowerCase().replace(/^(www|m|l|lm|mobile)\./, "");
    if (!host || host === ownHost.toLowerCase().replace(/^www\./, "")) return null;
    if (host === "t.co") return "x.com";
    return host.slice(0, 100);
  } catch {
    return null;
  }
}

/** The page, without query or hash; null for pages that are not counted (admin, API, odd input). */
export function countedPath(raw: unknown): { path: string; piece: string | null } | null {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//")) return null;
  const path = (raw.split(/[?#]/)[0] ?? "").slice(0, 200);
  if (!/^\/[A-Za-z0-9/_.-]*$/.test(path)) return null;
  if (/^\/(admin|api|_next)(\/|$)/.test(path)) return null;
  const piece = /^\/p\/([a-z0-9-]{3,32})\/?$/.exec(path)?.[1] ?? null;
  return { path, piece };
}

export async function fingerprint(ip: string, ua: string): Promise<string> {
  const data = new TextEncoder().encode(`${ip}|${ua}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Visitors who ask not to be tracked (Global Privacy Control or Do Not Track) are not counted. */
export function optedOut(req: Request): boolean {
  return req.headers.get("sec-gpc") === "1" || req.headers.get("dnt") === "1";
}
