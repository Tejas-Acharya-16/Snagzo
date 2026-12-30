package com.snagzo.core.checkout;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * What checkout needs, all secrets from the host's environment, never from the repository.
 * Without a database URL the Core still runs; checkout then answers 503 and the Worker places the order itself.
 */
@ConfigurationProperties(prefix = "snagzo")
public record CheckoutProperties(
    String databaseUrl,
    String databaseUser,
    String databasePassword,
    String piiKey,
    String piiHashKey,
    String piiKeyPrevious,
    String razorpayKeyId,
    String razorpayKeySecret) {

  public boolean databaseSet() {
    return databaseUrl != null && !databaseUrl.isBlank();
  }

  public boolean paymentsSet() {
    return razorpayKeyId != null && !razorpayKeyId.isBlank() && razorpayKeySecret != null && !razorpayKeySecret.isBlank();
  }

  public boolean piiSet() {
    return piiKey != null && !piiKey.isBlank() && piiHashKey != null && !piiHashKey.isBlank();
  }
}
