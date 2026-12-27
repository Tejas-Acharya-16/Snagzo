"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useBag } from "@/lib/useBag";
import { useSaved } from "@/lib/saved";
import { useLiveUnavailable } from "@/lib/useStock";

type Size = { id: string; size: string; label?: string };

/**
 * On a store card: a heart to save the piece, and a quick "+" that adds a size to the bag without opening the page.
 * The size list only holds sizes that can be bought right now. Sits on top of the card's link, never inside it.
 */
export function CardActions({ id, label, sizes, canAdd }: { id: string; label: string; sizes: Size[]; canAdd: boolean }) {
  const saved = useSaved();
  const bag = useBag();
  const taken = useLiveUnavailable();
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const on = saved.has(id);
  const choices = sizes.filter((s) => !taken.has(s.id));

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  const add = (s: Size) => {
    if (!bag.has(s.id)) bag.add(s.id);
    setAdded(s.label ?? s.size);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        className={`card-heart${on ? " on" : ""}`}
        aria-pressed={on}
        aria-label={on ? `Remove ${label} from saved` : `Save ${label}`}
        onClick={() => saved.toggle(id)}
      >
        <span aria-hidden="true">{on ? "♥" : "♡"}</span>
      </button>
      {canAdd && choices.length > 0 && (
        <div className="card-quick" ref={box}>
          {added ? (
            <Link href="/bag" className="card-added" role="status">Size {added} in bag</Link>
          ) : (
            <button type="button" className="card-plus" aria-expanded={open} aria-label={`Add ${label} to bag`} onClick={() => setOpen((v) => !v)}>
              <span aria-hidden="true">+</span>
            </button>
          )}
          {open && (
            <div className="card-sizes" role="group" aria-label="Pick a size">
              <p>Pick a size</p>
              <div>
                {choices.map((s) => (
                  <button key={s.id} type="button" onClick={() => add(s)} aria-label={`Size ${s.label ?? s.size}, add to bag`}>{s.label ?? s.size}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
