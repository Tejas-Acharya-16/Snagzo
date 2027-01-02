"use client";

import Link from "next/link";
import { useBag } from "@/lib/useBag";
import { getProduct, gradeLabel, imageUrl, offOf, priceOf, type Product, cartOpen } from "@/lib/products";
import { inr } from "@/lib/pricing";
import { quoteCart } from "@/lib/cart";
import { offers } from "@/config/offers";
import { site } from "@/config/site";
import { PriceSummary } from "./PriceSummary";
import { EXPRESS_LINE } from "@/lib/delivery";
import { FewLeft } from "./FewLeft";
import { QtyStepper } from "./QtyStepper";
import { groupIds, maxQty } from "@/lib/qty";
import { useFewLeft } from "@/lib/useStock";
import { FixOption } from "./FixOption";
import { sizeLabel, sizeSpoken } from "@/lib/sizeNumber";

export function BagView() {
  const bag = useBag();
  const few = useFewLeft();
  const items = bag.ids.map((id) => getProduct(id)).filter((p): p is Product => Boolean(p));
  const q = quoteCart(items, { fixes: bag.fixes });

  if (!bag.ready) return <p className="muted">Loading your bag…</p>;

  if (!cartOpen) {
    return (
      <div className="empty">
        <h2>Ordering opens with the first drop.</h2>
        <p>Until then you can look around. Nothing can be bought yet.</p>
        <Link className="btn" href="/">Back to the shop</Link>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="empty">
        <h2>Your bag is empty.</h2>
        <p>Each piece is a single item, so add one while it is in stock. New pieces drop every Friday.</p>
        <div className="actions"><Link className="btn" href="/men">Shop men</Link><Link className="btn btn-ghost" href="/women">Shop women</Link></div>
      </div>
    );
  }

  return (
    <div className="bag">
      <div>
        {q.nudges.length > 0 && <ul className="nudges">{q.nudges.map((n) => <li key={n}>{n}</li>)}</ul>}
        <ul className="bag-list">
          {groupIds(items.map((p) => p.id)).map(({ id, qty }) => { const p = items.find((x) => x.id === id)!; const max = maxQty(p, few[p.id]); return (
            <li key={p.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl(p, p.images[0] ?? "")} alt="" width={96} height={Math.round(96 * p.aspect)} />
              <div>
                <p className="card-brand">{p.brand}</p>
                <Link href={`/p/${p.id}`}><strong>{p.title}</strong></Link>
                <p className="muted">Size {sizeLabel(p.size, p)}. {gradeLabel(p)}.</p>
                <p className="card-price"><span className="now">{inr(priceOf(p) * qty)}</span>{p.mrp !== null && <> <s>{inr(p.mrp * qty)}</s> <span className="off">{offOf(p)}% off</span></>}{qty > 1 && <small className="muted"> {inr(priceOf(p))} each</small>}</p>
                {max > 1 && <QtyStepper value={qty} max={max} onChange={(n) => bag.setQty(p.id, n)} label={`How many of size ${sizeSpoken(p.size, p)}`} />}
                <FewLeft id={p.id} size={p.size} className="few-left few-left-bag" />
                <FixOption p={p} compact />
              </div>
              <button type="button" className="link-btn" onClick={() => bag.remove(p.id)} aria-label={`Remove ${p.title} from the bag`}>Remove</button>
            </li>
          ); })}
        </ul>
      </div>

      <aside className="bag-sum" aria-label="Price details">
        <h2>Price details</h2>
        <PriceSummary q={q} />
        <p className="eta-line"><strong>{EXPRESS_LINE}.</strong> {site.shipping.karnatakaDays} in the rest of Karnataka.{site.shipping.onlyKarnataka ? " We deliver only in Karnataka for now." : ""}</p>
        <p className="muted small">Coupons and referral codes go in at checkout. {offers.multiBuy.active ? `${offers.multiBuy.label} is applied automatically.` : ""}</p>
        {!site.orderingOpen && <p className="muted small">Payments are being switched on. You can keep pieces in your bag now and pay once checkout opens.</p>}
        <Link className="btn btn-dark btn-wide" href="/checkout">Checkout</Link>
        <p className="g-line">Not as shown? Full refund within {site.guarantee.asShownDays} days of delivery, under the <Link href="/guarantee">Snagzo Guarantee</Link>.</p>
        <button type="button" className="link-btn bag-empty-btn" onClick={bag.clear}>Empty the bag</button>
      </aside>
      {/* on phones the price details sit under the list; this keeps the way to checkout in reach */}
      <div className="bag-bar" aria-label="Total and checkout">
        <p><small>To pay</small><strong>{inr(q.total)}</strong></p>
        <Link className="btn btn-dark" href="/checkout">Checkout</Link>
      </div>
    </div>
  );
}
