import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { ReviewsBand } from "@/components/Reviews";
import { PromiseBand } from "@/components/PromiseBand";
import Link from "next/link";
import { offers } from "@/config/offers";

export const metadata: Metadata = pageMeta({ title: `Refer a friend: you both get ₹${offers.referral.friendDiscount} off`, description: `Share Snagzo with friends: they save ₹${offers.referral.friendDiscount} on their first order, and you get a ₹${offers.referral.referrerReward} coupon when it is delivered.`, path: "/refer" });

export default function Refer() {
  const r = offers.referral;
  return (
    <>
    <div className="wrap page narrow">
      <h1>Refer and earn</h1>
      <p className="lede">Friends save ₹{r.friendDiscount}. You earn ₹{r.referrerReward}. No limit on how many friends.</p>
      <ol className="steps">
        <li><span><strong>Buy once.</strong> After your first order, your personal code (like R-ABC234) shows on the order page.</span></li>
        <li><span><strong>Share it.</strong> Send the code or your link on WhatsApp or Instagram.</span></li>
        <li><span><strong>Your friend saves.</strong> ₹{r.friendDiscount} off their first order of ₹{r.friendMinSubtotal} or more.</span></li>
        <li><span><strong>You earn.</strong> When their order is delivered and not returned, we send you a ₹{r.referrerReward} coupon for your next order.</span></li>
      </ol>
      <h2>The small print</h2>
      <ul className="plain">
        <li>The friend must be new to Snagzo: a phone number that has not ordered before.</li>
        <li>You cannot use your own code.</li>
        <li>One code per order. It works together with the buy-{offers.multiBuy.minItems} offer.</li>
        <li>Rewards are coupons, not cash, and expire after 90 days.</li>
      </ul>
      <p className="draft">Draft. Amounts and terms are waiting for the owner&apos;s approval.</p>
      <p><Link className="btn" href="/">Start shopping</Link></p>
    </div>
    <ReviewsBand compact />
    <PromiseBand />
    </>
  );
}
