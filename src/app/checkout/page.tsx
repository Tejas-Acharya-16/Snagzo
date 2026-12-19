import type { Metadata } from "next";
import { CheckoutView } from "@/components/CheckoutView";
import { PromiseBand } from "@/components/PromiseBand";

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };

export default function Checkout() {
  return (
    <>
      <div className="wrap page">
        <h1>Checkout</h1>
        <CheckoutView />
      </div>
      <PromiseBand compact />
    </>
  );
}
