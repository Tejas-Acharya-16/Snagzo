"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { previewMode } from "@/config/site";

/**
 * Counts a page view for the owner's dashboard: one small request to our own /api/v per page, with the page path and
 * where the visitor came from. No cookies, nothing stored on the device, no third party (src/lib/server/analytics.ts).
 * Not sent by automated browsers, or when the browser asks sites not to track (Global Privacy Control, Do Not Track).
 */
export function ViewBeacon() {
  const path = usePathname();
  useEffect(() => {
    if (previewMode || !path) return;
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean; doNotTrack?: string | null };
    if (nav.webdriver || nav.globalPrivacyControl || nav.doNotTrack === "1") return;
    // the referrer stays the same while the visitor moves between pages; the dashboard counts each visitor once per site
    const body = JSON.stringify({ p: path, r: document.referrer || null });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/v", blob)) {
      fetch("/api/v", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
    }
  }, [path]);
  return null;
}
