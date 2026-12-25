"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { funnelStep } from "@/lib/funnel";
import { BAG_MAX, readBag, readFixes, sanitizeBag, sanitizeFixes, writeBag, writeFixes } from "./bag";

type BagApi = {
  ids: string[];
  ready: boolean;
  has: (id: string) => boolean;
  add: (id: string) => void;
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
      add: (id) => {
        if (ids.length < BAG_MAX && !ids.includes(id)) {
          commit([...ids, id]);
          funnelStep("bag_add");
        }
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
