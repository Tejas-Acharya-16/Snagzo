"use client";

import { site } from "@/config/site";
import Link from "next/link";
import { useMemo, useState } from "react";
import { FIXES, FIX_KINDS, type FixKind } from "@/config/fixes";
import { GRADES, GRADE_ORDER, inr, offShown, priceFor, type Grade } from "@/lib/pricing";
import { useLiveWatch } from "./useLiveWatch";
import { sizeLabel } from "@/lib/sizeNumber";

/** Same shape as ModelInput in src/lib/server/admin/listings.ts (the server checks everything again). */
type Size = { size: string; status: "available" | "sold"; units: number | null; measurements: Record<string, number> };
type Flaw = { image: number; x: number; y: number; at: { x: number; y: number } | null; note: string; side: "inside" | "outside"; fix: FixKind | null };
type Photo = { keep: string; src: string } | { upload: string; src: string };
export type FormStart = {
  editing: string | null;
  brand: string; title: string; category: string; fit: "men" | "women" | "unisex"; material: string | null; origin: string;
  mrp: number | null; grade: Grade; off: number | null; price: number | null; note: string | null; many: boolean;
  sizes: Size[]; label: number; flaws: Flaw[];
  photos: { keep: string; src: string }[];
};

const CATEGORIES: [string, string][] = [
  ["shirt", "Shirt"], ["tee", "T-shirt"], ["top", "Top"], ["kurta", "Kurta"], ["dress", "Dress"], ["jeans", "Jeans"],
  ["trousers", "Trousers"], ["joggers", "Joggers"], ["skirt", "Skirt"], ["jacket", "Jacket"], ["hoodie", "Hoodie"], ["other", "Other"],
];
const PRESETS = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];
const MEASURES: [string, string][] = [["chest", "Chest"], ["length", "Length"], ["shoulder", "Shoulder"], ["sleeve", "Sleeve"], ["waist", "Waist"], ["hip", "Hip"], ["inseam", "Inseam"]];
const W = 1200, H = 1500, STONE = "#E5E8DE", MAX = 680 * 1024;

/**
 * Makes a phone photo ready for the site in the browser: turned the right way up, padded (never cropped, so a flaw at
 * the edge is never cut off) to 1200 x 1500 on the site's stone colour, and saved as WebP under 700 KB. Drawing it on a
 * canvas drops every bit of metadata, including the GPS location phones save inside photos.
 */
async function prepare(file: File): Promise<string> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = STONE;
  ctx.fillRect(0, 0, W, H);
  const k = Math.min(W / bmp.width, H / bmp.height);
  const w = bmp.width * k, h = bmp.height * k;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, (W - w) / 2, (H - h) / 2, w, h);
  bmp.close();
  const encode = (type: string, q: number) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, q));
  let blob: Blob | null = null;
  for (const q of [0.82, 0.74, 0.66, 0.56, 0.46]) {
    blob = await encode("image/webp", q);
    if (blob && blob.type !== "image/webp") blob = await encode("image/jpeg", q); // Safari cannot write WebP
    if (blob && blob.size <= MAX) break;
  }
  if (!blob || blob.size > MAX) throw new Error("too big");
  return await new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob!);
  });
}

function pointFrom(e: React.MouseEvent<HTMLElement>): { x: number; y: number } {
  const box = e.currentTarget.getBoundingClientRect();
  const x = Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100));
  const y = Math.min(100, Math.max(0, ((e.clientY - box.top) / box.height) * 100));
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

function PinBox({ src, pin, onPick, label }: { src: string; pin: { x: number; y: number } | null; onPick: (p: { x: number; y: number }) => void; label: string }) {
  return (
    <div className="adm-pinbox" onClick={(e) => onPick(pointFrom(e))} role="presentation">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={label} />
      {pin && <span className="adm-pin" style={{ left: `${pin.x}%`, top: `${pin.y}%` }} />}
    </div>
  );
}

