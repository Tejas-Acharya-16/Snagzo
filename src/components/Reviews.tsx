import real from "@/data/reviews.json";
import fixture from "@/data/reviews.fixture.json";
import { z } from "zod";
import { site, testMode } from "@/config/site";

const Review = z.object({
  name: z.string().min(1).max(40),
  /** leave out if not known: never guess it */
  city: z.string().min(1).max(40).optional(),
  /** leave out if not known: never guess it */
  piece: z.string().min(1).max(80).optional(),
  /** the listing id the review is about (set by reviews:pull from the order); product pages show only these */
  pieceId: z.string().regex(/^[a-z0-9-]{3,32}$/).optional(),
  /** set when the reviewer knows the owner (friends and family who bought early); the page then says so */
  friendsFamily: z.literal(true).optional(),
  text: z.string().min(10).max(400),
  date: z.string(),
  /** 1 to 5 in half steps, as the buyer gave it; leave out if they gave none */
  rating: z.number().min(1).max(5).multipleOf(0.5).optional(),
  /** only true when the person really bought and agreed to publish */
  consented: z.literal(true),
  /** set by `npm run reviews:pull` for reviews sent from a real order on the site */
  verified: z.literal(true).optional(),
  /** the review's id in Supabase, so a pull never adds it twice */
  id: z.string().optional(),
});
export type ReviewItem = z.infer<typeof Review>;

/** Real reviews only. The test build uses placeholder text that says it is a placeholder; predeploy refuses test builds. */
export const REVIEWS: ReviewItem[] = z.array(Review).parse(testMode ? fixture : real);

/** Average of the reviews that have stars, to one decimal; null when none do. */
export function reviewStats(list: ReviewItem[] = REVIEWS): { avg: number | null; rated: number; total: number } {
  const rated = list.filter((r) => r.rating !== undefined);
  const avg = rated.length ? Math.round((rated.reduce((s, r) => s + (r.rating ?? 0), 0) / rated.length) * 10) / 10 : null;
  return { avg, rated: rated.length, total: list.length };
}

export function Stars({ n, label }: { n: number; label: string }) {
  // nearest half star, so 4.5 shows four and a half
  const shown = Math.round(n * 2) / 2;
  return (
    <span className="stars" role="img" aria-label={label}>
      <span className="stars-off" aria-hidden="true">★★★★★</span>
      <span className="stars-on" aria-hidden="true" style={{ width: `${(shown / 5) * 100}%` }}>★★★★★</span>
    </span>
  );
}

/**
 * The reviews band: near the top of the home page, and (compact: one scrolling row) on the main browsing pages.
 * Renders nothing until there is a real review.
 */
export function ReviewsBand({ compact = false }: { compact?: boolean }) {
  if (REVIEWS.length === 0) return null;
  const s = reviewStats();
  return (
    <section className={compact ? "reviews-band compact" : "reviews-band"} aria-labelledby="rev-h">
      <div className="wrap">
        <div className="rev-head">
          <h2 id="rev-h">What buyers say</h2>
          <p className="rev-score">
            {s.avg !== null && <><strong>{s.avg.toFixed(1)}</strong><Stars n={s.avg} label={`${s.avg.toFixed(1)} out of 5`} /></>}
          </p>
          {/* owner, 25 Dec: these first reviews come from friends and family who bought offline; India's review rules ask for this to be shown */}
          {!testMode && <p className="rev-friends">These first reviews are from friends and family who bought from us offline.</p>}
          <p className="rev-note">{site.reviewsNote}</p>
        </div>
        {/* scrolls sideways on phones, so it takes focus for keyboard scrolling */}
        <ul className="reviews" tabIndex={0} aria-label="Reviews">
          {REVIEWS.map((r, i) => (
            <li key={i}>
              {r.rating !== undefined && <Stars n={r.rating} label={`${r.rating} out of 5`} />}
              <blockquote><p>{r.text}</p></blockquote>
              <p className="rev-who"><strong>{r.name}</strong>{r.city && `, ${r.city}`}{r.verified && <span className="rev-verified">Verified buyer</span>}{r.piece && <span>Bought: {r.piece}</span>}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
