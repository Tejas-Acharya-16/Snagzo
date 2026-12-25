"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { funnelStep } from "@/lib/funnel";
import { BAG_MAX, readBag, readFixes, sanitizeBag, sanitizeFixes, writeBag, writeFixes } from "./bag";

type BagApi = {
  /** one id per unit: two of a size is that id twice */
  ids: string[];
  ready: boolean;
  has: (id: string) => boolean;
  /** adds n (default 1) more, up to the bag's and the listing's limits */
  add: (id: string, n?: number) => void;
  /** how many of this listing are in the bag */
  qty: (id: string) => number;
  /** sets the number of this listing (0 removes it); sanitizeBag keeps it inside the limits */
  setQty: (id: string, n: number) => void;
  remove: (id: string) => void;
  clear: () => void;
  /** pieces the buyer wants fixed before dispatch */
  fixes: string[];
  wantsFix: (id: string) => boolean;
  setFix: (id: string, on: boolean) => void;
};

const BagContext = createContext<BagApi | null>(null);

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // storage blocked
  }
}

export function BagProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<string[]>([]);
  const [fixes, setFixes] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setIds(readBag(storage()));
    setFixes(readFixes(storage()));
    setReady(true);
  }, []);

  const commitFixes = useCallback((next: string[]) => {
    const clean = sanitizeFixes(next);
    setFixes(clean);
    writeFixes(storage(), clean);
  }, []);

  const commit = useCallback((next: string[]) => {
    const clean = sanitizeBag(next);
    setIds(clean);
    writeBag(storage(), clean);
  }, []);

  const api = useMemo<BagApi>(
    () => ({
      ids,
      ready,
      has: (id) => ids.includes(id),
      add: (id, n = 1) => {
        const before = ids.length;
        const next = sanitizeBag([...ids, ...Array.from({ length: Math.max(0, Math.min(n, BAG_MAX)) }, () => id)]);
        if (next.length > before) {
          commit(next);
          funnelStep("bag_add");
        }
      },
      qty: (id) => ids.filter((x) => x === id).length,
      setQty: (id, n) => {
        const have = ids.filter((x) => x === id).length;
        const want = Math.max(0, Math.min(Math.floor(n), BAG_MAX));
        if (want === have) return;
        if (want === 0) {
          commit(ids.filter((x) => x !== id));
          commitFixes(fixes.filter((x) => x !== id));
          return;
        }
        if (want < have) {
          // drop units from the end so the line keeps its place in the bag
          let drop = have - want;
          const next = [...ids];
          for (let i = next.length - 1; i >= 0 && drop > 0; i--) if (next[i] === id) { next.splice(i, 1); drop--; }
          commit(next);
          return;
        }
        commit([...ids, ...Array.from({ length: want - have }, () => id)]);
      },
      remove: (id) => {
        commit(ids.filter((x) => x !== id));
        commitFixes(fixes.filter((x) => x !== id));
      },
      clear: () => {
        commit([]);
        commitFixes([]);
      },
      fixes,
      wantsFix: (id) => fixes.includes(id),
      setFix: (id, on) => commitFixes(on ? [...fixes.filter((x) => x !== id), id] : fixes.filter((x) => x !== id)),
    }),
    [ids, fixes, ready, commit, commitFixes],
  );

  return <BagContext.Provider value={api}>{children}</BagContext.Provider>;
}

export function useBag(): BagApi {
  const ctx = useContext(BagContext);
  if (!ctx) throw new Error("useBag must be used inside BagProvider");
  return ctx;
}
