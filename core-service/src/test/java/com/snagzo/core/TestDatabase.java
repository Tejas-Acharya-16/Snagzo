package com.snagzo.core;

import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * The Postgres the database tests run against. SNAGZO_TEST_DATABASE_URL wins (CI's service container, or any local
 * Postgres 15+). Without it, the tests start a throwaway Postgres 16 in Docker with Testcontainers, so a plain
 * {@code mvn verify} runs everything on any machine with Docker. With neither, those tests are skipped, not failed.
 */
public final class TestDatabase {
  private TestDatabase() {}

  private static boolean tried;
  private static String url;

  public static synchronized String url() {
    if (tried) return url;
    tried = true;
    String env = System.getenv("SNAGZO_TEST_DATABASE_URL");
    if (env != null && !env.isBlank()) return url = env;
    try {
      if (!DockerClientFactory.instance().isDockerAvailable()) return null;
      @SuppressWarnings("resource") // stopped by Testcontainers when the test JVM exits
      var pg = new PostgreSQLContainer<>("postgres:16-alpine").withDatabaseName("snagzo_core_it");
      pg.start();
      String jdbc = pg.getJdbcUrl();
      url = jdbc + (jdbc.contains("?") ? "&" : "?") + "user=" + pg.getUsername() + "&password=" + pg.getPassword();
    } catch (RuntimeException | Error e) {
      url = null;
    }
    return url;
  }

  /** For {@code @EnabledIf("com.snagzo.core.TestDatabase#available")}. */
  public static boolean available() {
    return url() != null;
  }
}
