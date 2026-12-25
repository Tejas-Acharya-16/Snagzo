"use client";

import { usePathname } from "next/navigation";

/** The shop's header, footer, chat and bars. Left out on the owner's admin pages, which have their own simple frame. */
export function ShopOnly({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? "/";
  if (path === "/admin" || path.startsWith("/admin/")) return null;
  return <>{children}</>;
}
