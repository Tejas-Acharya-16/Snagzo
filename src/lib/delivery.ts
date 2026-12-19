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

export type Eta = { kind: "express" | "standard" | "none"; headline: string; detail: string };

/**
 * How fast a piece reaches this pincode. null until the pincode has 6 digits.
 * A fix does not change the time (owner's call, 19 Dec): it is done before dispatch, and we send a photo of it.
 */
export function etaFor(pincode: string, withFix = false): Eta | null {
  if (!/^\d{6}$/.test(pincode)) return null;
  if (!deliverable(pincode)) {
    return { kind: "none", headline: "We do not deliver here yet.", detail: "For now we deliver in Karnataka (pincodes starting 56 to 59)." };
  }
  const fix = withFix ? " We send you a photo of the fixed piece before it leaves." : "";
  if (isExpress(pincode)) {
    return { kind: "express", headline: `Delivered within ${ex.minutes} minutes.`, detail: `For orders paid between ${ex.hours}; later ones go out first thing next morning.${fix}` };
  }
  const days = /^5[6-9]/.test(pincode) ? ship.karnatakaDays : ship.indiaDays;
  return { kind: "standard", headline: `Delivered in ${days}.`, detail: `We send it out the day you pay.${fix}` };
}
