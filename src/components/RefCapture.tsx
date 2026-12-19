"use client";

import { useEffect } from "react";
import { REFERRAL_PATTERN } from "@/config/offers";

export const REF_KEY = "snagzo:ref:v1";

/** A friend's link like snagzo.in/?ref=R-ABC234 remembers the code for checkout. */
export function RefCapture() {
  useEffect(() => {
    try {
      const code = new URLSearchParams(window.location.search).get("ref")?.toUpperCase() ?? "";
      if (REFERRAL_PATTERN.test(code)) localStorage.setItem(REF_KEY, code);
    } catch {
      /* storage blocked: the buyer can still type the code */
    }
  }, []);
  return null;
}
