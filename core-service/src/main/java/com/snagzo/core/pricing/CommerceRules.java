package com.snagzo.core.pricing;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * The shop's offers, delivery charges and fix prices. Written by the storefront (`npm run contracts`, from
 * src/config/offers.ts, site.ts and fixes.ts) into contracts/commerce.json, so the TypeScript config stays the one
 * source of truth and the Core cannot drift from it: CI fails if the file is out of date.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record CommerceRules(
    MultiBuy multiBuy,
    List<Coupon> coupons,
    Referral referral,
    Shipping shipping,
    int codFee,
    boolean fixesOn,
    Map<String, Integer> fixPrices,
    int maxPerSize) {

  public record MultiBuy(boolean active, int minItems, int extraPercent) {}

  @JsonIgnoreProperties(ignoreUnknown = true)
  public record Coupon(String code, String kind, int value, Integer maxDiscount, int minSubtotal, boolean firstOrderOnly,
                       String label, boolean active, String startsAt, String endsAt) {

    boolean liveAt(Instant now) {
      if (!active) return false;
      if (startsAt != null && now.isBefore(OffsetDateTime.parse(startsAt).toInstant())) return false;
      if (endsAt != null && now.isAfter(OffsetDateTime.parse(endsAt).toInstant())) return false;
      return true;
    }
  }

  @JsonIgnoreProperties(ignoreUnknown = true)
  public record Referral(boolean active, int friendDiscount, int friendMinSubtotal, String pattern) {
    boolean looksLikeCode(String code) {
      return pattern != null && Pattern.compile(pattern).matcher(code).matches();
    }
  }

  public record Shipping(int flat, int freeAbove) {}

  public Optional<Coupon> findCoupon(String code, Instant now) {
    String c = code.trim().toUpperCase();
    return coupons.stream().filter(x -> x.code().equals(c) && x.liveAt(now)).findFirst();
  }
}
