import type { CartQuote } from "@/lib/cart";
import { inr } from "@/lib/pricing";
import { offers } from "@/config/offers";

/** Every rupee shown before paying: no charge appears for the first time on the payment page. */
export function PriceSummary({ q }: { q: CartQuote }) {
  return (
    <dl className="sum">
      {q.tagSaving > 0 ? <>
        <div><dt>Price on the tags ({q.count} {q.count === 1 ? "piece" : "pieces"})</dt><dd>{inr(q.mrpTotal)}</dd></div>
        <div className="minus"><dt>Snagzo discount</dt><dd>−{inr(q.tagSaving)}</dd></div>
      </> : <div><dt>Price ({q.count} {q.count === 1 ? "piece" : "pieces"})</dt><dd>{inr(q.mrpTotal)}</dd></div>}
      {q.multiBuy > 0 && <div className="minus"><dt>{offers.multiBuy.label}</dt><dd>−{inr(q.multiBuy)}</dd></div>}
      {q.codeDiscount > 0 && <div className="minus"><dt>{q.codeLabel ?? q.code}</dt><dd>−{inr(q.codeDiscount)}</dd></div>}
      <div><dt>Delivery</dt><dd>{q.shipping === 0 ? "Free" : inr(q.shipping)}</dd></div>
      {q.codFee > 0 && <div><dt>Cash on delivery fee</dt><dd>{inr(q.codFee)}</dd></div>}
      {q.fixTotal > 0 && <div><dt>Fix before shipping ({q.fixCount} {q.fixCount === 1 ? "piece" : "pieces"})</dt><dd>{inr(q.fixTotal)}</dd></div>}
      <div className="total"><dt>To pay</dt><dd>{inr(q.total)}</dd></div>
      {q.totalSaving > 0 && <p className="saved">You save {inr(q.totalSaving)} on this order</p>}
    </dl>
  );
}
