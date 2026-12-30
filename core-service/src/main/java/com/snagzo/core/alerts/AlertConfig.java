package com.snagzo.core.alerts;

import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;

@Configuration
public class AlertConfig {
  @Bean
  @ConditionalOnExpression("!'${snagzo.database-url:}'.isBlank()")
  AlertStore alertStore(JdbcClient jdbc) {
    return new AlertStore(jdbc);
  }
}
