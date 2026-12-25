"use client";

import Link from "next/link";
import { useState } from "react";
import { useSaved } from "@/lib/saved";

/** Save for later (wishlist) and share, next to the title, like the big shopping apps. */
export function SaveShare({ id, title }: { id: string; title: string }) {
  const saved = useSaved();
  const [note, setNote] = useState("");
  const on = saved.has(id);

  const share = async () => {
    const url = window.location.href.split("#")[0]!;
    try {
      if (navigator.share) { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url);
      setNote("Link copied");
    } catch {
      setNote("");
    }
    window.setTimeout(() => setNote(""), 2500);
  };

  return (
    <div className="save-share">
      <button type="button" className={`chip-btn${on ? " on" : ""}`} aria-pressed={on} onClick={() => saved.toggle(id)}>
        <span aria-hidden="true">{on ? "♥" : "♡"}</span> {on ? "Saved" : "Save"}
      </button>
      <button type="button" className="chip-btn" onClick={share}><span aria-hidden="true">↗</span> Share</button>
      {saved.ready && saved.ids.length > 0 && <Link href="/saved" className="text-link small">Saved ({saved.ids.length})</Link>}
      <span className="muted small" role="status">{note}</span>
    </div>
  );
}
