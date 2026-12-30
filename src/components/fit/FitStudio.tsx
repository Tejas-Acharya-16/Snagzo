"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useId, useState } from "react";
import { LIMITS, PREFERENCES, type FitResult, type Prefer, type Shape } from "@/lib/fit";
import { PhotoTryOn } from "./PhotoTryOn";

const FitView = dynamic(() => import("./FitView").then((m) => m.FitView), { ssr: false, loading: () => <div className="fit-canvas fit-loading">Drawing your figure…</div> });

const PREFER_LABEL: Record<Prefer, string> = { snug: "Snug", regular: "Regular", relaxed: "Relaxed", oversized: "Oversized" };

/**
 * Fit Studio: the buyer types height and weight, and sees how this exact piece (measured by hand) fits a body like
 * theirs, which size suits them best, and where each flaw sits on them, on a figure that turns 360°.
 * Nothing typed here is saved: not on the device, not on our server.
 */
export function FitStudio({ pieceId, defaultShape, photo, sizeHref }: { pieceId: string; defaultShape: Shape; photo: string; sizeHref: Record<string, string> }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [shape, setShape] = useState<Shape>(defaultShape);
  const [prefer, setPrefer] = useState<Prefer>("regular");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fit, setFit] = useState<FitResult | null>(null);

  const h = Number(height);
  const w = Number(weight);
  const valid = h >= LIMITS.minHeight && h <= LIMITS.maxHeight && w >= LIMITS.minWeight && w <= LIMITS.maxWeight;
  const feet = h > 0 ? `${Math.floor(h / 30.48)} ft ${Math.round((h % 30.48) / 2.54)} in` : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) { setError(`Type a height from ${LIMITS.minHeight} to ${LIMITS.maxHeight} cm and a weight from ${LIMITS.minWeight} to ${LIMITS.maxWeight} kg.`); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/fit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pieceId, heightCm: h, weightKg: w, shape, prefer }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not work out the fit.");
      setFit(data as FitResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not work out the fit. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <section className="fit-studio" aria-labelledby={`${id}-h`}>
        <h2 id={`${id}-h`} className="fit-h">Fit Studio</h2>
        <p className="small">See this exact piece on a body your size, and where its flaw sits on you.</p>
        <button type="button" className="btn btn-ghost btn-wide" onClick={() => setOpen(true)}>Try it on your size</button>
      </section>
    );
  }

  const rec = fit?.recommended ? fit.sizes.find((s) => s.id === fit.recommended) : null;
  // a size nobody has measured yet is never guessed from a brand chart
  const unmeasured = fit ? fit.sizes.filter((s) => s.lines.length === 0).map((s) => s.size) : [];
  const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  return (
    <section className="fit-studio" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="fit-h">Fit Studio</h2>
      <form className="fit-form" onSubmit={submit} noValidate>
        <label>
          <span>Height, cm</span>
          <input inputMode="numeric" type="number" min={LIMITS.minHeight} max={LIMITS.maxHeight} value={height} onChange={(e) => setHeight(e.target.value)} placeholder="175" aria-describedby={`${id}-ft`} />
          <span id={`${id}-ft`} className="muted small">{feet && valid ? feet : " "}</span>
        </label>
        <label>
          <span>Weight, kg</span>
          <input inputMode="numeric" type="number" min={LIMITS.minWeight} max={LIMITS.maxWeight} value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="70" />
        </label>
        <fieldset className="fit-seg">
          <legend>Build</legend>
          {(["male", "female"] as Shape[]).map((s) => (
            <label key={s} className={shape === s ? "seg-on" : undefined}>
              <input type="radio" name={`${id}-shape`} value={s} checked={shape === s} onChange={() => setShape(s)} />
              {s === "male" ? "Men's" : "Women's"}
            </label>
          ))}
        </fieldset>
        <fieldset className="fit-seg fit-seg-4">
          <legend>Fit you like</legend>
          {PREFERENCES.map((p) => (
            <label key={p} className={prefer === p ? "seg-on" : undefined}>
              <input type="radio" name={`${id}-prefer`} value={p} checked={prefer === p} onChange={() => setPrefer(p)} />
              {PREFER_LABEL[p]}
            </label>
          ))}
        </fieldset>
        <button type="submit" className="btn btn-wide" disabled={busy}>{busy ? "Working it out…" : "Show my fit"}</button>
        <p className="muted small">Your height and weight are used for this answer only. We do not save them.</p>
        {error && <p className="fit-error" role="alert">{error}</p>}
      </form>

      {fit && (
        <div className="fit-result" aria-live="polite">
          <p className="fit-answer">
            {fit.recommended === null
              ? unmeasured.length > 0
                ? `Size ${fit.thisPiece.size} is not your fit. Size${unmeasured.length > 1 ? "s" : ""} ${list(unmeasured)} ${unmeasured.length > 1 ? "are" : "is"} not measured yet, so we cannot tell for ${unmeasured.length > 1 ? "them" : "it"}.`
                : "None of the sizes fits you well in this cut."
              : fit.recommended === fit.thisPiece.id ? `Size ${fit.thisPiece.size} is your best fit.`
              : <>Size <Link href={sizeHref[fit.recommended] ?? `/p/${fit.recommended}`}>{rec?.size}</Link> fits you better than {fit.thisPiece.size}.</>}
          </p>
          <p>{fit.thisPiece.summary}</p>
          <ul className="fit-lines">
            {fit.thisPiece.lines.map((l) => <li key={l.dim} className={`fit-${l.tone}`}>{l.text}</li>)}
          </ul>
          <FitView fit={fit} photo={photo} />
          <p className="muted small">A figure built from your height and weight, not a photo of you. Real bodies differ, so allow about 4 cm either way.</p>
          <h3 className="fit-h3">{fit.flaws.length === 1 ? "Where the flaw sits on you" : "Where the flaws sit on you"}</h3>
          {fit.allHidden && <p className="fit-hidden">Nobody sees {fit.flaws.length === 1 ? "this flaw" : "these flaws"} when you wear it.</p>}
          <ol className="fit-flaws">
            {fit.flaws.map((f) => <li key={f.index}>{f.text}{f.cmFromHem !== null && f.visibility !== "hidden" ? ` About ${f.cmFromHem} cm above the hem.` : ""}</li>)}
          </ol>
          <PhotoTryOn pieceId={fit.pieceId} />
        </div>
      )}
    </section>
  );
}
