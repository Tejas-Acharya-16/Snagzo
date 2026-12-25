"use client";

import { useState } from "react";

const STEP: Record<string, { action: "pack" | "ship" | "deliver" | "refunded"; label: string } | undefined> = {
  paid: { action: "pack", label: "Mark packed" },
  cod_placed: { action: "pack", label: "Mark packed" },
  packed: { action: "ship", label: "Mark shipped" },
  shipped: { action: "deliver", label: "Mark delivered" },
  needs_refund: { action: "refunded", label: "I refunded it in Razorpay" },
};

/** The next fulfilment step for one order. Only moves forward, and only from the status this page showed. */
export function OrderActions({ id, status }: { id: string; status: string }) {
  const step = STEP[status];
  const [courier, setCourier] = useState("Shiprocket");
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!step) return null;
  const go = async () => {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/admin/move", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: step.action, expected: status, ...(step.action === "ship" ? { courier, tracking } : {}) }),
    }).catch(() => null);
    if (res?.status === 401) { location.reload(); return; }
    if (res?.ok) { location.reload(); return; }
    const b = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    setMsg(b?.error ?? "Didn't save. Try again.");
    setBusy(false);
  };
  return (
    <div className="adm-actions">
      {step.action === "ship" && (
        <>
          <label className="adm-field"><span>Courier</span>
            <input type="text" value={courier} onChange={(e) => setCourier(e.target.value)} maxLength={60} /></label>
          <label className="adm-field"><span>Tracking number</span>
            <input type="text" value={tracking} onChange={(e) => setTracking(e.target.value)} maxLength={60} /></label>
        </>
      )}
      <button type="button" className="adm-btn small" disabled={busy || (step.action === "ship" && (!courier.trim() || !tracking.trim()))} onClick={go}>
        {busy ? "Saving…" : step.label}
      </button>
      {msg && <p className="adm-msg err" role="alert" style={{ margin: 0 }}>{msg}</p>}
    </div>
  );
}
