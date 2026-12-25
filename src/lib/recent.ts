"use client";

import { useEffect, useState } from "react";

/** Pieces this buyer opened lately, newest first, kept only on this phone. */
const KEY = "snagzo:recent";
const MAX = 12;
const ID = /^[a-z0-9-]{3,32}$/;

function read(): string[] {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && ID.test(x)).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function rememberView(id: string) {
  try { window.localStorage.setItem(KEY, JSON.stringify([id, ...read().filter((x) => x !== id)].slice(0, MAX))); } catch { /* storage blocked */ }
}

export function useRecent(): { ids: string[]; ready: boolean } {
  const [ids, setIds] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => { setIds(read()); setReady(true); }, []);
  return { ids, ready };
}
