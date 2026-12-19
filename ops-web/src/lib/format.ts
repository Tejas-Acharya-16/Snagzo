import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import type { SerializedError } from "@reduxjs/toolkit";
import type { FulfilmentAction, OrderStatus, Problem } from "../services/types";

const rupee = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export const rupees = (n: number) => rupee.format(n);
export const dateTime = (iso: string) => when.format(new Date(iso));
/** "2026-12-20" (a calendar day in India) to "20 Dec". */
export const shortDay = (isoDay: string) => day.format(new Date(`${isoDay}T12:00:00+05:30`));

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: "Awaiting payment",
  paid: "Paid",
  cod_placed: "Cash on delivery",
  failed: "Payment failed",
  cancelled: "Cancelled",
  needs_refund: "Refund due",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  refunded: "Refunded",
};

export const ACTION_LABEL: Record<FulfilmentAction, string> = {
  PACK: "Mark packed",
  SHIP: "Mark shipped",
  DELIVER: "Mark delivered",
  MARK_REFUNDED: "Mark refund done",
};

/** The server's plain-language message for a failed request, or a fallback when it could not be reached. */
export function problemMessage(error: FetchBaseQueryError | SerializedError | undefined): string {
  if (!error) return "";
  if ("status" in error) {
    if (error.status === "FETCH_ERROR") return "Could not reach the server. Check your connection and try again.";
    const data = error.data as Problem | undefined;
    if (data?.fields && Object.keys(data.fields).length > 0) {
      return Object.entries(data.fields).map(([field, msg]) => `${field}: ${msg}`).join(". ");
    }
    if (data?.detail) return data.detail;
    return `The server answered ${String(error.status)}.`;
  }
  return error.message ?? "Something went wrong.";
}
