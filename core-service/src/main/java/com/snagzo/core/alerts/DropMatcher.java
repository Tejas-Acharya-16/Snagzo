package com.snagzo.core.alerts;

import com.snagzo.core.catalog.Piece;
import java.time.Instant;
import java.util.List;

/** Which new pieces a drop alert asked about: its fit (men, women or any; unisex counts for both) and its sizes (none means any). */
public final class DropMatcher {
  private DropMatcher() {}

  /** Pieces on sale that were listed since the given moment (the last drop), samples never. */
  public static List<Piece> newPieces(java.util.Collection<Piece> all, Instant since) {
    return all.stream().filter(p -> p.available() && !p.sample() && p.addedAt() != null && !Instant.parse(p.addedAt()).isBefore(since)).toList();
  }

  public static boolean wants(AlertStore.Alert a, Piece p) {
    boolean fitOk = "any".equals(a.fit()) || a.fit().equals(p.fit()) || "unisex".equals(p.fit());
    boolean sizeOk = a.sizes().isEmpty() || a.sizes().stream().anyMatch(s -> s.equalsIgnoreCase(p.size()));
    return fitOk && sizeOk;
  }
}
