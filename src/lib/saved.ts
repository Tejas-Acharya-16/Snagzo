"use client";

import { useCallback, useEffect, useState } from "react";

/** Pieces a buyer saved for later (a wishlist), kept only on this phone. */
const KEY = "snagzo:saved";
const MAX = 50;
const ID = /^[a-z0-9-]{3,32}$/;

function read(): string[] {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && ID.test(x)).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function useSaved() {
  const [ids, setIds] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setIds(read());
    setReady(true);
    const sync = (e: StorageEvent) => { if (e.key === KEY) setIds(read()); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const toggle = useCallback((id: string) => {
    const now = read();
    const next = now.includes(id) ? now.filter((x) => x !== id) : [id, ...now].slice(0, MAX);
    try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked: keep it for this visit */ }
    setIds(next);
  }, []);
  return { ids, ready, has: (id: string) => ids.includes(id), toggle };
}
