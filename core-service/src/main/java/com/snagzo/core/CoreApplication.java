package com.snagzo.core;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Snagzo Commerce Core. Sits behind the Cloudflare Worker (the storefront edge) and owns the business rules:
 * the catalogue, prices and quotes, and the Fit Studio engine. The Worker keeps a fallback for every call,
 * so a sleeping or slow Core never stops a buyer.
 */
@SpringBootApplication
@ConfigurationPropertiesScan
@EnableCaching
@EnableScheduling
public class CoreApplication {
  public static void main(String[] args) {
    SpringApplication.run(CoreApplication.class, args);
  }
}
