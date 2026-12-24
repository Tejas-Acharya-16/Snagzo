"use client";

import Link from "next/link";
import { useBag } from "@/lib/useBag";
import { getProduct, type Product } from "@/lib/products";
import { offerProgress, progressLine } from "@/lib/offerProgress";
import { useEffect, useState } from "react";

type Props = { code: string; minSubtotal: number; perk: string; endsAt?: string };

/**
 * The bar above the tab bar, like a quick-commerce app: how far the bag is from the New Year code.
 * Shows only with pieces in the bag and only until the offer ends.
 */
export function OfferBar({ code, minSubtotal, perk, endsAt }: Props) {
  const { ids, ready } = useBag();
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (endsAt && Date.now() > new Date(endsAt).getTime()) setOver(true);
  }, [endsAt]);
  if (!ready || over) return null;
  const items = ids.map(getProduct).filter((p): p is Product => Boolean(p) && p!.status === "available");
  const p = offerProgress(items, { minSubtotal });
  if (!p) return null;
  const line = progressLine(p, code, perk);
  return (
    <div className="offer-bar" role="status">
      <div className="offer-bar-in">
        <p className="offer-bar-text">{line}</p>
        <div className="offer-bar-track" aria-hidden="true"><span style={{ width: `${Math.round(p.share * 100)}%` }} /></div>
      </div>
      <Link href="/bag" className="offer-bar-bag">Bag {ids.length}</Link>
    </div>
  );
}
