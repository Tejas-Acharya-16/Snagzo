"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/men", label: "Men" },
  { href: "/women", label: "Women" },
  { href: "/offers", label: "Offers", wide: true },
  { href: "/grades", label: "How pricing works", wide: true },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="main-nav">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={l.wide ? "hide-sm" : undefined} aria-current={path === l.href ? "page" : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
