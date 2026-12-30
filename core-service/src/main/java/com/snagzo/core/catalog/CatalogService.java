package com.snagzo.core.catalog;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.snagzo.core.CoreProperties;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Holds the catalogue. Starts from the copy packed into the jar (or a file), and when a catalogue URL is set,
 * re-checks it every few minutes with an ETag, so a listing the owner adds on /admin reaches the Core without a redeploy.
 * A failed refresh keeps the last good snapshot.
 */
@Service
public class CatalogService {
  private static final Logger log = LoggerFactory.getLogger(CatalogService.class);
  private static final TypeReference<List<Piece>> LIST = new TypeReference<>() {};

  private final ObjectMapper mapper;
  private final CoreProperties props;
  private final AtomicReference<CatalogSnapshot> current = new AtomicReference<>();
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
  private volatile String etag;

  public CatalogService(ObjectMapper mapper, CoreProperties props) throws IOException {
    this.mapper = mapper;
    this.props = props;
    current.set(parse(readInitial()));
    log.info("catalogue loaded: {} pieces, version {}", current.get().size(), current.get().version());
  }

  public CatalogSnapshot snapshot() {
    return current.get();
  }

  @Scheduled(initialDelayString = "${snagzo.catalog-refresh-ms:300000}", fixedDelayString = "${snagzo.catalog-refresh-ms:300000}")
  public void refresh() {
    String url = props.catalogUrl();
    if (url == null || url.isBlank()) return;
    try {
      HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10)).GET();
      if (etag != null) req.header("If-None-Match", etag);
      HttpResponse<byte[]> res = http.send(req.build(), HttpResponse.BodyHandlers.ofByteArray());
      if (res.statusCode() == 304) return;
      if (res.statusCode() != 200) {
        log.warn("catalogue refresh got HTTP {}; keeping version {}", res.statusCode(), current.get().version());
        return;
      }
      CatalogSnapshot next = parse(res.body());
      etag = res.headers().firstValue("ETag").orElse(null);
      CatalogSnapshot prev = current.getAndSet(next);
      if (!next.version().equals(prev.version())) log.info("catalogue refreshed: {} -> {}", prev.version(), next.version());
    } catch (IOException | RuntimeException e) {
      log.warn("catalogue refresh failed ({}); keeping version {}", e.getClass().getSimpleName(), current.get().version());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }

  private byte[] readInitial() throws IOException {
    String path = props.catalogPath();
    if (path != null && !path.isBlank()) return Files.readAllBytes(Path.of(path));
    try (InputStream in = new ClassPathResource("catalog/products.json").getInputStream()) {
      return in.readAllBytes();
    }
  }

  CatalogSnapshot parse(byte[] json) throws IOException {
    List<Piece> pieces = mapper.readValue(json, LIST);
    return CatalogSnapshot.of(versionOf(json), pieces);
  }

  public static String versionOf(byte[] json) {
    try {
      byte[] d = MessageDigest.getInstance("SHA-256").digest(json);
      return HexFormat.of().formatHex(d).substring(0, 12);
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
