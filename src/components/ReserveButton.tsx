"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFewLeft, useLiveUnavailable } from "@/lib/useStock";
import { maxQty } from "@/lib/qty";
import { QtyStepper } from "./QtyStepper";
import { previewMode, testMode } from "@/config/site";
import { useBag } from "@/lib/useBag";
import { dropAlertLink } from "@/lib/whatsapp";
import { cartOpen, isShownSample, type Product } from "@/lib/products";
import { sizeSpoken } from "@/lib/sizeNumber";

/** compact: one button only, for the sticky bar on phones. */
export function ReserveButton({ p, compact = false }: { p: Product; compact?: boolean }) {
  const bag = useBag();
  const router = useRouter();
  const taken = useLiveUnavailable();
  const few = useFewLeft();
  // how many to add, before the piece is in the bag; once it is, the stepper changes the bag itself
  const [pick, setPick] = useState(1);
  const alert = dropAlertLink();

  if (isShownSample(p)) return <button className="btn btn-wide" disabled>Sold out</button>;
  if (p.status === "sold") return <button className="btn btn-wide" disabled>Sold out</button>;
  if (p.status === "reserved") return <button className="btn btn-wide" disabled>On hold: someone is paying</button>;
  if (p.sample && !testMode && !previewMode) {
    return (
      <div className="reserve-note">
        <button className="btn btn-wide" disabled>Sold out</button>
        {alert && !compact && <a className="btn btn-ghost btn-wide" href={alert} rel="noopener noreferrer" target="_blank">Get the drop alert</a>}
      </div>
    );
  }
  if (!cartOpen) {
    return alert ? (
      <a className="btn btn-wide" href={alert} rel="noopener noreferrer" target="_blank">Get the drop alert on WhatsApp</a>
    ) : (
      <button className="btn btn-wide" disabled>Ordering opens with the first drop</button>
    );
  }

  const inBag = bag.has(p.id);
  if (taken.has(p.id) && !inBag) return <button className="btn btn-wide" disabled>Sold out</button>;
  const max = maxQty(p, few[p.id]);
  const buyNow = () => { if (!inBag) bag.add(p.id, compact ? 1 : pick); router.push("/checkout"); };
  if (compact) {
    return (
      <div className="buybar-actions">
        {inBag ? <Link className="btn btn-ghost" href="/bag">Go to bag</Link> : <button className="btn btn-ghost" type="button" onClick={() => bag.add(p.id)}>Add to bag</button>}
        <button className="btn btn-dark" type="button" onClick={buyNow}>Buy now</button>
      </div>
    );
  }
  const stepper = max > 1 && (
    <div className="qty-row">
      <span className="qty-label">{inBag ? "In your bag" : "Quantity"}</span>
      <QtyStepper
        value={inBag ? bag.qty(p.id) : Math.min(pick, max)}
        max={max}
        onChange={(n) => (inBag ? bag.setQty(p.id, n) : setPick(Math.max(1, Math.min(n, max))))}
        label={`How many of size ${sizeSpoken(p.size, p)}`}
      />
    </div>
  );
  return (
    <>
    {stepper}
    <div className="buy-actions">
      {inBag ? (
        <Link className="btn btn-ghost btn-wide" href="/bag">In your bag. Go to bag</Link>
      ) : (
        <button className="btn btn-ghost btn-wide" type="button" onClick={() => bag.add(p.id, pick)}>Add to bag</button>
      )}
      <button className="btn btn-dark btn-wide" type="button" onClick={buyNow}>Buy now</button>
    </div>
    </>
  );
}
