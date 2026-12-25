"use client";

import { useEffect, useState } from "react";
import { ADDR_KEY } from "@/lib/address";
import { EXPRESS_LINE, cutoffLine, etaFor } from "@/lib/delivery";
import { site } from "@/config/site";
import { useBag } from "@/lib/useBag";

/** Delivery promise plus a pincode check, under the buy buttons. */
export function DeliveryCheck({ productId }: { productId: string }) {
  const bag = useBag();
  const [pin, setPin] = useState("");
  // worked out on the device after the page loads, because the page itself is built ahead of time
  const [cutoff, setCutoff] = useState<string | null>(null);

  // the pincode from an earlier checkout on this device, if there is one
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ADDR_KEY) ?? "null") as { pincode?: unknown } | null;
      if (saved && typeof saved.pincode === "string" && /^\d{6}$/.test(saved.pincode)) setPin(saved.pincode);
    } catch { /* storage blocked */ }
    setCutoff(cutoffLine());
  }, []);

  const eta = etaFor(pin, bag.wantsFix(productId));
  return (
    <div className="deliver">
      <p className="deliver-head">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM17.5 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
        </svg>
        <span><strong>{EXPRESS_LINE}</strong> {site.shipping.karnatakaDays} in the rest of Karnataka</span>
      </p>
      {cutoff && <p className="deliver-cutoff">{cutoff}</p>}
      {site.shipping.onlyKarnataka && <p className="deliver-area">We deliver only in Karnataka for now.</p>}
      <label className="deliver-pin">
        <span>Check your pincode</span>
        <input
          inputMode="numeric" autoComplete="postal-code" maxLength={6} placeholder="560001" value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} aria-describedby="deliver-result"
        />
      </label>
      <p id="deliver-result" className={`deliver-result${eta ? ` eta-${eta.kind}` : ""}`} role="status" aria-live="polite">
        {eta ? <>{eta.by && <span className="eta-by">{eta.by}</span>}<strong>{eta.headline}</strong> {eta.detail}</> : null}
      </p>
    </div>
  );
}
