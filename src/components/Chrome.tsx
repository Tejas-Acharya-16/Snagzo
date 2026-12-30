import Link from "next/link";
import { Logo } from "./Logo";
import { BagLink } from "./BagLink";
import { SavedLink } from "./SavedLink";
import { NavLinks } from "./NavLinks";
import { site } from "@/config/site";
import { offers, liveCoupons } from "@/config/offers";
import { dropAlertLink } from "@/lib/whatsapp";
import { EXPRESS_LINE } from "@/lib/delivery";
import { allProducts } from "@/lib/products";

export function TopBar() {
  if (!site.orderingOpen) {
    const alert = dropAlertLink();
    return (
      <div className="topbar" role="note">
        <p>
          {allProducts().some((p) => !p.sample && p.status === "available")
            ? "Our first real pieces are up. Ordering opens soon."
            : "Preview: the pieces you see are samples. The first real drop is coming."}
          {alert && <> <a href={alert} rel="noopener noreferrer" target="_blank">Get the drop alert</a></>}
        </p>
      </div>
    );
  }
  const welcome = liveCoupons().find((c) => c.firstOrderOnly);
  return (
    <div className="topbar">
      <p>
        <strong>{EXPRESS_LINE}.</strong> {welcome ? <>Code {welcome.code}: {welcome.kind === "flat" ? `₹${welcome.value} off your first order above ₹${welcome.minSubtotal.toLocaleString("en-IN")}` : welcome.label}. </> : null}
        <Link href="/offers">All offers</Link>
      </p>
    </div>
  );
}

export function Header() {
  return (
    <header className="site-header">
      <Link href="/" className="brand" aria-label="Snagzo, home"><Logo /></Link>
      <NavLinks />
      <div className="head-end">
        {site.shipping.express && (
          <Link href="/policies/shipping" className="speed-pill" aria-label={`${EXPRESS_LINE}. See delivery details`}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" /></svg>
            {site.shipping.express.minutes} min
          </Link>
        )}
        <Link href="/search" className="bag-link" aria-label="Search">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
        </Link>
        <SavedLink />
        <BagLink />
      </div>
    </header>
  );
}

export function Footer() {
  const g = site.grievanceOfficer;
  return (
    <footer className="site-footer">
      <div className="foot-grid">
        <div>
          <Logo />
          <p className="foot-line">Branded quality at small-flaw prices. One small flaw, shown before you pay. No first copies, no second-hand.</p>
          {site.instagram && <p><a href={`https://www.instagram.com/${site.instagram}`} rel="noopener noreferrer me" target="_blank">Instagram @{site.instagram}</a></p>}
          {site.email && <p><a href={`mailto:${site.email}`}>{site.email}</a></p>}
        </div>
        <nav aria-label="Shop">
          <h2>Shop</h2>
          <Link href="/men">Men</Link>
          <Link href="/women">Women</Link>
          <Link href="/shop?max=499">Under ₹499</Link>
          <Link href="/offers">Offers</Link>
          <Link href="/refer">Refer and earn</Link>
        </nav>
        <nav aria-label="Help">
          <h2>Help</h2>
          <Link href="/faq">Questions</Link>
          <Link href="/small-flaw">Why one small flaw costs less</Link>
          <Link href="/guarantee">Snagzo Guarantee</Link>
          <Link href="/grades">How pricing works</Link>
          <Link href="/about">Where the pieces come from</Link>
          <Link href="/policies/shipping">Shipping</Link>
          <Link href="/policies/returns">Returns</Link>
          <Link href="/policies/grievance">Complaints</Link>
          <Link href="/policies/privacy">Privacy</Link>
          <Link href="/policies/terms">Terms</Link>
        </nav>
      </div>
      <div className="foot-legal">
        {(site.legalName || site.address) && (
          <p>{site.legalName}{site.legalName && site.address ? ", " : ""}{site.address}{site.gstin ? `. GSTIN ${site.gstin}` : ""}</p>
        )}
        {g && <p>Grievance officer: {g.name}, {g.role}. {g.phone ? `${g.phone}. ` : ""}{g.email}</p>}
        <p>Snagzo is not affiliated with any brand named here. Brand names only say what a piece is.</p>
      </div>
    </footer>
  );
}
