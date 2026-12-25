import { site } from "@/config/site";
import { deliverable } from "@/lib/address";

const ship = site.shipping;
const ex = ship.express;

/** "120-minute delivery in Bengaluru" */
export const EXPRESS_LINE = `${ex.minutes}-minute delivery in ${ex.area}`;
/** One sentence for product pages, the bag and the policies. */
export const DELIVERY_SUMMARY = ship.onlyKarnataka
  ? `Within ${ex.minutes} minutes in ${ex.area}, ${ship.karnatakaDays} in the rest of Karnataka`
  : `Within ${ex.minutes} minutes in ${ex.area}, ${ship.karnatakaDays} in the rest of Karnataka, ${ship.indiaDays} elsewhere in India`;

export function isExpress(pincode: string): boolean {
  return ex.pincodePrefixes.some((prefix) => pincode.startsWith(prefix));
}

/** by: the latest day it should arrive, e.g. "Get it by Sat, 27 Dec" (null when we do not deliver there). */
export type Eta = { kind: "express" | "standard" | "none"; headline: string; detail: string; by: string | null };

const IST_MS = 5.5 * 60 * 60 * 1000;

/** Year, month, day and hour in India time, whatever time zone the device is in. */
function indiaParts(now: Date): { y: number; m: number; d: number; h: number } {
  const t = new Date(now.getTime() + IST_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), h: t.getUTCHours() };
}

/** "Sat, 27 Dec" for the India date `days` after today. */
export function indiaDay(now: Date, days: number): string {
  const { y, m, d } = indiaParts(now);
  const day = new Date(Date.UTC(y, m, d + days, 12));
  return day.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/**
 * The "Get it by" line, worked out from the longest delivery time we state, so the date is one we can keep.
 * Bengaluru: an order placed before the last express hour arrives today; later ones arrive the next day.
 */
export function deliveryBy(pincode: string, now: Date = new Date()): string | null {
  if (!/^\d{6}$/.test(pincode) || !deliverable(pincode)) return null;
  if (isExpress(pincode)) {
    return indiaParts(now).h < ex.lastHour ? "Get it today" : `Get it tomorrow, ${indiaDay(now, 1)}`;
  }
  const days = /^5[6-9]/.test(pincode) ? ship.karnatakaMaxDays : ship.indiaMaxDays;
  return `Get it by ${indiaDay(now, days)}`;
}

/** 21 -> "9 pm", 9 -> "9 am" */
function hourLabel(h: number): string {
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "am" : "pm"}`;
}

/**
 * The delivery cut-off, from the stated express hours (no timer, no countdown): before the last express hour an order
 * reaches Bengaluru the same day, after it the next day. The same rule as deliveryBy.
 */
export function cutoffLine(now: Date = new Date()): string {
  return indiaParts(now).h < ex.lastHour
    ? `Order before ${hourLabel(ex.lastHour)} and it reaches ${ex.area} today.`
    : `Order now and it reaches ${ex.area} tomorrow.`;
}

/**
 * How fast a piece reaches this pincode. null until the pincode has 6 digits.
 * A fix does not change the time (owner's call, 19 Dec): it is done before dispatch, and we send a photo of it.
 */
export function etaFor(pincode: string, withFix = false, now: Date = new Date()): Eta | null {
  if (!/^\d{6}$/.test(pincode)) return null;
  if (!deliverable(pincode)) {
    return { kind: "none", headline: "We do not deliver here yet.", detail: "For now we deliver in Karnataka (pincodes starting 56 to 59).", by: null };
  }
  const fix = withFix ? " We send you a photo of the fixed piece before it leaves." : "";
  if (isExpress(pincode)) {
    return { kind: "express", headline: `Delivered within ${ex.minutes} minutes.`, detail: `For orders paid between ${ex.hours}; later ones go out first thing next morning.${fix}`, by: deliveryBy(pincode, now) };
  }
  const days = /^5[6-9]/.test(pincode) ? ship.karnatakaDays : ship.indiaDays;
  return { kind: "standard", headline: `Delivered in ${days}.`, detail: `We send it out the day you pay.${fix}`, by: deliveryBy(pincode, now) };
}