export function ProductForm({ start }: { start: FormStart }) {
  const [f, setF] = useState(() => ({
    ...start, material: start.material ?? "", note: start.note ?? "",
    mode: (start.mrp === null && (start.price !== null || !start.editing) ? "set" : "tag") as "set" | "tag",
    mrp: start.mrp ?? 0, off: start.off ?? 75, price: start.price ?? 0,
  }));
  const [photos, setPhotos] = useState<Photo[]>(start.photos);
  const [label, setLabel] = useState(start.label);
  const [sizes, setSizes] = useState<Size[]>(start.sizes);
  const [flaws, setFlaws] = useState<Flaw[]>(start.flaws);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; list?: string[] } | null>(null);
  const [done, setDone] = useState(false);
  const live = useLiveWatch();
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const g = GRADES[f.grade];
  const price = useMemo(() => (f.mode === "set" ? f.price : f.mrp > 0 ? priceFor(f.mrp, f.off) : 0), [f.mode, f.price, f.mrp, f.off]);

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy("Getting the photos ready…");
    setError(null);
    const room = 8 - photos.length;
    const list = Array.from(files).slice(0, room);
    const out: Photo[] = [];
    for (const file of list) {
      try {
        const data = await prepare(file);
        out.push({ upload: data, src: data });
      } catch {
        setError({ text: `"${file.name}" could not be read. On an iPhone, pick it from Photos rather than Files.` });
      }
    }
    setPhotos((p) => [...p, ...out]);
    if (files.length > room) setError({ text: "A piece can have 8 photos at most. The extra ones were left out." });
    setBusy(null);
  };

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= photos.length) return;
    const p = [...photos];
    [p[i], p[j]] = [p[j]!, p[i]!];
    setPhotos(p);
    const remap = (n: number) => (n === i ? j : n === j ? i : n);
    setLabel(remap(label));
    setFlaws(flaws.map((fl) => ({ ...fl, image: remap(fl.image) })));
  };
  const remove = (i: number) => {
    setPhotos(photos.filter((_, n) => n !== i));
    const shift = (n: number) => (n > i ? n - 1 : n);
    setLabel(label === i ? 1 : shift(label));
    setFlaws(flaws.map((fl) => ({ ...fl, image: fl.image === i ? Math.min(1, photos.length - 2) : shift(fl.image) })));
  };

  const toggleSize = (s: string) => {
    const has = sizes.some((x) => x.size.toUpperCase() === s.toUpperCase());
    if (has) {
      if (start.sizes.some((x) => x.size.toUpperCase() === s.toUpperCase())) {
        setError({ text: `Size ${s} is already on the shop. Mark it sold out instead of removing it.` });
        return;
      }
      setSizes(sizes.filter((x) => x.size.toUpperCase() !== s.toUpperCase()));
    } else {
      setSizes([...sizes, { size: s.toUpperCase(), status: "available", units: null, measurements: {} }]);
    }
  };
  const patchSize = (i: number, patch: Partial<Size>) => setSizes(sizes.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  const patchFlaw = (i: number, patch: Partial<Flaw>) => setFlaws(flaws.map((x, n) => (n === i ? { ...x, ...patch } : x)));

  const save = async () => {
    setError(null);
    if (photos.length < 3) { setError({ text: "Add at least 3 photos: the clean front, the brand label and a close-up of the flaw." }); return; }
    if (!sizes.length) { setError({ text: "Pick at least one size." }); return; }
    setBusy("Saving…");
    const body = {
      editing: start.editing,
      brand: f.brand, title: f.title, category: f.category, fit: f.fit, material: f.material.trim() || null, origin: f.origin,
      mrp: f.mode === "tag" ? f.mrp : null, off: f.mode === "tag" ? f.off : null, price: f.mode === "set" ? f.price : null,
      grade: f.grade, note: f.note.trim() || null, many: f.many,
      sizes, label, flaws,
      photos: photos.map((p) => ("keep" in p ? { keep: p.keep } : { upload: p.upload })),
    };
    const res = await fetch("/api/admin/models", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(null);
    if (!res) { setError({ text: "You seem to be offline. Nothing was saved; try again when you're connected." }); return; }
    if (res.status === 401) { setError({ text: "Your session ran out. Copy anything you typed, then reload the page and sign in." }); return; }
    const out = (await res.json().catch(() => ({}))) as { error?: string; problems?: string[]; ids?: string[]; sig?: string };
    if (!res.ok) { setError({ text: out.error ?? "Didn't save. Try again.", list: out.problems }); return; }
    setDone(true);
    live.watch({ ids: out.ids ?? [], sig: out.sig });
  };

  const photoSrc = (i: number) => photos[i]?.src ?? "";
  const canAddFlaw = flaws.length < 4;

  if (done) {
    return (
      <div className="adm-card">
        <h2 style={{ marginTop: 0 }}>{start.editing ? "Changes saved" : "Piece saved"}</h2>
        <p role="status">{live.text}</p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="adm-btn" href="/admin/products">Back to products</Link>
          <a className="adm-btn ghost" href="/admin/products/new">Add another piece</a>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <section className="adm-card adm-section">
        <h3>Photos</h3>
        <p className="adm-sub">Photo 1 is the clean front. Add the brand label and a close-up of each flaw. Up to 8.</p>
        <div className="adm-photos">
          {photos.map((p, i) => (
            <div className="adm-photo" key={i}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt={`Photo ${i + 1}`} />
              <span className="tag adm-chip">{i === 0 ? "1 · front" : i === label ? `${i + 1} · label` : i + 1}</span>
              <div className="bar">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move photo ${i + 1} earlier`}>◀</button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === photos.length - 1} aria-label={`Move photo ${i + 1} later`}>▶</button>
                {i > 0 && i !== label && <button type="button" onClick={() => setLabel(i)}>Label</button>}
                <button type="button" onClick={() => remove(i)} aria-label={`Remove photo ${i + 1}`}>Remove</button>
              </div>
            </div>
          ))}
        </div>
        {photos.length < 8 && (
          <label className="adm-btn ghost" style={{ marginTop: 12 }}>
            Add photos
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
          </label>
        )}
      </section>

      <section className="adm-card adm-section">
        <h3>The piece</h3>
        <div className="adm-row">
          <label className="adm-field"><span>Brand (from the label)</span>
            <input type="text" value={f.brand} onChange={(e) => set("brand", e.target.value)} required maxLength={40} /></label>
          <label className="adm-field"><span>Title</span>
            <input type="text" value={f.title} onChange={(e) => set("title", e.target.value)} required maxLength={80} placeholder="Plaid flannel overshirt, dusty blue" /></label>
        </div>
        <div className="adm-row">
          <label className="adm-field"><span>Type</span>
            <select value={f.category} onChange={(e) => set("category", e.target.value)}>
              {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select></label>
          <label className="adm-field"><span>For</span>
            <select value={f.fit} onChange={(e) => set("fit", e.target.value as typeof f.fit)}>
              <option value="men">Men</option><option value="women">Women</option><option value="unisex">Everyone</option>
            </select></label>
          <label className="adm-field"><span>Material</span>
            <input type="text" value={f.material} onChange={(e) => set("material", e.target.value)} maxLength={60} placeholder="100% cotton" /></label>
          <label className="adm-field"><span>Made in (from the label)</span>
            <input type="text" value={f.origin} onChange={(e) => set("origin", e.target.value)} required maxLength={40} placeholder="India" /></label>
        </div>
      </section>

      <section className="adm-card adm-section">
        <h3>Price</h3>
        {!start.editing && (
          <div className="adm-pick" role="group" aria-label="How the price shows">
            <button type="button" aria-pressed={f.mode === "set"} onClick={() => set("mode", "set")}>Set price</button>
            <button type="button" aria-pressed={f.mode === "tag"} onClick={() => set("mode", "tag")}>Tag price with a discount</button>
          </div>
        )}
        <div className="adm-row">
          {f.mode === "set" ? (
            <label className="adm-field"><span>Price shoppers pay (₹)</span>
              <input type="number" inputMode="numeric" min={9} value={f.price || ""} onChange={(e) => set("price", Math.floor(Number(e.target.value)))} required />
              {start.editing && <small>You can lower it; it can't go up once listed.</small>}</label>
          ) : (
            <label className="adm-field"><span>Price on the tag (₹)</span>
              <input type="number" inputMode="numeric" min={100} value={f.mrp || ""} onChange={(e) => set("mrp", Math.floor(Number(e.target.value)))} required
                readOnly={Boolean(start.editing)} />
              {start.editing && <small>The tag price stays as listed.</small>}</label>
          )}
          <label className="adm-field"><span>Flaw size</span>
            <select value={f.grade} onChange={(e) => {
              const next = e.target.value as Grade;
              setF((x) => ({ ...x, grade: next, off: Math.min(GRADES[next].max, Math.max(GRADES[next].min, x.off)) }));
            }}>
              {GRADE_ORDER.map((k) => <option key={k} value={k}>{GRADES[k].label}{f.mode === "tag" ? ` (${GRADES[k].min} to ${GRADES[k].max}% off)` : ""}</option>)}
            </select></label>
          {f.mode === "tag" && (
            <label className="adm-field"><span>Discount: {f.off}% off</span>
              <input type="range" min={g.min} max={g.max} step={1} value={f.off} onChange={(e) => set("off", Number(e.target.value))} /></label>
          )}
        </div>
        <p style={{ margin: 0 }}>
          {price <= 0 ? (f.mode === "set" ? "Enter the price." : "Enter the tag price to see the price.")
            : f.mode === "set" ? <>Shoppers pay <b>{inr(price)}</b>. No tag price or discount is shown.</>
            : <>Shoppers pay <b>{inr(price)}</b> ({offShown(f.mrp, price)}% off {inr(f.mrp)}). Prices end in 9 and round down.</>}
        </p>
      </section>

      <section className="adm-card adm-section">
        <h3>Sizes</h3>
        <div className="adm-pick" role="group" aria-label="Sizes">
          {PRESETS.map((s) => (
            <button type="button" key={s} aria-pressed={sizes.some((x) => x.size === s)} onClick={() => toggleSize(s)}>{sizeLabel(s, f)}</button>
          ))}
          {sizes.filter((x) => !PRESETS.includes(x.size)).map((x) => (
            <button type="button" key={x.size} aria-pressed onClick={() => toggleSize(x.size)}>{x.size}</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "end", margin: "8px 0 12px" }}>
          <label className="adm-field" style={{ margin: 0, maxWidth: 160 }}><span>Other size</span>
            <input type="text" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="32, 7-8Y" maxLength={12} /></label>
          <button type="button" className="adm-btn ghost small" onClick={() => { if (custom.trim()) { toggleSize(custom.trim()); setCustom(""); } }}>Add size</button>
        </div>
        <label style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
          <input type="checkbox" checked={f.many} onChange={(e) => set("many", e.target.checked)} />
          I have more than one of each size (shoppers can keep ordering until you mark a size sold out)
        </label>
        {sizes.map((s, i) => (
          <details key={s.size} className="adm-flaw">
            <summary><b>{sizeLabel(s.size, f)}</b> · {s.status === "sold" ? "sold out" : "in stock"}{s.units !== null ? ` · ${s.units} with you` : ""} · measurements</summary>
            <div className="adm-row" style={{ marginTop: 10 }}>
              <label className="adm-field"><span>On the shop</span>
                <select value={s.status} onChange={(e) => patchSize(i, { status: e.target.value as Size["status"] })}>
                  <option value="available">In stock</option><option value="sold">Sold out</option>
                </select></label>
              <label className="adm-field"><span>How many you have</span>
                <input type="number" inputMode="numeric" min={0} value={s.units ?? ""} placeholder="not counted"
                  onChange={(e) => patchSize(i, { units: e.target.value === "" ? null : Math.max(0, Math.floor(Number(e.target.value))) })} />
                <small>Only you see the number. At {site.lowStockAt} or fewer, shoppers see &quot;Only {site.lowStockAt} left&quot;.</small></label>
            </div>
            <p className="adm-sub" style={{ margin: "4px 0 6px" }}>Flat measurements in cm (leave empty if you don't have them):</p>
            <div className="adm-row">
              {MEASURES.map(([k, l]) => (
                <label key={k} className="adm-field"><span>{l}</span>
                  <input type="number" inputMode="decimal" min={1} step="0.5" value={s.measurements[k] ?? ""}
                    onChange={(e) => {
                      const m = { ...s.measurements };
                      if (e.target.value === "") delete m[k]; else m[k] = Number(e.target.value);
                      patchSize(i, { measurements: m });
                    }} /></label>
              ))}
            </div>
          </details>
        ))}
      </section>

      <section className="adm-card adm-section">
        <h3>Flaws</h3>
        <p className="adm-sub">For each flaw: pick its close-up photo and tap the flaw, then tap where it is on photo 1. Say how big it is in cm or mm.</p>
        {photos.length < 2 && <p className="adm-empty">Add photos first.</p>}
        {photos.length >= 2 && flaws.map((fl, i) => (
          <div key={i} className="adm-flaw">
            <h3>Flaw {i + 1}</h3>
            <div className="adm-pick" role="group" aria-label={`Close-up photo for flaw ${i + 1}`}>
              {photos.map((_, n) => n > 0 && (
                <button type="button" key={n} aria-pressed={fl.image === n} onClick={() => patchFlaw(i, { image: n })}>Photo {n + 1}</button>
              ))}
            </div>
            <div className="adm-two" style={{ alignItems: "start" }}>
              <div>
                <p className="adm-sub" style={{ margin: "0 0 6px" }}>Tap the flaw on photo {fl.image + 1}</p>
                <PinBox src={photoSrc(fl.image)} pin={{ x: fl.x, y: fl.y }} label={`Photo ${fl.image + 1}`} onPick={(p) => patchFlaw(i, p)} />
              </div>
              <div>
                <p className="adm-sub" style={{ margin: "0 0 6px" }}>Tap where it is on the whole piece (photo 1)</p>
                <PinBox src={photoSrc(0)} pin={fl.at} label="Photo 1" onPick={(p) => patchFlaw(i, { at: p })} />
              </div>
            </div>
            <label className="adm-field" style={{ marginTop: 10 }}><span>What it is, where, and how big</span>
              <textarea value={fl.note} maxLength={160} onChange={(e) => patchFlaw(i, { note: e.target.value })}
                placeholder="Inside: a small mended spot on an inner seam, about 2 cm. Not seen when worn." /></label>
            <div className="adm-row">
              <label className="adm-field"><span>Side</span>
                <select value={fl.side} onChange={(e) => patchFlaw(i, { side: e.target.value as Flaw["side"] })}>
                  <option value="outside">Outside (on the face of the fabric)</option><option value="inside">Inside (not seen when worn)</option>
                </select></label>
              <label className="adm-field"><span>Can you fix it before shipping?</span>
                <select value={fl.fix ?? ""} onChange={(e) => patchFlaw(i, { fix: (e.target.value || null) as FixKind | null })}>
                  <option value="">No fix offered</option>
                  {FIX_KINDS.map((k) => <option key={k} value={k}>{FIXES[k].label} (₹{FIXES[k].price})</option>)}
                </select></label>
            </div>
            {flaws.length > 1 && <button type="button" className="adm-btn ghost small" onClick={() => setFlaws(flaws.filter((_, n) => n !== i))}>Remove this flaw</button>}
          </div>
        ))}
        {photos.length >= 2 && canAddFlaw && (
          <button type="button" className="adm-btn ghost small" style={{ marginTop: 12 }}
            onClick={() => setFlaws([...flaws, { image: Math.min(2, photos.length - 1), x: 50, y: 50, at: null, note: "", side: "outside", fix: null }])}>
            Add another flaw
          </button>
        )}
      </section>

      <section className="adm-card adm-section">
        <label className="adm-field"><span>Note under the title (optional)</span>
          <textarea value={f.note} maxLength={300} onChange={(e) => set("note", e.target.value)} /></label>
      </section>

      {error && (
        <div className="adm-msg err" role="alert">
          {error.text}
          {error.list && <ul>{error.list.map((x) => <li key={x}>{x}</li>)}</ul>}
        </div>
      )}
      <div className="adm-sticky">
        <button className="adm-btn" type="submit" disabled={Boolean(busy)}>{busy ?? (start.editing ? "Save changes" : "Save and put on the shop")}</button>
        <Link href="/admin/products">Cancel</Link>
        <small className="adm-sub" style={{ margin: 0 }}>The shop updates about 2 minutes after you save.</small>
      </div>
    </form>
  );
}
