package com.snagzo.core.catalog;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/**
 * One flaw on a piece, as listed in products.json.
 *
 * @param note  one sentence: what it is, where, and how big
 * @param side  "inside" (not seen when worn) or "outside"
 * @param at    where it sits on photo 1, in percent; may be null
 * @param fix   the paid fix that can be done before dispatch, or null
 * @param zone  optional explicit body zone (collar, chest, hem, underarm, back, sleeve, cuff, waistband, knee, ...)
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record Flaw(String note, String side, Point at, String fix, String zone) {

  public record Point(double x, double y) {}

  public boolean inside() {
    return "inside".equals(side);
  }
}
