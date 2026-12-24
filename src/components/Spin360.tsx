"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

type Props = {
  /** the clean model photo shown until the buyer opens the 360° view */
  cover: string;
  /** turn frames, in order, starting from the front */
  frames: string[];
  alt: string;
  width: number;
  height: number;
};

type Conn = { saveData?: boolean; effectiveType?: string };

/** On Data Saver or 2G, extra frames load only when the buyer asks for the 360° view. */
function slowNetwork(): boolean {
  const c = (navigator as Navigator & { connection?: Conn }).connection;
  return !!c && (c.saveData === true || c.effectiveType === "slow-2g" || c.effectiveType === "2g");
}

// one request per frame per visit, shared by every viewer on the page
const cache = new Map<string, Promise<void>>();

/** Rejects when a frame did not arrive. A failed frame is forgotten, so the next try asks for it again. */
function preload(urls: string[]): Promise<void> {
  return Promise.all(
    urls.map((u) => {
      let p = cache.get(u);
      if (!p) {
        p = new Promise<void>((done, fail) => {
          const img = new Image();
          img.decoding = "async";
          img.onload = () => void img.decode().catch(() => undefined).then(done);
          img.onerror = () => {
            cache.delete(u);
            fail(new Error(`360° frame did not load: ${u}`));
          };
          img.src = u;
        });
        cache.set(u, p);
      }
      return p;
    }),
  ).then(() => undefined);
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * Photo 1 that can turn. Only the model photo loads with the page. The turn frames load
 * after the page has finished loading and the browser is idle (or when the buyer opens the
 * view), so they never slow the first paint. Swiping the gallery still works until the
 * buyer taps "360° view"; then dragging turns the piece.
 */
export function Spin360({ cover, frames, alt, width, height }: Props) {
  const n = frames.length;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [on, setOn] = useState(false);
  const [frame, setFrame] = useState(0);
  const [dragged, setDragged] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; start: number; id: number } | null>(null);
  const raf = useRef(0);
  const wanted = useRef(false);

  // the parent builds a new array on every render; the frames only change when the names do
  const key = frames.join("|");
  /** true when every frame is in; a failure stays quiet until the buyer opens the view */
  const warm = useCallback(
    () => preload(key.split("|")).then(() => { setReady(true); return true; }, () => false),
    [key],
  );

  useEffect(() => {
    if (slowNetwork()) return;
    // Safari has no requestIdleCallback
    const idleApi: Partial<Pick<Window, "requestIdleCallback" | "cancelIdleCallback">> = window;
    let stopped = false;
    let idle = 0;
    let timer = 0;
    const go = () => {
      if (!stopped) void warm();
    };
    const schedule = () => {
      if (idleApi.requestIdleCallback) idle = idleApi.requestIdleCallback(go, { timeout: 4000 });
      else timer = window.setTimeout(go, 1500);
    };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });
    return () => {
      stopped = true;
      window.removeEventListener("load", schedule);
      if (idle) idleApi.cancelIdleCallback?.(idle);
      window.clearTimeout(timer);
    };
  }, [warm]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  function turnOnce() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t0 = performance.now();
    const ms = 2400;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const eased = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      setFrame(mod(Math.round(eased * n), n));
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }

  async function open() {
    wanted.current = true;
    setFailed(false);
    setOn(true);
    const ok = await warm();
    if (!wanted.current) return; // closed while loading
    if (!ok) {
      wanted.current = false;
      setOn(false);
      setFailed(true);
      return;
    }
    stage.current?.focus({ preventScroll: true });
    turnOnce();
  }

  function close() {
    wanted.current = false;
    cancelAnimationFrame(raf.current);
    drag.current = null;
    setOn(false);
    setFrame(0);
  }

  function nudge(by: number) {
    cancelAnimationFrame(raf.current);
    setDragged(true);
    setFrame((f) => mod(f + by, n));
  }

  function onDown(e: PointerEvent<HTMLDivElement>) {
    if (!on || !ready || e.button > 0) return;
    if ((e.target as HTMLElement).closest("button")) return;
    cancelAnimationFrame(raf.current);
    drag.current = { x: e.clientX, start: frame, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const per = ((stage.current?.clientWidth ?? 320) * 1.1) / n;
    const next = mod(d.start + Math.round((e.clientX - d.x) / per), n);
    if (next !== d.start) setDragged(true);
    setFrame(next);
  }

  function onUp(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === e.pointerId) drag.current = null;
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (!on) return;
    if (e.key === "ArrowRight") { e.preventDefault(); nudge(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); nudge(-1); }
    else if (e.key === "Escape") close();
  }

  const loading = on && !ready;

  return (
    <div
      ref={stage}
      className={`spin${on ? " spin-on" : ""}`}
      onPointerEnter={() => { if (!slowNetwork()) void warm(); }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={onKey}
      tabIndex={on ? 0 : -1}
      aria-roledescription={on ? "360 degree view" : undefined}
      aria-label={on ? `${alt}. 360° view: drag, or use the left and right arrow keys, to turn it.` : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cover} alt={alt} width={width} height={height} loading="eager" decoding="async" draggable={false} />
      {ready && frames.map((f, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={f} className="spin-frame" data-show={on && frame === i ? "" : undefined} src={f} alt="" aria-hidden="true" width={width} height={height} draggable={false} />
      ))}

      {on && ready && (
        <>
          <button type="button" className="spin-arrow spin-left" aria-label="Turn left" onClick={() => nudge(-1)}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>
          </button>
          <button type="button" className="spin-arrow spin-right" aria-label="Turn right" onClick={() => nudge(1)}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 5 7 7-7 7" /></svg>
          </button>
          {!dragged && <span className="spin-hint" aria-hidden="true">Drag to turn</span>}
        </>
      )}

      <button
        type="button"
        className="spin-btn"
        aria-pressed={on}
        onClick={() => (on ? close() : void open())}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="12" cy="12" rx="9" ry="3.6" />
          <path d="m17.5 6.2 2.3 2.2-3 .9" />
          <path d="M12 3v18" strokeDasharray="2 2.6" />
        </svg>
        {loading ? "Loading 360°" : on ? "Close 360°" : "360° view"}
      </button>
      {failed && <span className="spin-hint" role="status">The 360° view did not load. Tap to try again.</span>}
    </div>
  );
}
