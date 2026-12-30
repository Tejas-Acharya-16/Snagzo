package com.snagzo.core;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Settings, all from the environment.
 *
 * @param catalogPath   products.json on disk; empty means the copy packed into the jar at build time
 * @param catalogUrl    optional URL to refresh the catalogue from (for example the raw file on GitHub), checked with ETag
 * @param rulesPath     commerce.json (offers, delivery, fixes) written by the storefront's `npm run contracts`; empty means the packed copy
 * @param edgeSecret    shared secret the Worker signs every request with; empty turns the check off (local runs only)
 * @param requireEdge   refuse to start without an edge secret (true in production)
 * @param ratePerMinute requests per minute per buyer address, per endpoint group
 * @param sellSamples   sample listings can be quoted (test mode only)
 */
@ConfigurationProperties(prefix = "snagzo")
public record CoreProperties(
    String catalogPath,
    String catalogUrl,
    String rulesPath,
    String edgeSecret,
    boolean requireEdge,
    int ratePerMinute,
    boolean sellSamples) {

  public CoreProperties {
    if (ratePerMinute <= 0) ratePerMinute = 60;
    if (requireEdge && (edgeSecret == null || edgeSecret.length() < 32)) {
      throw new IllegalStateException("SNAGZO_EDGE_SECRET must be set (32+ characters) when SNAGZO_REQUIRE_EDGE is true");
    }
  }
}
