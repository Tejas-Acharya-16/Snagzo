import type { Grade } from "@/lib/pricing";

export type Mark = { x: number; y: number; r?: number; note: string };

/** Ring size by grade when a listing does not give one (percent of the picture width). */
const DEFAULT_R: Record<Grade, number> = { small: 7, medium: 10, large: 15 };

/** "Small hole about 2 cm on the left knee." -> "Small hole, 2 cm" */
export function flawLabel(note: string): string {
  const size = /(\d+(?:\.\d+)?)\s?(mm|cm)\b/i.exec(note);
  const what = note.split(/\s+about\s+/i)[0]?.replace(/[.,;:]+$/, "").trim() ?? note;
  if (!size) return what;
  return `${what}, ${size[1]} ${size[2]!.toLowerCase()}`;
}

/**
 * What a note says beyond its bold label. When the label already says the whole first sentence ("Inside: a small
 * mended spot on an inner seam, 2 cm"), the line under it only keeps the sentences after that one, minus "Not seen
 * when worn", which the Inside chip above it says. A note with more in its first sentence ("... on the left knee") stays whole.
 */
export function flawRest(note: string): string {
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const [first = "", ...rest] = note.trim().split(/(?<=[.!?])\s+/);
  if (key(first.replace(/\s+about\s+/i, " ")) !== key(flawLabel(note))) return note;
  return rest.filter((sentence) => !/^not seen when worn\.?$/i.test(sentence.trim())).join(" ");
}

/**
 * Red rings drawn over a photo, around each flaw, with a short label.
 * Drawn by the site, not burned into the photo, so a buyer can switch them off
 * and look at the flaw itself. Decorative: the same facts are in the text.
 */
export function FlawMarks({ marks, aspect, grade, numbered = false, labels = true }: { marks: Mark[]; aspect: number; grade: Grade; numbered?: boolean; labels?: boolean }) {
  const h = 100 * aspect;
  return (
    <div className="flaw-marks" aria-hidden="true">
      <svg viewBox={`0 0 100 ${h}`} preserveAspectRatio="xMidYMid slice">
        {marks.map((m, i) => {
          const r = m.r ?? DEFAULT_R[grade];
          const cy = m.y * aspect;
          return (
            <g key={i}>
              <circle className="ring-halo" cx={m.x} cy={cy} r={r} pathLength={100} vectorEffect="non-scaling-stroke" />
              <circle className="ring" cx={m.x} cy={cy} r={r} pathLength={100} vectorEffect="non-scaling-stroke" />
            </g>
          );
        })}
      </svg>
      {marks.map((m, i) => {
        const r = m.r ?? DEFAULT_R[grade];
        const rH = r / aspect; // ring radius in percent of the height
        const below = m.y + rH + 2 < 86;
        const top = below ? m.y + rH + 2 : m.y - rH - 2;
        // labels wrap at 62% of the photo's width, so a centre between 31% and 69% keeps every word on the photo
        const left = Math.min(69, Math.max(31, m.x));
        return (
          <div key={i}>
            {numbered && (
              <span className="ring-num" style={{ left: `${m.x + r * 0.72}%`, top: `${m.y - rH * 0.72}%` }}>{i + 1}</span>
            )}
            {labels && (
              <span className={`ring-label${below ? "" : " above"}`} style={{ left: `${left}%`, top: `${top}%` }}>
                {flawLabel(m.note)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
