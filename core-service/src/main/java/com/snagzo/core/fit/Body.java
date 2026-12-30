package com.snagzo.core.fit;

/**
 * A body estimated from height and weight alone. Circumferences in cm, rounded to 0.1. These are averages for the
 * height and weight, not a measurement of the buyer: the page says so, and the fit bands allow for about 4 cm either way.
 *
 * @param shape        "male" or "female" build (decides which formulas apply)
 * @param chest        chest (male) or bust (female) circumference
 * @param shoulder     shoulder width across the back, seam to seam
 * @param topLength    where a regular top should end: high point of the shoulder to the hips
 * @param sleeve       shoulder seam to wrist
 * @param inseam       crotch to ankle
 */
public record Body(String shape, double heightCm, double weightKg, double chest, double waist, double hip,
                   double shoulder, double topLength, double sleeve, double inseam, double thigh) {

  /** Height of the shoulder above the floor, for placing a garment on the 3D figure. */
  public double shoulderHeight() {
    return round1(heightCm * 0.818);
  }

  static double round1(double v) {
    return Math.round(v * 10) / 10.0;
  }
}
