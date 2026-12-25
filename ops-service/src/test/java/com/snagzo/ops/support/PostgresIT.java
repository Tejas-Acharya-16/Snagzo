package com.snagzo.ops.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.snagzo.ops.crypto.PhoneHasher;
import com.snagzo.ops.crypto.PiiCipher;
import com.snagzo.ops.security.LoginRateLimiter;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Base for integration tests: one real Postgres 16 for the whole run, with the storefront's own migrations
 * (supabase/migrations 001 to 006) applied first, exactly as production has them. Flyway then adds the ops_* tables
 * on top, the same way it does against Supabase.
 */
@SpringBootTest
@AutoConfigureMockMvc
public abstract class PostgresIT {

  public static final String OWNER_EMAIL = "owner@snagzo.test";
  public static final String OWNER_PASSWORD = "correct horse battery staple";
  static final String PII_KEY = "BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=";
  static final String HASH_KEY = "CQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQk=";
  static final List<String> STOREFRONT_MIGRATIONS = List.of(
      "001_init.sql", "002_harden_holds.sql", "003_reviews.sql", "004_events.sql", "005_pii.sql", "006_fulfilment.sql", "007_many_stock.sql");

  static final PostgreSQLContainer<?> PG = new PostgreSQLContainer<>("postgres:16-alpine");

  static {
    PG.start();
    applyStorefrontSchema();
  }

  @Autowired protected MockMvc mvc;
  @Autowired protected JdbcClient jdbc;
  @Autowired protected ObjectMapper json;
  @Autowired private LoginRateLimiter limiter;

  protected final PiiCipher cipher = PiiCipher.fromBase64(PII_KEY, null);
  protected final PhoneHasher hasher = PhoneHasher.fromBase64(HASH_KEY);

  @DynamicPropertySource
  static void properties(DynamicPropertyRegistry r) {
    r.add("spring.datasource.url", PG::getJdbcUrl);
    r.add("spring.datasource.username", PG::getUsername);
    r.add("spring.datasource.password", PG::getPassword);
    r.add("management.server.port", () -> "-1");
    r.add("snagzo.cookie-secure", () -> "false");
    r.add("snagzo.jwt.secret", () -> Base64.getEncoder().encodeToString("integration-test-secret-0123456789".getBytes()));
    r.add("snagzo.owner.email", () -> OWNER_EMAIL);
    r.add("snagzo.owner.password-hash", () -> new BCryptPasswordEncoder(4).encode(OWNER_PASSWORD));
    r.add("snagzo.pii.key", () -> PII_KEY);
    r.add("snagzo.pii.hash-key", () -> HASH_KEY);
    // The consumer is driven by the tests, not by the clock.
    r.add("snagzo.events.poll-interval", () -> "PT1H");
    r.add("snagzo.events.initial-delay", () -> "PT1H");
    r.add("snagzo.events.safety-seconds", () -> "0");
  }

  private static void applyStorefrontSchema() {
    try (Connection c = DriverManager.getConnection(PG.getJdbcUrl(), PG.getUsername(), PG.getPassword());
         Statement s = c.createStatement()) {
      // Supabase has these roles already; a plain Postgres does not.
      s.execute("create role anon nologin; create role authenticated nologin;");
      for (String m : STOREFRONT_MIGRATIONS) {
        s.execute(Files.readString(Path.of("../supabase/migrations/" + m)));
      }
    } catch (Exception e) {
      throw new IllegalStateException("could not apply the storefront migrations", e);
    }
  }

  @BeforeEach
  void cleanDatabase() {
    jdbc.sql("""
        truncate ops_shipments, ops_audit_log, ops_daily_sales, ops_refresh_tokens, ops_consumer_offsets,
                 reviews, referral_uses, referral_codes, event_receipts, order_events, idempotency_keys,
                 sold_pieces, piece_holds, orders cascade
        """).update();
    jdbc.sql("delete from ops_users where email <> :owner").param("owner", OWNER_EMAIL).update();
    jdbc.sql("update ops_users set failed_logins = 0, locked_until = null, active = true").update();
    limiter.reset();
  }

  /** Signs in and returns the access token. */
  protected String login(String email, String password) throws Exception {
    String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(new Credentials(email, password))))
        .andExpect(status().isOk())
        .andReturn().getResponse().getContentAsString();
    return json.readTree(body).get("accessToken").asText();
  }

  protected String ownerToken() throws Exception {
    return login(OWNER_EMAIL, OWNER_PASSWORD);
  }

  protected String packerToken() throws Exception {
    String email = "packer-" + UUID.randomUUID().toString().substring(0, 8) + "@snagzo.test";
    String password = "packing all day long";
    mvc.perform(post("/api/users").header("Authorization", "Bearer " + ownerToken()).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(new NewUser(email, "Ravi", password, "PACKER"))))
        .andExpect(status().isCreated());
    return login(email, password);
  }

  /**
   * Places an order the way the storefront does: inserted as pending payment with sealed contact details, then
   * moved to its status, so the trigger writes the same events production would.
   */
  protected String placeOrder(String status, String payment, int total) {
    String id = "SZ" + UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase();
    String contact = """
        {"name":"Asha Rao","phone":"9876543210","email":"","line1":"12, 4th Cross, Jayanagar","line2":"","city":"Bengaluru","state":"Karnataka","pincode":"560041"}""";
    String items = """
        [{"id":"lev-511-%s","brand":"Levi's","title":"511 slim jeans","size":"32","price":%d,"fixJobs":[]}]""".formatted(id, total);
    jdbc.sql("""
            insert into orders (id, status, payment, items, quote, pii, phone_hash, total)
            values (:id, 'pending_payment', :payment, cast(:items as jsonb), '{}'::jsonb, :pii, :hash, :total)
            """)
        .param("id", id).param("payment", payment).param("items", items)
        .param("pii", cipher.seal(contact, "order:" + id)).param("hash", hasher.hash("9876543210")).param("total", total)
        .update();
    if (!"pending_payment".equals(status)) {
      jdbc.sql("update orders set status = :s where id = :id").param("s", status).param("id", id).update();
    }
    return id;
  }

  protected JsonNode read(String body) throws Exception {
    return json.readTree(body);
  }

  record Credentials(String email, String password) {}

  record NewUser(String email, String name, String password, String role) {}
}
