"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Shows its children until an offer's end time. The page is built ahead of time, so the check runs in the browser
 * after load; the server refuses an ended code anyway.
 */
export function UntilEnd({ endsAt, children }: { endsAt?: string; children: ReactNode }) {
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (endsAt && Date.now() > new Date(endsAt).getTime()) setOver(true);
  }, [endsAt]);
  return over ? null : <>{children}</>;
}
