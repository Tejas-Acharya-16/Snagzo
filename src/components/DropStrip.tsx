"use client";

import { useEffect, useState } from "react";
import { site } from "@/config/site";
import { dropLine } from "@/lib/drops";
import { DropAlerts } from "./DropAlerts";

/**
 * The weekly drop, said plainly: when new pieces go up and why waiting can cost you a size. The date fills in after
 * the page loads, so a page built days ago never shows a stale date. No countdown and no stock numbers.
 */
export function DropStrip() {
  const [when, setWhen] = useState<string | null>(null);
  useEffect(() => setWhen(dropLine()), []);
  if (!site.drops.active) return null;
  return (
    <section className="drop-strip" aria-label="Weekly drop">
      <div className="wrap drop-strip-in">
        <p><strong>New drop every {site.drops.dayName}.</strong> Limited pieces in each size. Order early to get yours.</p>
        <span className="drop-when" aria-live="polite">{when ?? `Every ${site.drops.dayName}`}</span>
        <DropAlerts />
      </div>
    </section>
  );
}
