"use client";

import { site } from "@/config/site";
import { fewLine } from "@/lib/lowStock";
import { useState } from "react";
import { useLiveWatch } from "./useLiveWatch";

/** One size of a piece: the sold-out switch (saved to the site) and the private count (saved to the database). */
export function SizeControls({ id, size, label, status, units }: { id: string; size: string; label?: string; status: "available" | "reserved" | "sold"; units: number | null }) {
  const [state, setState] = useState(status === "sold" ? "sold" : "available");
  const [count, setCount] = useState(units === null ? "" : String(units));
  const [saved, setSaved] = useState(units === null ? "" : String(units));
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const live = useLiveWatch();

  const flip = async (next: "available" | "sold") => {
    if (next === state || busy) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/admin/status", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status: next }),
    }).catch(() => null);
    setBusy(false);
    if (res?.status === 401) { location.reload(); return; }
    if (!res?.ok) {
      const b = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
      setMsg(b?.error ?? "Didn't save. Try again.");
      return;
    }
    setState(next);
    live.watch({ ids: [id], status: next });
  };

  const saveCount = async () => {
    if (count === saved) return;
    const units = count.trim() === "" ? null : Math.max(0, Math.floor(Number(count)));
    if (units !== null && !Number.isFinite(units)) { setMsg("Enter a number, or leave it empty."); return; }
    const res = await fetch("/api/admin/stock", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, units }),
    }).catch(() => null);
    if (res?.status === 401) { location.reload(); return; }
    if (!res?.ok) { setMsg("The count didn't save. Try again."); return; }
    setSaved(count);
    setMsg(units === null ? "Count cleared."
      : units >= 1 && units <= site.lowStockAt ? `Count saved. Shoppers now see "${fewLine(units, size)}"`
      : "Count saved. Only you see it.");
  };

  return (
    <div>
      <div className="adm-size">
        <b>{label ?? size}</b>
        <div className="adm-switch" role="group" aria-label={`Size ${label ?? size}`}>
          <button type="button" aria-pressed={state === "available"} disabled={busy} onClick={() => flip("available")}>In stock</button>
          <button type="button" aria-pressed={state === "sold"} disabled={busy} onClick={() => flip("sold")}>Sold out</button>
        </div>
        <label>
          <span className="sr-only">How many {size} you have (shoppers see it only at {site.lowStockAt} or fewer)</span>
          <input type="number" inputMode="numeric" min={0} placeholder="count" value={count}
            onChange={(e) => setCount(e.target.value)} onBlur={saveCount}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
        </label>
      </div>
      {(msg || live.text) && <p className="adm-sub" style={{ margin: "4px 0 0 58px", fontSize: ".85rem" }} role="status">{msg ?? live.text}</p>}
    </div>
  );
}
