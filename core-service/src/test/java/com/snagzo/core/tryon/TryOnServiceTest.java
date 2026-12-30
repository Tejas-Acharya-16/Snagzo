package com.snagzo.core.tryon;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.snagzo.core.CoreProperties;
import com.snagzo.core.catalog.CatalogService;
import com.sun.net.httpserver.HttpServer;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.net.InetSocketAddress;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class TryOnServiceTest {
  static final byte[] JPEG = {(byte) 0xff, (byte) 0xd8, (byte) 0xff, (byte) 0xe0, 0, 16, 'J', 'F', 'I', 'F', 0, 1, 1, 0};
  HttpServer site;
  TryOnService service;
  final AtomicReference<String> askedFor = new AtomicReference<>();
  final AtomicReference<String> category = new AtomicReference<>();

  @BeforeEach
  void setUp() throws Exception {
    site = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    site.createContext("/", ex -> {
      askedFor.set(ex.getRequestURI().getPath());
      ex.sendResponseHeaders(200, JPEG.length);
      ex.getResponseBody().write(JPEG);
      ex.close();
    });
    site.start();
    var props = new TryOnProperties("https://space.example", "s".repeat(32), null, "http://127.0.0.1:" + site.getAddress().getPort(), 2);
    var catalog = new CatalogService(new ObjectMapper(), new CoreProperties(null, null, null, null, false, 60, false));
    service = new TryOnService(props, catalog, Clock.fixed(Instant.parse("2027-01-08T10:00:00Z"), ZoneOffset.UTC), new SimpleMeterRegistry(), new ObjectMapper());
    service.backend = (person, garment, cat) -> { category.set(cat); return new byte[] {1, 2, 3}; };
  }

  @AfterEach
  void stop() {
    site.stop(0);
  }

  @Test
  void makesAPictureFromThePiecesOwnPhotoAndWipesTheBuyersPhoto() {
    byte[] photo = JPEG.clone();
    var out = service.tryOn("hoalen-overshirt-blue-m", photo);
    assertThat(out).isInstanceOf(TryOnService.Picture.class);
    assertThat(askedFor.get()).isEqualTo("/products/hoalen-overshirt-blue-m/1-model.webp");
    assertThat(category.get()).isEqualTo("tops");
    assertThat(photo).containsOnly((byte) 0);
  }

  @Test
  void stopsAtTheDailyCapAndSaysSo() {
    service.tryOn("hoalen-overshirt-blue-m", JPEG.clone());
    service.tryOn("hoalen-overshirt-blue-m", JPEG.clone());
    var third = service.tryOn("hoalen-overshirt-blue-m", JPEG.clone());
    assertThat(third).isInstanceOf(TryOnService.Refused.class);
    assertThat(((TryOnService.Refused) third).status()).isEqualTo(429);
    assertThat(service.status().leftToday()).isZero();
  }

  @Test
  void refusesFilesThatAreNotPhotos() {
    var out = service.tryOn("hoalen-overshirt-blue-m", "<svg onload=alert(1)>".getBytes());
    assertThat(((TryOnService.Refused) out).status()).isEqualTo(400);
    assertThat(service.status().leftToday()).isEqualTo(2);
  }

  @Test
  void isOffUntilTheSpaceIsSetUp() {
    var off = new TryOnService(new TryOnProperties(null, null, null, null, 0), null, Clock.systemUTC(), new SimpleMeterRegistry(), new ObjectMapper());
    assertThat(off.status().on()).isFalse();
    assertThat(((TryOnService.Refused) off.tryOn("x", JPEG.clone())).status()).isEqualTo(503);
  }
}
