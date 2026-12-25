import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="wrap page narrow">
      <h1>That page is not here.</h1>
      <p className="lede">The link may be old, or the piece may have been taken off the rack.</p>
      <p><Link className="btn" href="/shop">See the rack</Link></p>
    </div>
  );
}
