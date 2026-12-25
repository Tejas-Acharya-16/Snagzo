"use client";

import { useFewLeft } from "@/lib/useStock";
import { fewLine } from "@/lib/lowStock";

/** "Only 2 left in size M." from the owner's own count; nothing at all when there is no count or plenty. */
export function FewLeft({ id, size, className = "few-left" }: { id: string; size: string; className?: string }) {
  const units = useFewLeft()[id];
  if (!units) return null;
  return <p className={className}>{fewLine(units, size)}</p>;
}
