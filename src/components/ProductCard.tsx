import Link from "next/link";
import { inr } from "@/lib/pricing";
import { cartOpen, gradeLabel, imageUrl, offOf, priceOf, sizesOf, type Product, isShownSample } from "@/lib/products";
import { CardActions } from "./CardActions";
import { sizeLabel, sizeSpoken } from "@/lib/sizeNumber";

/**
 * A store card: the clean first photo (never the flaw), the price and the saving.
 * The flaw grade is named in plain text so nobody is surprised later; the details
 * come on the product page, before "Add to bag".
 */
/** `first`: the card is in the first row above the fold, so its photo loads at once (it is the page's largest image). */
export function ProductCard({ p, first = false }: { p: Product; first?: boolean }) {
  // hover shows a second clean photo (back, styled shot), never the flaw close-up: the grid stays clean
  const second = p.defects.some((d) => d.image === 1) ? undefined : p.images[1];
  const open = sizesOf(p).filter((x) => x.status === "available").map((x) => sizeLabel(x.size, x));
  const sizeText = p.group && open.length > 1 ? `Sizes ${open.join(", ")}` : `Size ${sizeLabel(p.size, p)}`;
  const buyable = sizesOf(p).filter((x) => x.status === "available" && !x.sample).map((x) => ({ id: x.id, size: x.size, label: sizeLabel(x.size, x) }));
  return (
    <article className={`card card-${p.status}`}>
      <Link href={`/p/${p.id}`} className="card-link" aria-label={isShownSample(p) ? `${p.brand} ${p.title}, sold out` : `${p.brand} ${p.title}, size ${sizeSpoken(p.size, p)}, ${inr(priceOf(p))}${offOf(p) !== null ? `, ${offOf(p)}% off` : ""}`}>
        <div className="card-img">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl(p, p.images[0] ?? "")} alt="" width={600} height={Math.round(600 * p.aspect)} loading={first ? "eager" : "lazy"} fetchPriority={first ? "high" : "auto"} decoding="async" />
          {second && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="card-img-2" src={imageUrl(p, second)} alt="" width={600} height={Math.round(600 * p.aspect)} loading="lazy" decoding="async" />
          )}
          {p.spin && <span className="chip-360" aria-label="Has a 360° view">360°</span>}
          {p.status !== "available" && <span className="state">{p.status === "sold" ? "Sold out" : "On hold"}</span>}
        </div>
        <div className="card-body">
          {/* the brand is highlighted in the text, never painted on the photo (owner, 19 Dec) */}
          <p className="card-brand"><mark>{p.brand}</mark></p>
          <h3>{p.title}</h3>
          {isShownSample(p) ? (
            <p className="card-price muted">Sold out</p>
          ) : (
            <p className="card-price">
              <span className="now">{inr(priceOf(p))}</span>{p.mrp !== null && <> <s>{inr(p.mrp)}</s> <span className="off">{offOf(p)}% off</span></>}
            </p>
          )}
          <p className="card-meta">{sizeText}, {gradeLabel(p).toLowerCase()}{p.defects.every((d) => d.side === "inside") ? " inside" : ""}</p>
        </div>
      </Link>
      {!isShownSample(p) && (
        <CardActions id={p.id} label={`${p.brand} ${p.title}`} sizes={buyable} canAdd={cartOpen && !p.sample && p.status === "available"} />
      )}
    </article>
  );
}
