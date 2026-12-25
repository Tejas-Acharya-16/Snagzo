import { previewMode } from "@/config/site";

/**
 * The steps between a visit and a payment that a page view alone cannot show, for the owner's drop-off funnel on /admin.
 * Sent like a page view (components/ViewBeacon.tsx): one small request to our own /api/v, no cookies, nothing stored
 * on the device, never sent by automated browsers or when the browser asks sites not to track. The server turns it into
 * a per-day hash the same way it does for views, so a step can be counted but never followed across days.
 */
export const FUNNEL_STEPS = ["bag_add", "pay_click", "pay_closed", "pay_failed", "area_blocked"] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export function isFunnelStep(x: unknown): x is FunnelStep {
  return typeof x === "string" && (FUNNEL_STEPS as readonly string[]).includes(x);
}

export function funnelStep(step: FunnelStep): void {
  if (previewMode || typeof window === "undefined") return;
  try {
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean; doNotTrack?: string | null };
    if (nav.webdriver || nav.globalPrivacyControl || nav.doNotTrack === "1") return;
    const body = JSON.stringify({ p: location.pathname, s: step });
    if (!navigator.sendBeacon?.("/api/v", new Blob([body], { type: "application/json" }))) {
      fetch("/api/v", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
    }
  } catch { /* counting must never break the shop */ }
}
