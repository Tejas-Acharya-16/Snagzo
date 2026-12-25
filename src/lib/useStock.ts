"use client";

import { useEffect, useState } from "react";
import { previewMode, site } from "@/config/site";
import { parseFew } from "@/lib/lowStock";

type Live = { unavailable: Set<string>; few: Record<string, number> };
const EMPTY: Live = { unavailable: new Set(), few: {} };

let pending: Promise<Live> | null = null;

function load(): Promise<Live> {
  pending ??= fetch("/api/stock")
    .then((r) => (r.ok ? r.json() : {}))
    .then((d: { unavailable?: unknown; few?: unknown }) => ({
      unavailable: new Set(Array.isArray(d.unavailable) ? d.unavailable.filter((x): x is string => typeof x === "string") : []),
      few: parseFew(d.few, site.lowStockAt),
    }))
    .catch(() => EMPTY);
  return pending;
}

/** Live stock (the pages themselves are built ahead of time). */
function useLive(): Live {
  const [live, setLive] = useState<Live>(EMPTY);
  useEffect(() => {
    if (!site.orderingOpen || previewMode) return;
    let on = true;
    load().then((l) => on && setLive(l));
    return () => { on = false; };
  }, []);
  return live;
}

/** Pieces sold or being paid for right now. */
export function useLiveUnavailable(): Set<string> {
  return useLive().unavailable;
}

/** Sizes with only a few left, by the owner's own count: listing id to units (1 to site.lowStockAt). */
export function useFewLeft(): Record<string, number> {
  return useLive().few;
}
