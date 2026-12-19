"use client";

import Link from "next/link";
import { fixFor, partlyFixable } from "@/lib/fixes";
import { inr } from "@/lib/pricing";
import type { Product } from "@/lib/products";
import { useBag } from "@/lib/useBag";

/**
 * "Fix it before we ship": an optional, paid repair or cleaning of the flaw.
 * Off unless the buyer turns it on (no pre-ticked boxes). The fee is shown before they choose.
 */
export function FixOption({ p, compact = false }: { p: Product; compact?: boolean }) {
  const bag = useBag();
  const fix = fixFor(p);
  if (p.status !== "available") return null;

  if (!fix) {
    return compact ? null : (
      <p className="fix-none">This flaw is in the fabric, so it cannot be fixed. The price allows for that.</p>
    );
  }

  const on = bag.ready && bag.wantsFix(p.id);
  const id = `fix-${p.id}`;
  return (
    <div className={`fix-opt${on ? " on" : ""}${compact ? " compact" : ""}`}>
      <label htmlFor={id}>
        <input id={id} type="checkbox" checked={on} disabled={!bag.ready} onChange={(e) => bag.setFix(p.id, e.target.checked)} />
        <span className="fix-main">
          <strong>Fix it before we ship</strong>
          <span className="fix-price">+{inr(fix.price)}</span>
        </span>
      </label>
      {!compact && (
        <div className="fix-detail">
          <ul>
            {fix.jobs.map((j) => (
              <li key={j.label}><strong>{j.label}.</strong> {j.expect}</li>
            ))}
          </ul>
          <p className="muted small">
            We send you a photo of the fixed piece before it ships.
            {partlyFixable(p) ? " Only the flaws listed here are fixed; the others stay as shown." : ""}{" "}
            <Link href="/policies/terms#fixes">How fixes work</Link>
          </p>
        </div>
      )}
      {compact && <p className="muted small fix-compact-note">{fix.jobs.map((j) => j.label).join(". ")}.</p>}
    </div>
  );
}
