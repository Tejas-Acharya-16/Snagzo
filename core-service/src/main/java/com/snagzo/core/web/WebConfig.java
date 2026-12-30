package com.snagzo.core.web;

import com.github.benmanes.caffeine.cache.Caffeine;
import java.time.Clock;
import java.time.Duration;
import org.springframework.cache.CacheManager;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class WebConfig {

  @Bean
  Clock clock() {
    return Clock.systemUTC();
  }

  /** Fit answers repeat (many buyers share a height and weight); 10,000 entries for 30 minutes, with hit-rate metrics. */
  @Bean
  CacheManager cacheManager() {
    CaffeineCacheManager m = new CaffeineCacheManager("fit");
    m.setCaffeine(Caffeine.newBuilder().maximumSize(10_000).expireAfterWrite(Duration.ofMinutes(30)).recordStats());
    return m;
  }
}
