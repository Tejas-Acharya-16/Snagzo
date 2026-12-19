package com.snagzo.ops;

import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Snagzo back office. The storefront (Next.js on Cloudflare Workers) takes orders and payments; this service is
 * for the people who pack and ship them: fulfilment, verified order history, sales read models, reviews,
 * referral rewards and AI help with listings. It shares the storefront's Postgres (Supabase).
 */
@SpringBootApplication
@EnableScheduling
@ConfigurationPropertiesScan
public class OpsApplication {

  public static void main(String[] args) {
    SpringApplication.run(OpsApplication.class, args);
  }

  @Bean
  Clock clock() {
    return Clock.systemUTC();
  }
}
