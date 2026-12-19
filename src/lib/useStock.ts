"use client";

import { useEffect, useState } from "react";
import { previewMode, site } from "@/config/site";

let pending: Promise<Set<string>> | null = null;

/** Pieces sold or being paid for right now (the pages themselves are built ahead of time). */
export function useLiveUnavailable(): Set<string> {
  const [set, setSet] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!site.orderingOpen || previewMode) return;
    pending ??= fetch("/api/stock")
      .then((r) => (r.ok ? r.json() : { unavailable: [] }))
      .then((d: { unavailable?: unknown }) => new Set(Array.isArray(d.unavailable) ? d.unavailable.filter((x): x is string => typeof x === "string") : []))
      .catch(() => new Set<string>());
    let live = true;
    pending.then((s) => live && setSet(s));
    return () => { live = false; };
  }, []);
  return set;
}
