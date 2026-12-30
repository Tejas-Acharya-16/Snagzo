package com.snagzo.core.fit;

import com.snagzo.core.CoreProperties;
import com.snagzo.core.catalog.CatalogService;
import com.snagzo.core.catalog.CatalogSnapshot;
import com.snagzo.core.catalog.Piece;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

/**
 * Fit Studio. Height and weight are used for this one answer and never stored or logged; the cache key holds only
 * the rounded numbers and the piece, so it cannot be tied to a person.
 */
@Service
public class FitService {
  private final CatalogService catalog;
  private final CoreProperties props;
  private final MeterRegistry meters;

  public FitService(CatalogService catalog, CoreProperties props, MeterRegistry meters) {
    this.catalog = catalog;
    this.props = props;
    this.meters = meters;
  }

  /** Inputs, already rounded to whole cm and kg by the controller (better cache hits, nothing more precise kept). */
  public record FitKey(String pieceId, int heightCm, int weightKg, String shape, String prefer, String catalogVersion) {}

  public FitKey key(String pieceId, double heightCm, double weightKg, String shape, String prefer) {
    return new FitKey(pieceId, (int) Math.round(heightCm), (int) Math.round(weightKg), shape, prefer, catalog.snapshot().version());
  }

  @Cacheable(cacheNames = "fit", key = "#key")
  public Optional<FitResult> fit(FitKey key) {
    CatalogSnapshot snap = catalog.snapshot();
    Optional<Piece> found = snap.find(key.pieceId());
    if (found.isEmpty()) {
      meters.counter("snagzo.fit", "result", "unknown_piece").increment();
      return Optional.empty();
    }
    Piece piece = found.get();
    Body body = BodyEstimator.estimate(key.heightCm(), key.weightKg(), key.shape());
    List<SizeFit> sizes = snap.sizesOf(piece).stream().map(p -> FitEngine.fit(p, body, key.prefer())).toList();
    SizeFit mine = sizes.stream().filter(s -> s.id().equals(piece.id())).findFirst().orElseThrow();
    String recommended = sizes.stream()
        .filter(s -> s.fits() && s.available() && (props.sellSamples() || !snap.find(s.id()).map(Piece::sample).orElse(false) || piece.sample()))
        .min(Comparator.comparingInt(SizeFit::score))
        .map(SizeFit::id).orElse(null);
    List<FlawOnYou> flaws = FlawPlacer.place(piece);
    meters.counter("snagzo.fit", "result", recommended == null ? "no_size" : "sized").increment();
    return Optional.of(new FitResult(piece.id(), piece.category(), body, key.prefer(), recommended, mine, sizes,
        FitEngine.garment(piece), flaws, FlawPlacer.allHidden(flaws), snap.version()));
  }
}
