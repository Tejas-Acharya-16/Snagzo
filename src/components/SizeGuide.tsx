"use client";

import { useRef } from "react";

type Row = { size: string; label?: string; measurements: Record<string, number> };

const LABELS: Record<string, string> = {
  chest: "Chest", bust: "Bust", length: "Length", shoulder: "Shoulder", sleeve: "Sleeve", waist: "Waist", hip: "Hip", rise: "Rise", inseam: "Inseam", thigh: "Thigh", width: "Width",
};

/**
 * "Size guide" beside the sizes: one sheet with every size of this model side by side, measured flat by hand.
 * A size not measured yet says so; nothing is filled in from a brand chart.
 */
export function SizeGuide({ rows, current, ask }: { rows: Row[]; current: string; ask: string | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r.measurements)))];
  const missing = rows.filter((r) => Object.keys(r.measurements).length === 0).map((r) => r.size);
  const cm = (v: number | undefined) => (v === undefined ? "–" : `${v}`);

  return (
    <>
      <button type="button" className="size-guide-btn" onClick={() => ref.current?.showModal()}>Size guide</button>
      <dialog ref={ref} className="size-guide" aria-labelledby="sg-h" onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        <div className="sg-inner">
          <div className="sg-head">
            <h2 id="sg-h">Size guide</h2>
            <button type="button" className="sg-close" aria-label="Close size guide" onClick={() => ref.current?.close()}>×</button>
          </div>
          <p className="muted small">Measured by hand with the piece laid flat, in cm. Compare with a piece you own that fits well.</p>
          {keys.length > 0 ? (
            <div className="sg-scroll">
              <table className="measure sg-table">
                <thead>
                  <tr><th scope="col">Size</th>{rows.map((r) => <th key={r.size} scope="col" aria-current={r.size === current ? "true" : undefined}>{r.label ?? r.size}</th>)}</tr>
                </thead>
                <tbody>
                  {keys.map((k) => (
                    <tr key={k}><th scope="row">{LABELS[k] ?? k}</th>{rows.map((r) => <td key={r.size} aria-current={r.size === current ? "true" : undefined}>{cm(r.measurements[k])}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>This piece has not been measured yet.</p>
          )}
          {missing.length > 0 && keys.length > 0 && (
            <p className="muted small">Size {missing.join(", ")} not measured yet{ask ? <>. <a href={ask} target="_blank" rel="noopener noreferrer">Ask on WhatsApp</a> and we will measure it for you.</> : "."}</p>
          )}
          <p className="small"><strong>How to measure:</strong> chest is armpit to armpit, length is the top of the shoulder to the hem, sleeve is the shoulder seam to the cuff.</p>
        </div>
      </dialog>
    </>
  );
}
