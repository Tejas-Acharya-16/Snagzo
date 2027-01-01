"use client";

import { useEffect, useRef, useState } from "react";
import { imageUrl, type Product } from "@/lib/products";
import { photoName } from "@/lib/photos";
import { FlawMarks } from "./FlawMarks";
import { FlawWhere, compareText, flawMm } from "./FlawScale";
import { Spin360 } from "./Spin360";

/**
 * Phone: swipe through the photos, one at a time, with a "2 / 5" counter and a row of thumbnails to jump to any photo.
 * Laptop: photos in a grid.
 * Photo 1 is the clean piece. Flaw close-ups come after it, with a red ring
 * around each flaw that the buyer can switch off to see the flaw unmarked.
 */
export function ProductGallery({ p }: { p: Product }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [marks, setMarks] = useState(true);
  const [zoomAt, setZoomAt] = useState<number | null>(null);

  function onScroll() {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    setIndex(Math.round(el.scrollLeft / el.clientWidth));
  }

  function go(i: number) {
    track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" });
  }

  const flawsOn = (i: number) => p.defects.filter((d) => d.image === i);

  return (
    <div className="gallery">
      <div className="gallery-track" ref={track} onScroll={onScroll} tabIndex={0} aria-label={`Photos of ${p.title}. Swipe for more.`}>
        {p.images.map((f, i) => {
          const flaws = flawsOn(i);
          const isFlaw = flaws.length > 0;
          return (
            <figure key={f} className={`gallery-slide${i === index ? " active" : ""}${isFlaw ? " is-flaw" : ""}`}>
              {i === 0 && p.spin ? (
                <Spin360 cover={imageUrl(p, f)} frames={p.spin.map((x) => imageUrl(p, x))} alt={`${p.brand} ${p.title}: front`} width={960} height={Math.round(960 * p.aspect)} />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageUrl(p, f)}
                  alt={isFlaw ? `${p.title}: close-up of the flaw. ${flaws.map((d) => d.note).join(" ")}` : `${p.title}: ${photoName(p, i).toLowerCase()}`}
                  width={960}
                  height={Math.round(960 * p.aspect)}
                  loading={i === 0 ? "eager" : "lazy"}
                  decoding="async"
                />
              )}
              {isFlaw && marks && <FlawMarks marks={flaws} aspect={p.aspect} grade={p.grade} numbered={flaws.length > 1} />}
              {isFlaw && (
                <>
                  <span className="flaw-tag">Close-up, with a ruler</span>
                  {flaws[0]?.at && (
                    <span className="where-inset">
                      <FlawWhere p={p} at={flaws[0].at} size="md" />
                      <span className="where-cap">Where it is</span>
                    </span>
                  )}
                  <button type="button" className="marks-toggle" aria-pressed={!marks} onClick={() => setMarks(!marks)}>
                    {marks ? "Hide mark" : "Show mark"}
                  </button>
                </>
              )}
              {isFlaw && (() => {
                const mm = flawMm(flaws[0]!.note);
                return mm ? <span className="real-size">Shown much bigger than real. Real size {mm < 10 ? `${mm} mm` : `${+(mm / 10).toFixed(1)} cm`}: {compareText(mm).toLowerCase()}.</span> : null;
              })()}
              <button type="button" className="zoom-btn" aria-label={`Zoom photo ${i + 1}: ${photoName(p, i)}`} onClick={() => setZoomAt(i)}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21M10.5 7.5v6M7.5 10.5h6" /></svg>
              </button>
              <figcaption className="sr-only">{photoName(p, i)}</figcaption>
            </figure>
          );
        })}
      </div>
      {zoomAt !== null && (
        <ZoomViewer p={p} start={zoomAt} isFlaw={(i) => flawsOn(i).length > 0} onClose={(i) => { setZoomAt(null); go(i); }} />
      )}
      {p.images.length > 1 && (
        <span className="gallery-count" aria-hidden="true">{index + 1} / {p.images.length}</span>
      )}
      {p.images.length > 1 && (
        <div className="gallery-thumbs" role="group" aria-label={`Choose a photo. Photo ${index + 1} of ${p.images.length} is showing.`}>
          {p.images.map((f, i) => (
            <button
              key={f}
              type="button"
              className={flawsOn(i).length ? "thumb-flaw" : undefined}
              aria-label={`Photo ${i + 1} of ${p.images.length}: ${photoName(p, i)}${flawsOn(i).length ? ", the flaw" : ""}`}
              aria-current={i === index ? "true" : undefined}
              onClick={() => go(i)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl(p, f)} alt="" width={64} height={Math.round(64 * p.aspect)} loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Full-screen photo viewer: tap the photo to see it twice as big, pinch on a phone, arrows for the next photo.
 * Flaw photos open without the red ring, so the buyer sees the flaw exactly as it is.
 */
function ZoomViewer({ p, start, isFlaw, onClose }: { p: Product; start: number; isFlaw: (i: number) => boolean; onClose: (i: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(start);
  const [big, setBig] = useState(false);
  const n = p.images.length;
  const at = useRef(start);
  at.current = i;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal?.();
    const close = () => onClose(at.current);
    d.addEventListener("close", close);
    return () => d.removeEventListener("close", close);
  }, [onClose]);

  const step = (by: number) => { setBig(false); setI((x) => (x + by + n) % n); };
  const f = p.images[i]!;

  return (
    <dialog
      ref={ref}
      className="zoom-dialog"
      aria-label={`Photo ${i + 1} of ${n}, zoomed`}
      onKeyDown={(e) => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); }}
    >
      <div className="zoom-bar">
        <span>Photo {i + 1} of {n}: {photoName(p, i)}{isFlaw(i) ? " (flaw, unmarked)" : ""}</span>
        <span className="zoom-nav">
          {n > 1 && <button type="button" className="btn btn-ghost" onClick={() => step(-1)} aria-label="Previous photo">Prev</button>}
          {n > 1 && <button type="button" className="btn btn-ghost" onClick={() => step(1)} aria-label="Next photo">Next</button>}
          <button type="button" className="btn btn-dark" onClick={() => ref.current?.close()} autoFocus>Close</button>
        </span>
      </div>
      <div className={`zoom-stage${big ? " big" : ""}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl(p, f)}
          alt={`${p.title}: ${photoName(p, i).toLowerCase()}${big ? ", zoomed in" : ""}`}
          width={960}
          height={Math.round(960 * p.aspect)}
          onClick={() => setBig((b) => !b)}
        />
      </div>
    </dialog>
  );
}
