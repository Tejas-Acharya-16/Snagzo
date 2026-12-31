package com.snagzo.core.checkout;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.snagzo.core.Repo;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.util.Base64;
import java.util.List;
import java.util.ArrayList;
import java.util.Collections;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Checkout against a real Postgres with the shop's own migrations, and a stub Razorpay.
 * Runs when SNAGZO_TEST_DATABASE_URL points at an empty database (CI starts one; locally any Postgres 15+).
 */
@EnabledIfEnvironmentVariable(named = "SNAGZO_TEST_DATABASE_URL", matches = ".+")
@SpringBootTest
public class CheckoutIT {
  static final String URL = System.getenv("SNAGZO_TEST_DATABASE_URL");
  static final String KEY = Base64.getEncoder().encodeToString(new byte[32]).replace('A', 'B');
  static final String HASH_KEY = Base64.getEncoder().encodeToString("0123456789abcdef0123456789abcdef".getBytes(StandardCharsets.UTF_8));
  static HttpServer rzp;
  static final AtomicInteger rzpStatus = new AtomicInteger(200);
  static final AtomicInteger rzpCalls = new AtomicInteger();

  @DynamicPropertySource
  static void props(DynamicPropertyRegistry r) throws Exception {
    migrate();
    rzp = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    rzp.createContext("/v1/orders", ex -> {
      rzpCalls.incrementAndGet();
      byte[] body = (rzpStatus.get() == 200 ? "{\"id\":\"order_TEST" + rzpCalls.get() + "\",\"amount\":61900}" : "{\"error\":{}}").getBytes();
      ex.getResponseHeaders().add("Content-Type", "application/json");
      ex.sendResponseHeaders(rzpStatus.get(), body.length);
      ex.getResponseBody().write(body);
      ex.close();
    });
    rzp.start();
    // two one-of-a-kind pieces for sale, built from the fit vectors' frozen listings
    ArrayNode pieces = (ArrayNode) Repo.read("contracts/vectors/fit-input.json").get("pieces");
    ArrayNode out = Repo.JSON.createArrayNode();
    for (String id : List.of("vec-top-0", "vec-top-1")) {
      for (var p : pieces) if (p.get("id").asText().equals(id)) {
        ObjectNode c = (ObjectNode) p.deepCopy();
        c.put("sample", false).put("status", "available").put("stock", "one").putNull("group");
        out.add(c);
      }
    }
    Path catalog = Files.createTempFile("catalog", ".json");
    Files.writeString(catalog, Repo.JSON.writeValueAsString(out));
    r.add("snagzo.catalog-path", catalog::toString);
    r.add("snagzo.database-url", () -> URL);
    r.add("snagzo.pii-key", () -> KEY);
    r.add("snagzo.pii-hash-key", () -> HASH_KEY);
    r.add("snagzo.razorpay-key-id", () -> "rzp_test_core");
    r.add("snagzo.razorpay-key-secret", () -> "secret");
    r.add("snagzo.razorpay-base-url", () -> "http://127.0.0.1:" + rzp.getAddress().getPort());
  }

  public static void migrate() throws Exception {
    try (Connection c = DriverManager.getConnection(URL); Statement s = c.createStatement()) {
      s.execute("drop schema public cascade; create schema public;");
      s.execute("do $$ begin if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; "
          + "if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $$");
      for (String m : List.of("001_init", "002_harden_holds", "003_reviews", "004_events", "005_pii", "006_fulfilment", "007_many_stock", "008_admin", "009_funnel", "010_drop_alerts")) {
        s.execute(Files.readString(Repo.path("supabase/migrations/" + m + ".sql")));
      }
    }
  }

  @AfterAll
  static void stop() {
    if (rzp != null) rzp.stop(0);
  }

  @Autowired CheckoutService checkout;
  @Autowired JdbcClient jdbc;

  @BeforeEach
  void clean() {
    jdbc.sql("truncate event_receipts, order_events, sold_pieces, piece_holds, referral_uses, referral_codes, orders cascade").update();
    rzpStatus.set(200);
  }

  static CheckoutService.Address addr(String pincode) {
    return new CheckoutService.Address("Asha Rao", "9876543210", "", "12, 4th Cross, Jayanagar", "", "Bengaluru", "Karnataka", pincode);
  }

