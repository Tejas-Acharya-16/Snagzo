export type Grade = "small" | "medium" | "large";

type GradeInfo = {
  label: string;
  /** discount range off the price on the tag, in percent; the owner picks the exact figure per piece */
  min: number;
  max: number;
  rule: string;
  example: string;
};

export const GRADES: Record<Grade, GradeInfo> = {
  small: {
    label: "Small flaw",
    min: 70,
    max: 80,
    rule: "Under 1 cm, or in a spot that is hard to notice: inside a hem, under an arm, near a seam.",
    example: "A tiny snag, a faint mark near the hem, a slightly uneven stitch.",
  },
  medium: {
    label: "Medium flaw",
    min: 75,
    max: 80,
    rule: "1 to 3 cm, or in a spot you can see when you wear it.",
    example: "A visible mark, a small hole, a missing button, a patch of faded colour.",
  },
  large: {
    label: "Large flaw",
    min: 80,
    max: 90,
    rule: "Over 3 cm, more than one flaw, or on the main front panel.",
    example: "A big stain, a tear, a long colour run. Photographed up close, from every side.",
  },
};

export const GRADE_ORDER: Grade[] = ["small", "medium", "large"];

/** "70 to 80% off" */
export function rangeText(g: Grade): string {
  return `${GRADES[g].min} to ${GRADES[g].max}% off`;
}

/** A sensible default inside the range, used by the listing maker. */
export function suggestedOff(g: Grade): number {
  return Math.round((GRADES[g].min + GRADES[g].max) / 2);
}

export function offInRange(g: Grade, off: number): boolean {
  return Number.isInteger(off) && off >= GRADES[g].min && off <= GRADES[g].max;
}

/**
 * Selling price in whole rupees.
 * Takes `off` percent from the tag price, then rounds DOWN to a price ending in 9
 * (₹2,499 at 75% off is ₹624.75, sold at ₹619). Rounding down means the buyer
 * always gets at least the discount we state, never less.
 */
export function priceFor(mrp: number, off: number): number {
  if (!Number.isFinite(mrp) || mrp <= 0) throw new Error("mrp must be a positive number");
  if (!Number.isFinite(off) || off <= 0 || off >= 100) throw new Error("off must be between 0 and 100");
  const raw = mrp * (1 - off / 100);
  const ending9 = Math.floor((raw + 1) / 10) * 10 - 1;
  return Math.max(9, ending9);
}

/** The discount actually given, rounded down so it is never overstated. */
export function offShown(mrp: number, price: number): number {
  return Math.floor(((mrp - price) / mrp) * 100 + 1e-9);
}

export function inr(n: number): string {
  return "₹" + new Intl.NumberFormat("en-IN").format(n);
}
