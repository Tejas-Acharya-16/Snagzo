package com.snagzo.ops.catalog;

import java.util.Locale;

/**
 * Snagzo's pricing rule, the same as {@code src/lib/pricing.ts} (pinned by {@code contracts/vectors/pricing.json}):
 * small flaw 70 to 80, medium 75 to 80, large 80 to 90 percent off the tag; the price rounds DOWN to end in 9,
 * so the buyer always gets at least the stated discount. The AI listing assistant never sets a price: it can
 * suggest a grade, and this class turns the grade into the allowed range.
 */
public final class PricingRules {

  private PricingRules() {}

  public enum Grade {
    SMALL(70, 80, "Small flaw"),
    MEDIUM(75, 80, "Medium flaw"),
    LARGE(80, 90, "Large flaw");

    public final int min;
    public final int max;
    public final String label;

    Grade(int min, int max, String label) {
      this.min = min;
      this.max = max;
      this.label = label;
    }

    public static Grade parse(String s) {
      return Grade.valueOf(s.trim().toUpperCase(Locale.ROOT));
    }

    public boolean allows(int off) {
      return off >= min && off <= max;
    }
  }

  /**
   * Selling price in whole rupees. Same floating-point steps as the TypeScript version, so both give the same
   * answer for every input: {@code floor((mrp * (1 - off/100) + 1) / 10) * 10 - 1}, never below 9.
   */
  public static int priceFor(int mrp, int off) {
    if (mrp <= 0) {
      throw new IllegalArgumentException("mrp must be positive");
    }
    if (off <= 0 || off >= 100) {
      throw new IllegalArgumentException("off must be between 0 and 100");
    }
    double raw = mrp * (1 - off / 100.0);
    int ending9 = (int) (Math.floor((raw + 1) / 10) * 10 - 1);
    return Math.max(9, ending9);
  }

  /** The discount actually given, rounded down so it is never overstated. */
  public static int offShown(int mrp, int price) {
    return (int) Math.floor(((double) (mrp - price) / mrp) * 100 + 1e-9);
  }
}
