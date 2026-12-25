"use client";

import Link from "next/link";
import { useSaved } from "@/lib/saved";

/** Wishlist heart in the header, with how many pieces are saved. */
export function SavedLink() {
  const { ids, ready } = useSaved();
  const n = ready ? ids.length : 0;
  return (
    <Link href="/saved" className="bag-link saved-link" aria-label={n ? `Saved, ${n} ${n === 1 ? "piece" : "pieces"}` : "Saved pieces"}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
        <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
      </svg>
      {n > 0 && <span className="bag-count" aria-hidden="true">{n}</span>}
    </Link>
  );
}