  @Test
  void cashOnDeliveryOrderIsPlacedSealedAndSold() {
    var r = checkout.place(new CheckoutService.Command("SZTESTCOD0001", List.of("vec-top-0"), "", List.of(), "cod", addr("560041")));
    assertThat(r.ok()).isTrue();
    assertThat(r.next()).isEqualTo("done");
    var row = jdbc.sql("select status, phone, address::text, pii, phone_hash, total from orders where id = 'SZTESTCOD0001'").query().singleRow();
    assertThat(row.get("status")).isEqualTo("cod_placed");
    assertThat(row.get("phone")).isNull();
    assertThat(row.get("address")).isNull();
    assertThat((String) row.get("phone_hash")).hasSize(64);
    var cipher = PiiCipher.fromBase64(KEY, null);
    assertThat(cipher.open((String) row.get("pii"), "order:SZTESTCOD0001")).contains("\"name\":\"Asha Rao\"").contains("\"pincode\":\"560041\"");
    assertThat(jdbc.sql("select count(*) from sold_pieces where piece_id = 'vec-top-0'").query(Integer.class).single()).isEqualTo(1);
    assertThat(jdbc.sql("select count(*) from referral_codes").query(Integer.class).single()).isEqualTo(1);
    assertThat(jdbc.sql("select count(*) from order_events where order_id = 'SZTESTCOD0001'").query(Integer.class).single()).isGreaterThanOrEqualTo(1);
  }

  @Test
  void theSameCheckoutTwiceGivesTheFirstAnswer() {
    var first = checkout.place(new CheckoutService.Command("SZTESTAGAIN01", List.of("vec-top-0"), "", List.of(), "cod", addr("560041")));
    var again = checkout.place(new CheckoutService.Command("SZTESTAGAIN01", List.of("vec-top-0"), "", List.of(), "cod", addr("560041")));
    assertThat(first.ok()).isTrue();
    assertThat(again.ok()).isTrue();
    assertThat(again.orderId()).isEqualTo("SZTESTAGAIN01");
    assertThat(jdbc.sql("select count(*) from orders").query(Integer.class).single()).isEqualTo(1);
  }

  @Test
  void onlinePaymentGetsARazorpayOrderAndHoldsThePiece() {
    int before = rzpCalls.get();
    var r = checkout.place(new CheckoutService.Command("SZTESTPAY0001", List.of("vec-top-1"), "", List.of(), "prepaid", addr("560041")));
    assertThat(r.ok()).as(String.valueOf(r)).isTrue();
    assertThat(r.next()).isEqualTo("razorpay");
    assertThat(r.razorpay()).containsEntry("keyId", "rzp_test_core");
    assertThat(rzpCalls.get()).isEqualTo(before + 1);
    assertThat(jdbc.sql("select status from orders where id = 'SZTESTPAY0001'").query(String.class).single()).isEqualTo("pending_payment");
    assertThat(jdbc.sql("select count(*) from piece_holds where order_id = 'SZTESTPAY0001'").query(Integer.class).single()).isEqualTo(1);
    // a retry of the same checkout reuses the Razorpay order, it never makes a second one
    var again = checkout.place(new CheckoutService.Command("SZTESTPAY0001", List.of("vec-top-1"), "", List.of(), "prepaid", addr("560041")));
    assertThat(again.razorpay()).containsEntry("orderId", r.razorpay().get("orderId"));
    assertThat(rzpCalls.get()).isEqualTo(before + 1);
  }

  @Test
  void aPieceOnHoldForSomeoneElseIsRefused() {
    var a = checkout.place(new CheckoutService.Command("SZTESTRACE001", List.of("vec-top-1"), "", List.of(), "prepaid", addr("560041")));
    var b = checkout.place(new CheckoutService.Command("SZTESTRACE002", List.of("vec-top-1"), "", List.of(), "cod", addr("560041")));
    assertThat(a.ok()).isTrue();
    assertThat(b.ok()).isFalse();
    assertThat(b.status()).isEqualTo(409);
    assertThat(b.unavailable()).containsExactly("vec-top-1");
  }

