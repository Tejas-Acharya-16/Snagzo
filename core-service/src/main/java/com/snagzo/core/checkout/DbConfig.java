package com.snagzo.core.checkout;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import javax.sql.DataSource;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * The shop's Postgres (Supabase, through its connection pooler). A small pool: a free host has little memory, and the
 * pooler multiplexes connections anyway. Statement timeout 8 s, the same budget as the Worker's database calls.
 */
@Configuration
@ConditionalOnExpression("!'${snagzo.database-url:}'.isBlank()")
public class DbConfig {

  @Bean(destroyMethod = "close")
  DataSource dataSource(CheckoutProperties props) {
    HikariConfig c = new HikariConfig();
    c.setJdbcUrl(props.databaseUrl());
    if (props.databaseUser() != null && !props.databaseUser().isBlank()) c.setUsername(props.databaseUser());
    if (props.databasePassword() != null && !props.databasePassword().isBlank()) c.setPassword(props.databasePassword());
    c.setMaximumPoolSize(4);
    c.setMinimumIdle(0);
    c.setConnectionTimeout(5_000);
    c.setPoolName("shop");
    c.addDataSourceProperty("options", "-c statement_timeout=8000");
    c.addDataSourceProperty("prepareThreshold", "0"); // the Supabase transaction pooler does not keep prepared statements
    return new HikariDataSource(c);
  }

  @Bean
  JdbcClient jdbcClient(DataSource ds) {
    return JdbcClient.create(ds);
  }

  @Bean
  ShopStore shopStore(JdbcClient jdbc, CheckoutProperties props, com.fasterxml.jackson.databind.ObjectMapper mapper) {
    return new ShopStore(jdbc, props, mapper);
  }
}
