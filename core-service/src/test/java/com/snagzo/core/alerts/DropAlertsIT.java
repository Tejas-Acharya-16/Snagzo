package com.snagzo.core.alerts;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.snagzo.core.Repo;
import com.snagzo.core.checkout.CheckoutIT;
import com.sun.net.httpserver.HttpServer;
import java.math.BigInteger;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** Friday alerts end to end: subscriptions in Postgres, matching by fit and size, a stub push service, gone browsers forgotten. */
@EnabledIfEnvironmentVariable(named = "SNAGZO_TEST_DATABASE_URL", matches = ".+")
@SpringBootTest
class DropAlertsIT {
  static HttpServer push;
  static final Map<String, Integer> replies = new ConcurrentHashMap<>();
  static final Map<String, String> auth = new ConcurrentHashMap<>();

  static byte[] fixed(BigInteger v) {
    byte[] b = v.toByteArray();
    byte[] out = new byte[32];
    System.arraycopy(b, Math.max(0, b.length - 32), out, Math.max(0, 32 - b.length), Math.min(32, b.length));
    return out;
  }

  @DynamicPropertySource
  static void props(DynamicPropertyRegistry r) throws Exception {
    CheckoutIT.migrate();
    push = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    push.createContext("/", ex -> {
      String id = ex.getRequestURI().getPath().substring(1);
      auth.put(id, String.valueOf(ex.getRequestHeaders().getFirst("Authorization")));
      int code = replies.getOrDefault(id, 201);
      ex.sendResponseHeaders(code, -1);
      ex.close();
    });
    push.start();
    var g = KeyPairGenerator.getInstance("EC");
    g.initialize(new ECGenParameterSpec("secp256r1"));
    var kp = g.generateKeyPair();
    ECPublicKey pub = (ECPublicKey) kp.getPublic();
    byte[] raw = new byte[65];
    raw[0] = 4;
    System.arraycopy(fixed(pub.getW().getAffineX()), 0, raw, 1, 32);
    System.arraycopy(fixed(pub.getW().getAffineY()), 0, raw, 33, 32);
    var b64 = Base64.getUrlEncoder().withoutPadding();
    // a new men's M piece and a new women's S piece, listed today
    ArrayNode pieces = (ArrayNode) Repo.read("contracts/vectors/fit-input.json").get("pieces");
    ArrayNode out = Repo.JSON.createArrayNode();
    String now = Instant.now().toString();
    for (var p : pieces) {
      String id = p.get("id").asText();
      if (id.equals("vec-top-0") || id.equals("smp-top-blush")) {
        ObjectNode c = (ObjectNode) p.deepCopy();
        c.put("sample", false).put("status", "available").put("addedAt", now).putNull("group");
        if (id.equals("vec-top-0")) c.put("size", "M").put("fit", "men"); else c.put("size", "S").put("fit", "women");
        out.add(c);
      }
    }
    Path catalog = Files.createTempFile("catalog", ".json");
    Files.writeString(catalog, Repo.JSON.writeValueAsString(out));
    r.add("snagzo.catalog-path", catalog::toString);
    r.add("snagzo.database-url", () -> System.getenv("SNAGZO_TEST_DATABASE_URL"));
    r.add("snagzo.alerts.vapid-public", () -> b64.encodeToString(raw));
    r.add("snagzo.alerts.vapid-private", () -> b64.encodeToString(fixed(((ECPrivateKey) kp.getPrivate()).getS())));
    r.add("snagzo.alerts.push-hosts", () -> "127.0.0.1");
  }

  @AfterAll
  static void stop() {
    if (push != null) push.stop(0);
  }

  @Autowired AlertService alerts;
  @Autowired JdbcClient jdbc;

  @BeforeEach
  void clean() {
    jdbc.sql("truncate drop_alerts").update();
    // the stub push service is plain http on this machine; production rows must be https (the table's check)
    jdbc.sql("alter table drop_alerts drop constraint if exists drop_alerts_endpoint_check").update();
    replies.clear();
    auth.clear();
  }

  String at(String id) {
    return "http://127.0.0.1:" + push.getAddress().getPort() + "/" + id;
  }

  void add(String id, String fit, List<String> sizes) {
    new AlertStore(jdbc).save(at(id), fit, sizes);
  }

  @Test
  void pushesOnlyToBrowsersWhoseSizesCameIn() {
    add("men-m", "men", List.of("M"));
    add("men-xl", "men", List.of("XL"));
    add("women-any", "women", List.of());
    add("anyone", "any", List.of());
    assertThat(alerts.sendDrop()).isEqualTo(3);
    assertThat(auth.keySet()).containsExactlyInAnyOrder("men-m", "women-any", "anyone");
    assertThat(auth.get("men-m")).startsWith("vapid t=");
    // once a week: a second run the same day sends nothing
    assertThat(alerts.sendDrop()).isZero();
  }

  @Test
  void forgetsBrowsersThePushServiceSaysAreGone() {
    add("gone", "any", List.of());
    replies.put("gone", 410);
    assertThat(alerts.sendDrop()).isZero();
    assertThat(jdbc.sql("select count(*) from drop_alerts").query(Integer.class).single()).isZero();
  }

  @Test
  void refusesAddressesThatAreNotPushServices() {
    assertThat(alerts.subscribe("https://evil.example/collect", "any", List.of())).isEqualTo(AlertService.Saved.BAD_ADDRESS);
    assertThat(alerts.subscribe("http://127.0.0.1:1/x", "any", List.of())).isEqualTo(AlertService.Saved.BAD_ADDRESS);
  }
}
