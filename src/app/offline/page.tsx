import type { Metadata } from "next";
import Link from "next/link";
import { RetryButton } from "./RetryButton";

// Shown by the service worker when there is no connection and the page has no saved copy (src/lib/pwa/serviceWorker.ts).
// Kept plain and static: the worker saves it, with its CSS and fonts, when the app is installed.
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "You are offline",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <div className="wrap page narrow offline">
      <h1>You are offline</h1>
      <p className="lede">Pieces and prices need a connection. Most pieces are one of a kind, so we only show what is on the rack right now.</p>
      <p>Check your Wi-Fi or mobile data, then try again.</p>
      <RetryButton />
      <h2>Saved for reading offline</h2>
      <p>Pages you have opened before stay readable without a connection:</p>
      <ul className="plain">
        <li><Link href="/faq">Questions</Link></li>
        <li><Link href="/grades">How we grade flaws</Link></li>
        <li><Link href="/guarantee">The Snagzo Guarantee</Link></li>
        <li><Link href="/policies/returns">Returns</Link></li>
      </ul>
    </div>
  );
}
