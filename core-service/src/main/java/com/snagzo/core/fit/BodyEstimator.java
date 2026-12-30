package com.snagzo.core.fit;

/**
 * Average body measurements for a height and weight, from linear fits to Indian adult size charts (centred on
 * 175 cm / 70 kg for a male build and 162 cm / 58 kg for a female build). Simple on purpose: a buyer types two numbers,
 * and the answer only has to pick the right size band, which is several cm wide.
 */
public final class BodyEstimator {
  private BodyEstimator() {}

  public static final double MIN_HEIGHT = 140, MAX_HEIGHT = 210, MIN_WEIGHT = 35, MAX_WEIGHT = 160;

  public static Body estimate(double heightCm, double weightKg, String shape) {
    double h = clamp(heightCm, MIN_HEIGHT, MAX_HEIGHT);
    double w = clamp(weightKg, MIN_WEIGHT, MAX_WEIGHT);
    boolean female = "female".equals(shape);
    double dh = h - (female ? 162 : 175);
    double dw = w - (female ? 58 : 70);
    double chest, waist, hip, shoulder, topLength, sleeve, thigh;
    if (female) {
      chest = 88 + 0.70 * dw - 0.20 * dh;
      waist = 72 + 0.85 * dw - 0.25 * dh;
      hip = 96 + 0.75 * dw - 0.15 * dh;
      shoulder = 39 + 0.24 * dh + 0.06 * dw;
      topLength = 0.40 * h;
      sleeve = 0.345 * h;
      thigh = 54 + 0.45 * dw - 0.10 * dh;
    } else {
      chest = 96 + 0.62 * dw - 0.20 * dh;
      waist = 82 + 0.85 * dw - 0.25 * dh;
      hip = 96 + 0.60 * dw - 0.10 * dh;
      shoulder = 45.5 + 0.26 * dh + 0.06 * dw;
      topLength = 0.415 * h;
      sleeve = 0.355 * h;
      thigh = 56 + 0.40 * dw - 0.10 * dh;
    }
    return new Body(female ? "female" : "male", Body.round1(h), Body.round1(w),
        Body.round1(Math.max(chest, 70)), Body.round1(Math.max(waist, 56)), Body.round1(Math.max(hip, 76)),
        Body.round1(Math.max(shoulder, 32)), Body.round1(topLength), Body.round1(sleeve), Body.round1(0.45 * h),
        Body.round1(Math.max(thigh, 42)));
  }

  static double clamp(double v, double lo, double hi) {
    return Math.max(lo, Math.min(hi, v));
  }
}
