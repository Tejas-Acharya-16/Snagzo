import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderView } from "@/components/OrderView";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };

export default function OrderPage() {
  return (
    <div className="wrap page narrow">
      <h1>Your order</h1>
      <Suspense fallback={<p className="muted">Loading your order…</p>}>
        <OrderView />
      </Suspense>
    </div>
  );
}
