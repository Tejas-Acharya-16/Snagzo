package com.snagzo.ops.common;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** Settings under {@code snagzo.*}. Secrets come from environment variables, never from files in the repo. */
@ConfigurationProperties("snagzo")
public record OpsProperties(Jwt jwt, Owner owner, Pii pii, Events events, @DefaultValue("true") boolean cookieSecure) {

  /** HS256 secret (base64, 32+ bytes) and token lifetimes. */
  public record Jwt(@DefaultValue("") String secret, @DefaultValue("PT15M") Duration accessTtl, @DefaultValue("P7D") Duration refreshTtl) {}

  /** First owner account, created once when the users table is empty. The password arrives as a BCrypt hash. */
  public record Owner(@DefaultValue("") String email, @DefaultValue("") String passwordHash, @DefaultValue("Owner") String name) {}

  /** The storefront's encryption keys (same secrets as on Cloudflare). */
  public record Pii(@DefaultValue("") String key, @DefaultValue("") String hashKey, @DefaultValue("") String previousKey) {}

  /** Order-event consumer: how often to poll, batch size, and how old an event must be before it is read. */
  public record Events(@DefaultValue("PT5S") Duration pollInterval, @DefaultValue("100") int batchSize, @DefaultValue("10") int safetySeconds) {}
}