  @Test
  void aFailedPaymentStartReleasesTheHold() {
    rzpStatus.set(500);
    var r = checkout.place(new CheckoutService.Command("SZTESTFAIL001", List.of("vec-top-0"), "", List.of(), "prepaid", addr("560041")));
    assertThat(r.ok()).isFalse();
    assertThat(r.status()).isEqualTo(502);
    assertThat(jdbc.sql("select count(*) from piece_holds").query(Integer.class).single()).isZero();
    assertThat(jdbc.sql("select count(*) from orders").query(Integer.class).single()).isZero();
  }

  @Test
  void outsideTheDeliveryAreaIsRefusedBeforeAnythingIsHeld() {
    var r = checkout.place(new CheckoutService.Command("SZTESTPIN0001", List.of("vec-top-0"), "", List.of(), "cod", addr("110001")));
    assertThat(r.status()).isEqualTo(400);
    assertThat(jdbc.sql("select count(*) from piece_holds").query(Integer.class).single()).isZero();
  }

  @Test
  void oneOpenCashOnDeliveryOrderPerPhone() {
    checkout.place(new CheckoutService.Command("SZTESTONE0001", List.of("vec-top-0"), "", List.of(), "cod", addr("560041")));
    var second = checkout.place(new CheckoutService.Command("SZTESTONE0002", List.of("vec-top-1"), "", List.of(), "cod", addr("560041")));
    assertThat(second.status()).isEqualTo(409);
    assertThat(second.error()).contains("cash-on-delivery order on the way");
  }

  static CheckoutService.Address buyer(int i) {
    return new CheckoutService.Address("Buyer " + i, "9" + String.format("%09d", 100000000 + i), "", "12, 4th Cross, Jayanagar", "", "Bengaluru", "Karnataka", "560041");
  }

  /**
   * The problem the store exists to get right: 64 buyers press Buy on the same one-of-a-kind piece at the same
   * moment, each on its own virtual thread. Exactly one order may win; everyone else gets a clean 409.
   * Writes the timings to target/race-results.txt so the README can quote measured numbers.
   */
  @Test
  void sixtyFourBuyersRaceForOnePieceAndExactlyOneWins() throws Exception {
    int buyers = 64;
    var start = new CountDownLatch(1);
    List<Long> ms = Collections.synchronizedList(new ArrayList<>());
    List<Future<CheckoutService.Result>> results = new ArrayList<>();
    long wall0;
    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
      for (int i = 0; i < buyers; i++) {
        int n = i;
        results.add(pool.submit(() -> {
          start.await();
          long t0 = System.nanoTime();
          try {
            return checkout.place(new CheckoutService.Command(String.format("SZRACE%07d", n), List.of("vec-top-0"), "", List.of(), "cod", buyer(n)));
          } finally {
            ms.add((System.nanoTime() - t0) / 1_000_000);
          }
        }));
      }
      wall0 = System.nanoTime();
      start.countDown();
    }
    long wallMs = (System.nanoTime() - wall0) / 1_000_000;
    int won = 0, refused = 0;
    for (var f : results) {
      var r = f.get();
      if (r.ok()) won++;
      else if (r.status() == 409) refused++;
    }
    assertThat(won).as("orders placed").isEqualTo(1);
    assertThat(refused).as("clean refusals").isEqualTo(buyers - 1);
    assertThat(jdbc.sql("select count(*) from sold_pieces where piece_id = 'vec-top-0'").query(Integer.class).single()).isEqualTo(1);
    assertThat(jdbc.sql("select count(*) from orders").query(Integer.class).single()).isEqualTo(1);
    assertThat(jdbc.sql("select count(*) from piece_holds").query(Integer.class).single()).isZero();

    List<Long> sorted = new ArrayList<>(ms);
    Collections.sort(sorted);
    long p50 = sorted.get(sorted.size() / 2), p95 = sorted.get((int) Math.ceil(sorted.size() * 0.95) - 1), max = sorted.getLast();
    String line = "race: %d buyers, 1 piece, %d won, %d refused (409), 0 oversold; p50 %d ms, p95 %d ms, max %d ms, wall %d ms (Hikari pool of 4)"
        .formatted(buyers, won, refused, p50, p95, max, wallMs);
    System.out.println(line);
    Files.writeString(Path.of("target", "race-results.txt"), line + System.lineSeparator());
  }
}
