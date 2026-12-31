package com.snagzo.core.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.snagzo.core.Repo;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * A small load test over real HTTP: 2,000 signed requests (70 percent Fit Studio, 30 percent quotes) from 200 buyer
 * addresses, 64 at a time, each on a virtual thread. It asserts that every request succeeds and writes throughput
 * and latency to target/load-results.txt. The numbers depend on the machine; CI prints its own in the job summary.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {"snagzo.edge-secret=" + LoadTest.SECRET, "snagzo.require-edge=true"})
class LoadTest {
  static final String SECRET = "test-secret-for-the-load-test-0123456789";
  static final int REQUESTS = 2_000, CONCURRENCY = 64, BUYERS = 200;

  @DynamicPropertySource
  static void catalogue(DynamicPropertyRegistry r) throws IOException {
    ArrayNode list = (ArrayNode) Repo.read("src/data/products.json");
    for (var p : list) if (p.get("id").asText().equals("hoalen-overshirt-blue-m")) ((ObjectNode) p).put("status", "available");
    Path file = Files.createTempFile("snagzo-catalog", ".json");
    Repo.JSON.writeValue(file.toFile(), list);
    file.toFile().deleteOnExit();
    r.add("snagzo.catalog-path", file::toString);
  }

  @LocalServerPort int port;

  @Test
  void twoThousandSignedRequestsAllSucceed() throws Exception {
    HttpClient http = HttpClient.newBuilder().executor(Executors.newVirtualThreadPerTaskExecutor()).connectTimeout(Duration.ofSeconds(5)).build();
    List<Long> micros = Collections.synchronizedList(new ArrayList<>(REQUESTS));
    AtomicInteger failed = new AtomicInteger();
    Semaphore slots = new Semaphore(CONCURRENCY);
    warmUp(http);
    long t0 = System.nanoTime();
    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
      for (int i = 0; i < REQUESTS; i++) {
        int n = i;
        slots.acquire();
        pool.submit(() -> {
          try {
            long s = System.nanoTime();
            int code = send(http, n);
            micros.add((System.nanoTime() - s) / 1_000);
            if (code != 200) failed.incrementAndGet();
          } catch (Exception e) {
            failed.incrementAndGet();
          } finally {
            slots.release();
          }
        });
      }
    }
    double seconds = (System.nanoTime() - t0) / 1e9;
    assertThat(failed.get()).as("failed requests").isZero();

    List<Long> sorted = new ArrayList<>(micros);
    Collections.sort(sorted);
    String line = "load: %d signed requests over HTTP (70%% fit, 30%% quote), %d at a time, %d buyers: %.0f req/s, p50 %.1f ms, p95 %.1f ms, p99 %.1f ms, 0 errors"
        .formatted(REQUESTS, CONCURRENCY, BUYERS, REQUESTS / seconds, pct(sorted, 0.50), pct(sorted, 0.95), pct(sorted, 0.99));
    System.out.println(line);
    Files.writeString(Path.of("target", "load-results.txt"), line + System.lineSeparator());
  }

  private void warmUp(HttpClient http) throws Exception {
    for (int i = 0; i < 50; i++) send(http, BUYERS + i);
  }

  private int send(HttpClient http, int n) throws Exception {
    boolean fit = n % 10 < 7;
    String path = fit ? "/api/v1/fit" : "/api/v1/quote";
    String body = fit
        ? "{\"pieceId\":\"hoalen-overshirt-blue-m\",\"heightCm\":%d,\"weightKg\":%d,\"shape\":\"male\",\"prefer\":\"regular\"}".formatted(150 + n % 50, 50 + n % 40)
        : "{\"ids\":[\"hoalen-overshirt-blue-m\"],\"payment\":\"cod\"}";
    long t = Instant.now().getEpochSecond();
    String sig = "t=" + t + ",s=" + EdgeSignature.sign(SECRET, t, "POST", path, body.getBytes(StandardCharsets.UTF_8));
    HttpRequest req = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
        .header("content-type", "application/json").header("x-snagzo-edge", sig)
        .header("x-client-ip", "10.1." + (n % BUYERS) / 250 + "." + (n % BUYERS) % 250)
        .POST(HttpRequest.BodyPublishers.ofString(body)).build();
    return http.send(req, HttpResponse.BodyHandlers.discarding()).statusCode();
  }

  private static double pct(List<Long> sorted, double p) {
    return sorted.get((int) Math.min(sorted.size() - 1, Math.ceil(sorted.size() * p) - 1)) / 1000.0;
  }
}
