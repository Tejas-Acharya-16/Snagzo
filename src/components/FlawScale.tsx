import { imageUrl, type Product } from "@/lib/products";

/**
 * The ₹5 coin: the one everyone has in their pocket (many shops in Bengaluru refuse ₹10 coins).
 * The brass ₹5 is 23 mm across (RBI); the 2019 series is 25 mm. We draw 23 mm, the smaller one.
 */
const COIN_MM = 23;

/** "about 4 mm" -> 4, "about 1.3 cm" -> 13. Null if the note has no size. */
export function flawMm(note: string): number | null {
  const m = /(\d+(?:\.\d+)?)\s?(mm|cm)\b/i.exec(note);
  if (!m) return null;
  const n = parseFloat(m[1]!);
  return m[2]!.toLowerCase() === "cm" ? n * 10 : n;
}

export function compareText(mm: number): string {
  if (mm <= 9) return "Much smaller than a ₹5 coin";
  if (mm < 22) return "Smaller than a ₹5 coin";
  if (mm <= 25) return "About the size of a ₹5 coin";
  return "Bigger than a ₹5 coin";
}

const LINEAR = /thread|snag|pull|stitch|seam|tear|scratch|line/i;

/**
 * The flaw drawn at the same scale as a ₹5 coin, so a 4 mm snag looks like what it is.
 * Threads and snags are drawn as a line of their length; spots, holes and stains as a round mark.
 */
export function SizeCompare({ note }: { note: string }) {
  const mm = flawMm(note);
  if (mm === null) return null;
  const k = 2.6; // px per mm, on screen
  const coin = COIN_MM * k;
  const flaw = Math.max(2, mm * k);
  const h = Math.max(coin, LINEAR.test(note) ? 8 : flaw) + 6;
  const w = coin + 18 + flaw + 4;
  const cy = h / 2;
  return (
    <div className="size-compare">
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
        <circle cx={coin / 2 + 1} cy={cy} r={coin / 2} fill="#e3cf8c" stroke="#9c8645" strokeWidth="1.2" />
        <circle cx={coin / 2 + 1} cy={cy} r={coin / 2 - 5} fill="none" stroke="#c2aa62" strokeWidth="1" />
        <text x={coin / 2 + 1} y={cy + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="#6b5a24">₹5</text>
        {LINEAR.test(note) ? (
          <line x1={coin + 18} y1={cy} x2={coin + 18 + flaw} y2={cy} stroke="#d92d20" strokeWidth="2.5" strokeLinecap="round" />
        ) : (
          <circle cx={coin + 18 + flaw / 2} cy={cy} r={flaw / 2} fill="#d92d20" opacity="0.85" />
        )}
      </svg>
      <p>
        <strong>{compareText(mm)}.</strong> Drawn to scale next to a ₹5 coin (23 mm).
      </p>
    </div>
  );
}

/** Photo 1 (the whole piece) small, with a dot where the flaw is: shows how little of the piece it touches. */
export function FlawWhere({ p, at, size = "sm" }: { p: Product; at: { x: number; y: number }; size?: "sm" | "md" }) {
  return (
    <span className={`flaw-where flaw-where-${size}`} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imageUrl(p, p.images[0] ?? "")} alt="" width={size === "sm" ? 56 : 96} height={size === "sm" ? 70 : 120} loading="lazy" />
      <span className="where-dot" style={{ left: `${at.x}%`, top: `${at.y}%` }} />
    </span>
  );
}
