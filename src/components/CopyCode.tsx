"use client";

import { useState } from "react";

/** A small Copy button next to an offer code. */
export function CopyCode({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="copy-code" onClick={async () => {
      try { await navigator.clipboard.writeText(code); setDone(true); window.setTimeout(() => setDone(false), 2000); } catch { /* clipboard blocked */ }
    }} aria-label={`Copy code ${code}`}>{done ? "Copied" : "Copy"}</button>
  );
}
