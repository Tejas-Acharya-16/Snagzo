import type { Metadata, Viewport } from "next";
import { preload } from "react-dom";
import "./fonts.css";
import "./globals.css";
import { BagProvider } from "@/lib/useBag";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { RefCapture } from "@/components/RefCapture";
import { SupportChat } from "@/components/SupportChat";
import { BottomNav } from "@/components/BottomNav";
import { AppInstall, INSTALL_CATCHER } from "@/components/AppInstall";
import { ShopOnly } from "@/components/ShopOnly";
import { ViewBeacon } from "@/components/ViewBeacon";
import { previewMode, site } from "@/config/site";
import { SITE_DESCRIPTION, SITE_TITLE } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: SITE_TITLE, template: "%s | Snagzo" },
  description: SITE_DESCRIPTION,
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: site.url,
    siteName: "Snagzo",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Snagzo" }],
    locale: "en_IN",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
  // installed on an iPhone: opens full screen with the ink top bar (the manifest covers Android and computers)
  appleWebApp: { capable: true, title: "Snagzo", statusBarStyle: "black" },
  // Google Search Console ownership check for the URL-prefix property https://snagzo.snagzoindia.workers.dev/.
  // Keep it: removing the tag un-verifies the site. A new domain needs its own property and tag.
  verification: { google: "qq0GObyniVBCBTRZ0ck3lMbTEBLeAw7bIBwuUm1qZWk" },
  // tells the Dark Reader extension (and browsers built on it) to leave the brand colours alone
  other: { "darkreader-lock": "" },
};

// "only light": the store is always ink, lime and paper. Phone browsers with a forced dark mode
// (Chrome, Samsung Internet, dark-mode extensions) otherwise repaint lime as dark olive and paper as black (owner, 30 Dec 2026).
export const viewport: Viewport = { themeColor: "#0D100E", colorScheme: "only light", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  preload("/fonts/archivo-latin.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  preload("/fonts/instrument-latin.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <html lang="en-IN">
      <body>
        <script dangerouslySetInnerHTML={{ __html: INSTALL_CATCHER }} />
        <a className="skip" href="#main">Skip to content</a>
        <ShopOnly>
          {previewMode && (
            <p className="preview-bar">Preview of the Snagzo website: sample pieces. Nothing is for sale and payments are off.</p>
          )}
        </ShopOnly>
        <BagProvider>
          <ShopOnly>
            <TopBar />
            <RefCapture />
            <Header />
          </ShopOnly>
          <main id="main">{children}</main>
          <ShopOnly>
            <Footer />
            <SupportChat />
            <BottomNav />
            <AppInstall />
            <ViewBeacon />
          </ShopOnly>
        </BagProvider>
      </body>
    </html>
  );
}
