"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useBag } from "@/lib/useBag";

const ICON: Record<string, string> = {
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4v-9Z",
  men: "M12 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm-5 16v-4a5 5 0 0 1 10 0v4",
  women: "M12 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm-4 16 1.5-6.5A3 3 0 0 1 12 11a3 3 0 0 1 2.5 2.5L16 20Z",
  shop: "M4 5h9l7 7-8 8-8-8V5Zm4 4h.01",
  bag: "M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2",
};

// pages with their own bar at the bottom (buy bar, checkout) do not get this one
const HIDDEN = [/^\/p\//, /^\/checkout/, /^\/order/];

/** Phone-only tab bar, like a shopping app: the main places are one thumb away. */
export function BottomNav() {
  const path = usePathname();
  const { ids, ready } = useBag();
  if (HIDDEN.some((r) => r.test(path))) return null;
  const n = ready ? ids.length : 0;
  const items = [
    { href: "/", label: "Home", icon: "home" },
    { href: "/men", label: "Men", icon: "men" },
    { href: "/women", label: "Women", icon: "women" },
    { href: "/shop", label: "All brands", icon: "shop" },
    { href: "/bag", label: "Bag", icon: "bag" },
  ];
  return (
    <>
      <div className="tabbar-space" aria-hidden="true" />
      <nav className="tabbar" aria-label="Quick links">
        {items.map((x) => (
          <Link key={x.href} href={x.href} aria-current={path === x.href ? "page" : undefined}>
            <span className="tab-icon">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={ICON[x.icon]} /></svg>
              {x.icon === "bag" && n > 0 && <span className="tab-count" aria-hidden="true">{n}</span>}
            </span>
            <span>{x.label}{x.icon === "bag" && n > 0 && <span className="sr-only">, {n} {n === 1 ? "piece" : "pieces"}</span>}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
