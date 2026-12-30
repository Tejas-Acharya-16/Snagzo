package com.snagzo.core.catalog;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * An immutable view of the catalogue at one moment. A refresh builds a new snapshot and swaps it in whole,
 * so a request never sees half of an old list and half of a new one.
 *
 * @param version first 12 hex characters of the SHA-256 of the file; the Worker compares it before trusting a shadow result
 */
public record CatalogSnapshot(String version, Map<String, Piece> byId) {

  public static CatalogSnapshot of(String version, List<Piece> pieces) {
    Map<String, Piece> m = new LinkedHashMap<>();
    for (Piece p : pieces) m.put(p.id(), p);
    return new CatalogSnapshot(version, Collections.unmodifiableMap(m));
  }

  public Optional<Piece> find(String id) {
    return Optional.ofNullable(byId.get(id));
  }

  private static final List<String> SIZE_ORDER = List.of("XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL");

  /** The sizes of the same model, smallest first, the piece itself included (same order as sizesOf in products.ts). */
  public List<Piece> sizesOf(Piece p) {
    if (p.group() == null) return List.of(p);
    return byId.values().stream().filter(x -> p.group().equals(x.group()))
        .sorted(java.util.Comparator.comparingDouble(x -> sizeRank(x.size()))).toList();
  }

  static double sizeRank(String s) {
    int i = SIZE_ORDER.indexOf(s.toUpperCase());
    if (i >= 0) return i;
    try { return 100 + Double.parseDouble(s); } catch (NumberFormatException e) { return 100; }
  }

  public int size() {
    return byId.size();
  }
}
