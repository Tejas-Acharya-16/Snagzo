"use client";

import { useState } from "react";
import { GRADES, type Grade } from "@/lib/pricing";

export type MapDefect = { x: number; y: number; note: string };

type Props = {
  src: string;
  alt: string;
  /** height / width of the picture */
  aspect: number;
  defects: MapDefect[];
  grade: Grade;
  /** which flaw is selected first */
  initial?: number;
};

export const ZOOM = 3;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Where to put a zoomed background so that point (x, y) in percent sits in the middle of the lens. */
export function lensPosition(x: number, y: number, aspect: number): { px: number; py: number } {
  const px = clamp01(((x / 100) * ZOOM - 0.5) / (ZOOM - 1));
  const py = clamp01(((y / 100) * ZOOM * aspect - 0.5) / (ZOOM * aspect - 1));
  return { px: px * 100, py: py * 100 };
}

export function DefectMap({ src, alt, aspect, defects, grade, initial = 0 }: Props) {
  const [sel, setSel] = useState(initial);
  const current = defects[Math.min(sel, Math.max(0, defects.length - 1))];
  if (!current) return null;
  const { px, py } = lensPosition(current.x, current.y, aspect);

  return (
    <div className={`dmap dmap-${grade}`}>
      <div className="dmap-frame" style={{ aspectRatio: `1 / ${aspect}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} width={600} height={Math.round(600 * aspect)} decoding="async" />
        {defects.map((d, i) => (
          <button
            key={i}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className={`pin${i === sel ? " pin-on" : ""}`}
            style={{ left: `${d.x}%`, top: `${d.y}%` }}
            onClick={() => setSel(i)}
          >
            <span className="pin-ring" />
          </button>
        ))}
      </div>

      <div className="dmap-read" aria-live="polite">
        <div
          className="lens"
          role="img"
          aria-label="Close-up of the flaw"
          style={{
            backgroundImage: `url(${src})`,
            backgroundSize: `${ZOOM * 100}% auto`,
            backgroundPosition: `${px}% ${py}%`,
          }}
        />
        <p className="dmap-note">
          <strong>{GRADES[grade].label}.</strong> {current.note}
        </p>
      </div>

      {defects.length > 1 && (
      <ol className="flaw-list" aria-label="Flaws on this piece">
        {defects.map((d, i) => (
          <li key={i}>
            <button type="button" aria-pressed={i === sel} onClick={() => setSel(i)}>
              <span className="flaw-n">{i + 1}</span>
              <span>{d.note}</span>
            </button>
          </li>
        ))}
      </ol>
      )}
    </div>
  );
}
