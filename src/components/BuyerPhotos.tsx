import { site } from "@/config/site";
import { buyerPhotosFor } from "@/lib/buyerPhotos";
import type { Product } from "@/lib/products";

/** "Worn by buyers": real customers in the piece, added by the owner with their OK. Never AI or model photos. */
export function BuyerPhotos({ p }: { p: Product }) {
  if (p.sample) return null;
  const photos = buyerPhotosFor(p);
  return (
    <section className="buyers" aria-labelledby="buyers-h">
      <h2 id="buyers-h">Worn by buyers</h2>
      {photos.length > 0 ? (
        <ul className="buyer-photos">
          {photos.map((x) => (
            <li key={x.file}>
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/customers/${x.file}`} alt={`${x.name} wearing this piece`} width={300} height={375} loading="lazy" decoding="async" />
                <figcaption>{x.name}{x.city ? `, ${x.city}` : ""}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">
          No buyer photos yet. Bought one? Send us a photo of you wearing it{site.email ? <> at <a href={`mailto:${site.email}`}>{site.email}</a></> : null} and we will add it here with your OK.
        </p>
      )}
    </section>
  );
}
