import Link from "next/link";
import { REVIEWS, reviewStats, Stars, type ReviewItem } from "@/components/Reviews";
import { sizesOf, type Product } from "@/lib/products";

/** Reviews of this model (any size) from verified orders, newest first. Never store-wide or made-up ratings. */
export function ratingsFor(p: Product, list: ReviewItem[] = REVIEWS): ReviewItem[] {
  const ids = new Set(sizesOf(p).map((x) => x.id));
  return list.filter((r) => r.pieceId && ids.has(r.pieceId)).sort((a, b) => b.date.localeCompare(a.date));
}

/** How many ratings at each star level, 5 down to 1 (half stars count toward the star below). */
export function starBreakdown(list: ReviewItem[]): { star: number; n: number }[] {
  return [5, 4, 3, 2, 1].map((star) => ({ star, n: list.filter((r) => r.rating !== undefined && Math.floor(r.rating) === star).length }));
}

/**
 * Ratings and reviews, laid out like the big Indian marketplaces: the score, stars, how many rated,
 * a bar per star, then the reviews. Only buyers of this shirt count. Until there are some, it says so,
 * and the store's own rating is shown separately and named as the store's.
 */
export function ProductRatings({ p }: { p: Product }) {
  if (p.sample) return null;
  const mine = ratingsFor(p);
  const s = reviewStats(mine);
  const store = reviewStats();
  const bars = starBreakdown(mine);
  return (
    <section className="pr" aria-labelledby="pr-h">
      <h2 id="pr-h">Ratings and reviews</h2>
      {s.avg !== null ? (
        <div className="pr-sum">
          <div className="pr-score">
            <strong>{s.avg.toFixed(1)}</strong>
            <Stars n={s.avg} label={`${s.avg.toFixed(1)} out of 5`} />
            <span className="muted">{s.rated} {s.rated === 1 ? "rating" : "ratings"}, {s.total} {s.total === 1 ? "review" : "reviews"}</span>
          </div>
          <ul className="pr-bars" aria-label="Ratings by stars">
            {bars.map((b) => (
              <li key={b.star}>
                <span>{b.star} ★</span>
                <span className="pr-bar"><span style={{ width: `${s.rated ? (b.n / s.rated) * 100 : 0}%` }} /></span>
                <span className="muted">{b.n}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="pr-empty">New on Snagzo. No ratings for this shirt yet. Buyers can rate it from their order page after delivery.</p>
      )}
      {store.avg !== null && (
        <p className="muted pr-store">
          Snagzo store rating: <strong>{store.avg.toFixed(1)} ★</strong> from {store.total} buyers of other pieces. <Link href="/#rev-h">Read them</Link>
        </p>
      )}
      {mine.length > 0 && (
        <ul className="pr-list">
          {mine.slice(0, 6).map((r, i) => (
            <li key={r.id ?? i}>
              {r.rating !== undefined && <span className="pr-chip">{r.rating} ★</span>}
              <p>{r.text}</p>
              <p className="rev-who"><strong>{r.name}</strong>{r.city && `, ${r.city}`}{r.verified && <span className="rev-verified">Verified buyer</span>}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
