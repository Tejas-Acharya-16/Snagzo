"use client";

import { useEffect, useId, useState } from "react";

/** Shrinks the photo in the browser and drops everything but the pixels (no location or camera data leaves the phone). */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const url = canvas.toDataURL("image/jpeg", 0.86);
  return url.slice(url.indexOf(",") + 1);
}

/**
 * The optional photo part of Fit Studio. Shown only when it is set up. The buyer ticks the consent box themselves,
 * picks a full-length photo, and gets one AI picture back. Nothing is saved, and the picture says it does not show
 * the flaw, so it never hides one.
 */
export function PhotoTryOn({ pieceId }: { pieceId: string }) {
  const id = useId();
  const [on, setOn] = useState(false);
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [image, setImage] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/tryon").then((r) => r.json()).then((d: { on?: boolean }) => setOn(Boolean(d.on))).catch(() => setOn(false));
  }, []);

  if (!on) return null;

  async function go() {
    if (!consent || !file) { setError("Tick the box and choose a photo first."); return; }
    setBusy(true);
    setError(null);
    try {
      const photo = await shrink(file);
      const res = await fetch("/api/tryon", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pieceId, photo, consent: true }) });
      const data = (await res.json()) as { image?: string; error?: string };
      if (!res.ok || !data.image?.startsWith("data:image/jpeg;base64,")) throw new Error(data.error ?? "Could not make the picture.");
      setImage(data.image);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not make the picture.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tryon">
      <h3 className="fit-h3">See it on me</h3>
      <p className="small">Upload a full-length photo of yourself, facing the camera, and get one picture of you in this piece.</p>
      <label className="check tryon-consent">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>I am 18 or older, this is a photo of me, and I agree that it is sent to Snagzo's try-on service (running on Hugging Face's servers) to make one picture, then deleted. Snagzo does not save it.</span>
      </label>
      <label className="tryon-file">
        <span>Your photo</span>
        <input id={`${id}-file`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <button type="button" className="btn btn-wide" onClick={go} disabled={busy || !consent || !file}>{busy ? "Making your picture, up to a minute…" : "Make my picture"}</button>
      {error && <p className="fit-error" role="alert">{error}</p>}
      {image && (
        <figure className="tryon-out">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="AI picture of you wearing this piece" />
          <figcaption className="small">
            An AI picture made from your photo. It does not show the flaw: see where the flaw sits on the figure above.
            {" "}<button type="button" className="linkish" onClick={() => setImage(null)}>Remove the picture</button>
          </figcaption>
        </figure>
      )}
    </div>
  );
}
