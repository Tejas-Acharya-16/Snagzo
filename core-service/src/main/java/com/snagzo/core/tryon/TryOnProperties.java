package com.snagzo.core.tryon;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Photo try-on (the "See it on me" part of Fit Studio).
 *
 * @param url       the try-on Space's https address (Hugging Face ZeroGPU, owner's account); empty turns the feature off
 * @param secret    shared with the Space so only the Core can use it
 * @param hfToken   the owner's read token, so GPU time counts on his free quota
 * @param siteUrl   the storefront, where the piece's own photo is read from
 * @param dailyCap  try-ons a day for the whole shop (the free GPU quota is about 5 minutes a day)
 */
@ConfigurationProperties(prefix = "snagzo.tryon")
public record TryOnProperties(String url, String secret, String hfToken, String siteUrl, int dailyCap) {
  public TryOnProperties {
    if (dailyCap <= 0) dailyCap = 20;
    if (siteUrl == null || siteUrl.isBlank()) siteUrl = "https://snagzo.snagzoindia.workers.dev";
  }

  public boolean on() {
    return url != null && url.startsWith("https://") && secret != null && secret.length() >= 24;
  }
}
