"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { inr } from "@/lib/pricing";
import { groupIds } from "@/lib/qty";
import type { CartQuote } from "@/lib/cart";
import { offers } from "@/config/offers";
import { site } from "@/config/site";
import { PriceSummary } from "./PriceSummary";
import { DELIVERY_SUMMARY } from "@/lib/delivery";
import { ReviewForm } from "./ReviewForm";
import { ORDER_ID, ORDER_STEPS, canAskCancel, helpMail, orderStep, readMyOrders, rememberOrder, type MyOrder } from "@/lib/myOrders";
import { sizeLabel } from "@/lib/sizeNumber";
import { getProduct } from "@/lib/products";

type PublicOrder = {
  id: string; status: string; payment: "prepaid" | "cod"; firstName: string; city: string; createdAt: string; referral: string | null;
  shipment?: { courier: string; trackingNumber: string } | null;
  items: { id: string; brand: string; title: string; size: string; price: number; image: string; fix?: { jobs: string[]; price: number } | null }[]; quote: CartQuote;
};

const STATUS: Record<string, { h: string; p: string }> = {
  paid: { h: "Order confirmed", p: `Payment received. ${DELIVERY_SUMMARY}. We send you the tracking link by SMS or WhatsApp.` },
  cod_placed: { h: "Order placed", p: `Pay in cash when it arrives. ${DELIVERY_SUMMARY}.` },
  pending_payment: { h: "Waiting for payment", p: "We have not received the payment yet. If money was taken, it will show here in a few minutes." },
  failed: { h: "Payment did not go through", p: "No money was taken. Your pieces were released. You can try again from the shop." },
  cancelled: { h: "Order cancelled", p: "This order was cancelled. Any payment is refunded to the original method." },
  needs_refund: { h: "Payment will be refunded", p: "Your payment reached us after another buyer got this piece, so we could not keep it for you. Your money is refunded to the way you paid. Write to us with this order number if it does not arrive." },
  packed: { h: "Order packed", p: "Your pieces are checked and packed. We send the tracking details when the courier picks them up." },
  shipped: { h: "On the way", p: "Your order is with the courier. Track it with the number below." },
  delivered: { h: "Delivered", p: "Your order was delivered. Tell other buyers how the piece and its flaw really look by writing a review below." },
  refunded: { h: "Refund sent", p: "We sent your refund to the way you paid. Banks usually show it within a few working days." },
};

const PLACED = new Set(["paid", "cod_placed", "packed", "shipped", "delivered"]);

export function OrderView() {
  const id = useSearchParams().get("id") ?? "";
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [missing, setMissing] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!id) return;
    if (!ORDER_ID.test(id)) { setMissing(true); return; }
    fetch(`/api/order/${encodeURIComponent(id)}`).then(async (r) => {
      if (!r.ok) return setMissing(true);
      const o = (await r.json()) as PublicOrder;
      setOrder(o);
      // remember it on this device, so "Your orders" can list it later (no accounts on Snagzo)
      if (o.status !== "failed") rememberOrder({ id: o.id, at: o.createdAt });
    }).catch(() => setMissing(true));
  }, [id]);

  if (!id) return <TrackForm />;
  if (missing) return <div className="empty"><h2>We could not find that order.</h2><p>Check the link, or write to us with your order number.</p><Link className="btn" href="/">Back to the shop</Link></div>;
  if (!order) return <p className="muted">Loading your order…</p>;

  const s = STATUS[order.status] ?? STATUS.pending_payment!;
  const shareUrl = order.referral ? `${site.url}/?ref=${order.referral}` : "";
  const shareText = order.referral
    ? `I shop original brands with one small flaw on Snagzo, for much less. Use my code ${order.referral} for ₹${offers.referral.friendDiscount} off your first order: ${shareUrl}`
    : "";

  return (
    <div className="order">
      <div className="order-head">
        <p className="order-id">Order {order.id}</p>
        <h2>{s.h}, {order.firstName}</h2>
        <p>{s.p}</p>
        {order.shipment ? (
          <p className="order-track">Courier: {order.shipment.courier}. Tracking number: <strong>{order.shipment.trackingNumber}</strong></p>
        ) : null}
        <p className="muted small">Ordered on {orderDate(order.createdAt)}</p>
      </div>
      <OrderSteps status={order.status} />
      <ul className="co-items">
        {groupIds(order.items.map((it) => it.id)).map(({ id, qty }) => {
          const it = order.items.find((x) => x.id === id)!;
          return (
            <li key={id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.image} alt="" width={56} height={67} />
              <span>{it.brand} {it.title}<small>Size {sizeLabel(it.size, getProduct(it.id))}{qty > 1 ? `. Quantity ${qty}` : ""}{it.fix ? `. Fix: ${it.fix.jobs.join(", ").toLowerCase()} (+${inr(it.fix.price)}${qty > 1 ? " each" : ""})` : ""}</small></span>
              <strong>{inr(it.price * qty)}</strong>
            </li>
          );
        })}
      </ul>
      <PriceSummary q={order.quote} />
      {order.items.some((it) => it.fix) && <p className="fix-order-note">We fix your pieces first and send you a photo of each one before it ships.</p>}
      <p className="muted small">Delivering to {order.city}. Keep this page or the order number for any question.</p>
      <OrderHelp order={order} />

      {PLACED.has(order.status) && (
        <ReviewForm orderId={order.id} firstName={order.firstName} items={order.items.filter((it, i, all) => all.findIndex((x) => x.id === it.id) === i)} />
      )}

      {order.referral && offers.referral.active && (
        <section className="refer-card" aria-labelledby="ref-h">
          <h2 id="ref-h">Share and earn ₹{offers.referral.referrerReward}</h2>
          <p>Friends get ₹{offers.referral.friendDiscount} off their first order with your code. You get ₹{offers.referral.referrerReward} once their order is delivered.</p>
          <p className="ref-code">{order.referral}</p>
          <div className="actions">
            <button type="button" className="btn btn-dark" onClick={() => { navigator.clipboard?.writeText(shareText).then(() => setCopied(true)).catch(() => {}); }}>
              {copied ? "Copied" : "Copy message"}
            </button>
            <a className="btn btn-ghost" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
          </div>
          <p className="muted small"><Link href="/refer">How refer and earn works</Link></p>
        </section>
      )}
    </div>
  );
}

