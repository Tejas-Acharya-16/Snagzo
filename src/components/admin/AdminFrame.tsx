import Link from "next/link";
import { SignOutButton } from "./SignOutButton";

const LINKS = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/orders", label: "Orders" },
] as const;

/** The admin pages' top bar: where you are, the three sections, and sign out. */
export function AdminFrame({ current, email, children }: { current: (typeof LINKS)[number]["href"]; email: string; children: React.ReactNode }) {
  return (
    <>
      <header className="adm-top">
        <Link className="adm-brand" href="/admin">Snagzo<span>admin</span></Link>
        <nav className="adm-nav" aria-label="Admin">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={current === l.href ? "page" : undefined}>{l.label}</Link>
          ))}
          <Link href="/" target="_blank" rel="noopener">View shop</Link>
        </nav>
        <SignOutButton email={email} />
      </header>
      {children}
    </>
  );
}
