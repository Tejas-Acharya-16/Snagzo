"use client";

import Link from "next/link";
import { useBag } from "@/lib/useBag";

export function BagLink() {
  const { ids, ready } = useBag();
  const n = ready ? ids.length : 0;
  return (
    <Link href="/bag" className="bag-link" aria-label={n ? `Bag, ${n} ${n === 1 ? "piece" : "pieces"}` : "Bag"}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
        <path d="M5 8h14l-1 12H6L5 8Z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" strokeLinecap="round" />
      </svg>
      {n > 0 && <span className="bag-count" aria-hidden="true">{n}</span>}
    </Link>
  );
}
