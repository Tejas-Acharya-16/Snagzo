"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Want = { ids: string[]; status?: string; sig?: string };

/**
 * After a save, the site rebuilds itself (about two minutes). This asks the running site every 10 seconds whether it
 * has the change yet, for up to 8 minutes, and says so in plain words.
 */
export function useLiveWatch() {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const watch = useCallback((want: Want) => {
    if (timer.current) clearTimeout(timer.current);
    const started = Date.now();
    setText("Saved. The shop is updating, usually in about 2 minutes.");
    const q = new URLSearchParams({ ids: want.ids.join(",") });
    if (want.status) q.set("status", want.status);
    if (want.sig) q.set("sig", want.sig);
    const tick = async () => {
      const res = await fetch(`/api/admin/live?${q}`, { cache: "no-store" }).catch(() => null);
      const body = res?.ok ? ((await res.json().catch(() => ({}))) as { live?: boolean }) : {};
      if (body.live) { setText("Live on the shop now."); return; }
      if (Date.now() - started > 8 * 60_000) {
        setText("Saved, but the shop hasn't updated after 8 minutes. The build may have failed; check Cloudflare (Workers > snagzo > Deployments).");
        return;
      }
      timer.current = setTimeout(tick, 10_000);
    };
    timer.current = setTimeout(tick, 10_000);
  }, []);
  return { text, watch };
}
