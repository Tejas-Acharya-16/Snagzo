package com.snagzo.core.catalog;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.snagzo.core.pricing.PricingRules;
import java.util.List;
import java.util.Map;

/** A listing in products.json: the fields the Core needs. Unknown fields are ignored so the storefront can add more. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record Piece(
    String id,
    boolean sample,
    String title,
    String brand,
    String category,
    String fit,
    String size,
    Map<String, Double> measurements,
    Integer mrp,
    String grade,
    Integer off,
    Integer price,
    List<Flaw> defects,
    String status,
    String stock,
    String group,
    List<String> images,
    String photosFrom,
    String addedAt) {

  public Piece {
    measurements = measurements == null ? Map.of() : Map.copyOf(measurements);
    defects = defects == null ? List.of() : List.copyOf(defects);
    if (stock == null) stock = "one";
    images = images == null ? List.of() : List.copyOf(images);
  }

  /** The first photo's address, as the storefront builds it (imageUrl in src/lib/products.ts). */
  public String firstImageUrl() {
    String file = images.isEmpty() ? "" : images.getFirst();
    return sample ? "/sample/" + file : "/products/" + (photosFrom != null ? photosFrom : id) + "/" + file;
  }

  /** Selling price in rupees: the set price, or the tag price less the grade discount, rounded down to end in 9. */
  public int sellingPrice() {
    if (mrp == null || off == null) {
      if (price == null) throw new IllegalStateException(id + " has neither a tag price nor a set price");
      return price;
    }
    return PricingRules.priceFor(mrp, off);
  }

  public boolean available() {
    return "available".equals(status);
  }

  public boolean many() {
    return "many".equals(stock);
  }

  public Double measure(String key) {
    return measurements.get(key);
  }
}
