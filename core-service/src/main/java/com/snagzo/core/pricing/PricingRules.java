package com.snagzo.core.pricing;

/**
 * The grade price rule, the same as src/lib/pricing.ts and checked against contracts/vectors/pricing.json:
 * take the percent off the tag price, then round DOWN to a price ending in 9, so the buyer always gets at least
 * the stated discount.
 */
public final class PricingRules {
  private PricingRules() {}

  public static int priceFor(int mrp, int off) {
    if (mrp <= 0) throw new IllegalArgumentException("mrp must be positive");
    if (off <= 0 || off >= 100) throw new IllegalArgumentException("off must be between 0 and 100");
    double raw = mrp * (1 - off / 100.0);
    int ending9 = (int) Math.floor((raw + 1) / 10) * 10 - 1;
    return Math.max(9, ending9);
  }

  /** The discount actually given, rounded down so it is never overstated. */
  public static int offShown(int mrp, int price) {
    return (int) Math.floor(((double) (mrp - price) / mrp) * 100 + 1e-9);
  }
}
