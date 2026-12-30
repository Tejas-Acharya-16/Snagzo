"use client";

import { useEffect, useRef, useState } from "react";
import type { FitResult } from "@/lib/fit";

/**
 * The turning figure. three.js loads only here, after the buyer asks for their fit. It turns slowly on its own
 * (not when the buyer asks for reduced motion), can be dragged round, and stops drawing when it scrolls out of view.
 */
export function FitView({ fit, photo }: { fit: FitResult; photo: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const angle = useRef(0);
  pausedRef.current = paused;

  useEffect(() => {
    let alive = true;
    let cleanup = () => {};
    (async () => {
      const el = host.current;
      if (!el) return;
      try {
        const [THREE, { buildScene, sampleColour }] = await Promise.all([import("three"), import("./scene")]);
        const colour = await sampleColour(photo);
        if (!alive) return;
        const built = buildScene(fit, colour);
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        const w = el.clientWidth;
        const h = Math.round(w * 1.25);
        renderer.setSize(w, h);
        renderer.domElement.setAttribute("aria-hidden", "true");
        el.appendChild(renderer.domElement);
        const camera = new THREE.PerspectiveCamera(30, w / h, 1, 2000);
        const dist = built.height * 2.15;
        camera.position.set(0, built.height * 0.6, dist);
        camera.lookAt(built.target);

        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let visible = true;
        let dragging = false;
        let lastX = 0;
        let frame = 0;
        const io = new IntersectionObserver(([e]) => { visible = Boolean(e?.isIntersecting); });
        io.observe(el);
        const down = (e: PointerEvent) => { dragging = true; lastX = e.clientX; renderer.domElement.setPointerCapture(e.pointerId); };
        const move = (e: PointerEvent) => { if (!dragging) return; angle.current += (e.clientX - lastX) * 0.012; lastX = e.clientX; };
        const up = () => { dragging = false; };
        renderer.domElement.addEventListener("pointerdown", down);
        renderer.domElement.addEventListener("pointermove", move);
        renderer.domElement.addEventListener("pointerup", up);
        renderer.domElement.addEventListener("pointercancel", up);
        renderer.domElement.style.touchAction = "pan-y";

        const tick = () => {
          frame = requestAnimationFrame(tick);
          if (!visible) return;
          if (!still && !dragging && !pausedRef.current) angle.current += 0.006;
          built.figure.rotation.y = angle.current;
          renderer.render(built.scene, camera);
        };
        tick();
        cleanup = () => {
          cancelAnimationFrame(frame);
          io.disconnect();
          built.dispose();
          renderer.dispose();
          renderer.domElement.remove();
        };
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => { alive = false; cleanup(); };
  }, [fit, photo]);

  const turnTo = (deg: number) => { angle.current = (deg * Math.PI) / 180; setPaused(true); };

  if (failed) return <p className="muted small">This phone could not draw the 3D figure. The fit and the flaw places below still apply.</p>;
  return (
    <div className="fit-view">
      <div ref={host} className="fit-canvas" role="img" aria-label={`A turning figure ${fit.body.heightCm} cm tall wearing this piece, with ${fit.flaws.length === 1 ? "its flaw" : "its flaws"} marked in red`} />
      <div className="fit-turn" role="group" aria-label="Turn the figure">
        <button type="button" onClick={() => turnTo(0)}>Front</button>
        <button type="button" onClick={() => turnTo(-90)}>Side</button>
        <button type="button" onClick={() => turnTo(180)}>Back</button>
        <button type="button" onClick={() => setPaused((p) => !p)} aria-pressed={!paused}>{paused ? "Turn" : "Stop"}</button>
      </div>
    </div>
  );
}
