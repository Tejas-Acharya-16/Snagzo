import Link from "next/link";
import { site } from "@/config/site";
import { EXPRESS_LINE } from "@/lib/delivery";
import { shippingShort } from "@/lib/shippingText";

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

/** What a careful first-time buyer wants to know before paying a new shop. */
export function TrustRow({ sample }: { sample: boolean }) {
  return (
    <ul className="trust trust-buy">
      <li>
        <Icon d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8ZM7.5 7.5h.01" />
        <span>{sample ? "Original brand quality. Real pieces show the label" : "Original brand quality. Label in the photos"}</span>
      </li>
      <li>
        <Icon d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6L12 3ZM8.8 12.2l2.2 2.2 4.3-4.6" />
        <span>Full refund if it is not as shown. <Link href="/guarantee">Guarantee</Link></span>
      </li>
      <li>
        <Icon d="M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM17.5 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
        <span>{EXPRESS_LINE}. {shippingShort()}</span>
      </li>
      <li>
        <Icon d="M6 4h12M6 9h12M14 4c3 0 3 10-3 10H6l8 6" />
        <span>{site.cod ? "Pay online or cash on delivery" : site.orderingOpen ? "Pay online: UPI, cards or netbanking" : "Pay by UPI after we confirm"}</span>
      </li>
    </ul>
  );
}
