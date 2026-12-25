"use client";

import { useEffect, useState } from "react";
import { ReserveButton } from "./ReserveButton";
import { inr } from "@/lib/pricing";
import { offOf, priceOf, type Product } from "@/lib/products";

/**
 * Phones only: price and the main button stay in reach of the thumb while scrolling.
 * It hides while the page's own buy buttons are on screen, so the buyer never sees two sets at once.
 */
export function StickyBuy({ p }: { p: Product }) {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    const main = document.querySelector(".buy");
    if (!main || typeof IntersectionObserver === "undefined") { setHidden(false); return; }
    const io = new IntersectionObserver(([e]) => setHidden(Boolean(e?.isIntersecting)), { threshold: 0.2 });
    io.observe(main);
    return () => io.disconnect();
  }, []);

  return (
    <div className="buybar" aria-label="Price and add to bag" data-hidden={hidden ? "" : undefined} inert={hidden} aria-hidden={hidden || undefined}>
      <p className="buybar-price">
        <span className="now">{inr(priceOf(p))}</span>{offOf(p) !== null && <> <span className="off">{offOf(p)}% off</span></>}
      </p>
      <div className="buybar-btn"><ReserveButton p={p} compact /></div>
    </div>
  );
}
