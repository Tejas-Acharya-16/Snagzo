"use client";

import { useEffect, useState } from "react";

type State = "unknown" | "unsupported" | "iphone-install" | "off" | "on" | "denied" | "not-set-up";
const SIZES = ["XS", "S", "M", "L", "XL", "XXL", "28", "30", "32", "34", "36"];

function b64ToBytes(b64: string): Uint8Array {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

/**
 * "Tell me on Friday": a browser notification when the weekly drop has pieces in the buyer's fit and sizes.
 * Opt-in only, through the browser's own permission prompt; nothing is asked or kept but this browser's push address
 * and the sizes picked. Turning it off is one tap. No countdown, no pressure.
 */
export function DropAlerts() {
  const [state, setState] = useState<State>("unknown");
  const [open, setOpen] = useState(false);
  const [fit, setFit] = useState<"men" | "women" | "any">("any");
  const [sizes, setSizes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const iphone = /iPhone|iPad/.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState(iphone && !standalone ? "iphone-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") { setState("denied"); return; }
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function turnOn() {
    setBusy(true);
    setMsg(null);
    try {
      const keyRes = await fetch("/api/alerts");
      const { publicKey } = (await keyRes.json()) as { publicKey: string | null };
      if (!publicKey) { setState("not-set-up"); return; }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setState(permission === "denied" ? "denied" : "off"); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) as BufferSource });
      const res = await fetch("/api/alerts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint, fit, sizes }) });
      if (!res.ok) {
        await sub.unsubscribe();
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setMsg(data.error ?? "Could not turn on alerts. Try again.");
        return;
      }
      setState("on");
      setOpen(false);
    } catch {
      setMsg("Could not turn on alerts on this browser.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/alerts", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  if (state === "unknown" || state === "unsupported" || state === "not-set-up") {
    return state === "not-set-up" ? <p className="small muted">Drop alerts are coming soon.</p> : null;
  }
  if (state === "iphone-install") return <p className="small muted">On iPhone, add Snagzo to your Home Screen to get Friday drop alerts.</p>;
  if (state === "denied") return <p className="small muted">Notifications are blocked for Snagzo in this browser’s settings.</p>;
  if (state === "on") {
    return (
      <p className="small drop-alerts-on">
        Friday alerts are on. <button type="button" className="linkish" onClick={turnOff} disabled={busy}>Turn off</button>
      </p>
    );
  }
  if (!open) return <button type="button" className="btn btn-ghost drop-alerts-btn" onClick={() => setOpen(true)}>Tell me on Friday</button>;
  return (
    <div className="drop-alerts">
      <fieldset className="fit-seg fit-seg-3">
        <legend>Pieces for</legend>
        {(["men", "women", "any"] as const).map((f) => (
          <label key={f} className={fit === f ? "seg-on" : undefined}>
            <input type="radio" name="da-fit" value={f} checked={fit === f} onChange={() => setFit(f)} />
            {f === "men" ? "Men" : f === "women" ? "Women" : "Both"}
          </label>
        ))}
      </fieldset>
      <fieldset className="drop-sizes">
        <legend>Your sizes (leave empty for all)</legend>
        {SIZES.map((s) => (
          <label key={s} className={sizes.includes(s) ? "seg-on" : undefined}>
            <input type="checkbox" checked={sizes.includes(s)} onChange={(e) => setSizes((xs) => (e.target.checked ? [...xs, s] : xs.filter((x) => x !== s)))} />
            {s}
          </label>
        ))}
      </fieldset>
      <button type="button" className="btn btn-wide" onClick={turnOn} disabled={busy}>{busy ? "Turning on…" : "Turn on Friday alerts"}</button>
      <p className="muted small">One notification on drop days, only when your sizes come in. We keep no name or number.</p>
      {msg && <p className="fit-error" role="alert">{msg}</p>}
    </div>
  );
}
