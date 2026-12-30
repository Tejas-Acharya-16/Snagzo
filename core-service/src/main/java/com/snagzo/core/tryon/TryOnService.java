package com.snagzo.core.tryon;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.snagzo.core.catalog.CatalogService;
import com.snagzo.core.catalog.Piece;
import com.snagzo.core.fit.FitEngine;
import io.micrometer.core.instrument.MeterRegistry;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * "See it on me": a buyer's photo and the piece's photo in, one AI picture out. The photo is held only in memory for
 * the one call, never written, logged or kept, and the bytes are wiped afterwards. A daily cap keeps the free GPU
 * quota from running out; when it does, the page says so and the rest of Fit Studio still works.
 */
@Service
public class TryOnService {
  private static final Logger log = LoggerFactory.getLogger(TryOnService.class);
  static final int MAX_PHOTO = 2_500_000;
  private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");

  private final TryOnProperties props;
  private final CatalogService catalog;
  private final Clock clock;
  private final MeterRegistry meters;
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
  private final AtomicReference<LocalDate> day = new AtomicReference<>();
  private final AtomicInteger used = new AtomicInteger();
  volatile TryOnBackend backend;

  public TryOnService(TryOnProperties props, CatalogService catalog, Clock clock, MeterRegistry meters, ObjectMapper mapper) {
    this.props = props;
    this.catalog = catalog;
    this.clock = clock;
    this.meters = meters;
    this.backend = props.on() ? new GradioBackend(props, mapper) : null;
  }

  public record Status(boolean on, int leftToday) {}

  public Status status() {
    return new Status(backend != null, backend == null ? 0 : Math.max(0, props.dailyCap() - usedToday()));
  }

  public sealed interface Outcome permits Picture, Refused {}

  public record Picture(byte[] jpeg) implements Outcome {}

  public record Refused(int status, String error) implements Outcome {}

  public Outcome tryOn(String pieceId, byte[] photo) {
    try {
      if (backend == null) return new Refused(503, "Photo try-on is not set up yet.");
      Optional<Piece> found = catalog.snapshot().find(pieceId);
      if (found.isEmpty()) return new Refused(404, "No such piece.");
      if (photo.length == 0 || photo.length > MAX_PHOTO || !isImage(photo)) return new Refused(400, "Send a JPEG, PNG or WebP photo under 2.5 MB.");
      if (!take()) {
        meters.counter("snagzo.tryon", "result", "daily_cap").increment();
        return new Refused(429, "Today's photo try-ons are used up. Try again tomorrow; the fit and flaw places above still work.");
      }
      Piece p = found.get();
      byte[] garment = garmentPhoto(p);
      String category = switch (FitEngine.kind(p.category())) { case "bottom" -> "bottoms"; case "dress" -> "one-pieces"; default -> "tops"; };
      long t = System.nanoTime();
      byte[] out = backend.run(photo, garment, category);
      meters.timer("snagzo.tryon.time").record(Duration.ofNanos(System.nanoTime() - t));
      meters.counter("snagzo.tryon", "result", "made").increment();
      return new Picture(out);
    } catch (Exception e) {
      log.warn("try-on failed: {}", e.getClass().getSimpleName()); // never the image, never the buyer
      meters.counter("snagzo.tryon", "result", "failed").increment();
      return new Refused(502, "Could not make the picture just now. Try again in a minute.");
    } finally {
      Arrays.fill(photo, (byte) 0);
    }
  }

  private int usedToday() {
    LocalDate today = LocalDate.now(clock.withZone(INDIA));
    if (!today.equals(day.get())) return 0;
    return used.get();
  }

  private synchronized boolean take() {
    LocalDate today = LocalDate.now(clock.withZone(INDIA));
    if (!today.equals(day.get())) {
      day.set(today);
      used.set(0);
    }
    if (used.get() >= props.dailyCap()) return false;
    used.incrementAndGet();
    return true;
  }

  /** The piece's first photo, read from the storefront itself (only that host). */
  byte[] garmentPhoto(Piece p) throws Exception {
    URI site = URI.create(props.siteUrl());
    URI uri = site.resolve(p.firstImageUrl());
    if (!uri.getHost().equals(site.getHost())) throw new IllegalStateException("photo outside the shop");
    HttpResponse<byte[]> res = http.send(HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(10)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
    if (res.statusCode() != 200 || res.body().length > 4_000_000) throw new IllegalStateException("piece photo " + res.statusCode());
    return res.body();
  }

  static boolean isImage(byte[] b) {
    if (b.length < 12) return false;
    boolean jpeg = (b[0] & 0xff) == 0xff && (b[1] & 0xff) == 0xd8;
    boolean png = (b[0] & 0xff) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G';
    boolean webp = b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P';
    return jpeg || png || webp;
  }
}