function orderDate(iso: string): string {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

/** Ordered, packed, on the way, delivered: where the order is now. */
function OrderSteps({ status }: { status: string }) {
  const at = orderStep(status);
  if (at === null) return null;
  return (
    <ol className="order-steps" aria-label="Where your order is">
      {ORDER_STEPS.map((name, i) => (
        <li key={name} className={i < at ? "done" : i === at ? "now" : undefined} aria-current={i === at ? "step" : undefined}>
          <span className="step-dot" aria-hidden="true" />
          <span>{name}<span className="sr-only">{i < at ? ", done" : i === at ? ", now" : ", not yet"}</span></span>
        </li>
      ))}
    </ol>
  );
}

/** Ask to cancel, ask for a return, ask a question, or keep a copy: the order number goes in by itself. */
function OrderHelp({ order }: { order: PublicOrder }) {
  const to = site.email;
  return (
    <section className="order-help" aria-labelledby="help-h">
      <h2 id="help-h">Need help with this order?</h2>
      {to ? (
        <>
          {canAskCancel(order.status) && <p className="muted small">Want to cancel? Write to us as soon as you can. The sooner you write, the easier it is to stop it before it leaves.</p>}
          {order.status === "delivered" && <p className="muted small">You can ask for a return within {site.returns.windowDays} days of delivery. {site.returns.summary}</p>}
          <div className="actions">
            {canAskCancel(order.status) && <a className="btn btn-ghost" href={helpMail(to, "cancel", order.id)}>Ask to cancel</a>}
            {order.status === "delivered" && <a className="btn btn-ghost" href={helpMail(to, "return", order.id)}>Ask for a return</a>}
            <a className="btn btn-ghost" href={helpMail(to, "question", order.id)}>Ask a question</a>
            <button type="button" className="btn btn-ghost" onClick={() => window.print()}>Print or save as PDF</button>
          </div>
          <p className="muted small">These open your email app with the order number filled in. We reply within 48 hours.{site.gstin ? "" : " The printed page is an order summary, not a tax invoice."}</p>
        </>
      ) : (
        <div className="actions"><button type="button" className="btn btn-ghost" onClick={() => window.print()}>Print or save as PDF</button></div>
      )}
    </section>
  );
}

/** Orders placed from this browser, newest first. */
function MyOrders() {
  const [list, setList] = useState<MyOrder[] | null>(null);
  useEffect(() => { setList(readMyOrders()); }, []);
  if (!list || list.length === 0) return null;
  return (
    <section className="my-orders" aria-labelledby="mine-h">
      <h2 id="mine-h">Your orders on this device</h2>
      <ul>
        {list.map((o) => (
          <li key={o.id}>
            <Link href={`/order?id=${encodeURIComponent(o.id)}`}>{o.id}</Link>
            {o.at && <span className="muted small">{orderDate(o.at)}</span>}
          </li>
        ))}
      </ul>
      <p className="muted small">Kept only in this browser. Ordered on another phone? Type the order number below.</p>
    </section>
  );
}

/** Track an order by its number (it starts with SZ and is on the confirmation page and in the SMS or WhatsApp). */
function TrackForm() {
  const [v, setV] = useState("");
  const ok = ORDER_ID.test(v.trim());
  return (
    <>
    <MyOrders />
    <form className="track-form" onSubmit={(e) => { e.preventDefault(); if (ok) window.location.assign(`/order?id=${encodeURIComponent(v.trim().toUpperCase())}`); }}>
      <h2>Track your order</h2>
      <p className="muted">Type the order number from your confirmation page. It starts with SZ.</p>
      <label className="field"><span>Order number</span><input value={v} onChange={(e) => setV(e.target.value)} placeholder="SZ…" autoComplete="off" inputMode="text" /></label>
      <button type="submit" className="btn btn-dark btn-wide" disabled={!ok}>Track order</button>
    </form>
    </>
  );
}
