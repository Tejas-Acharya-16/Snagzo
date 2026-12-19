package com.snagzo.ops.events;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.snagzo.ops.support.PostgresIT;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class EventConsumerIT extends PostgresIT {

  @Autowired EventConsumer consumer;

  private void drain() {
    while (consumer.consumeBatch() > 0) {
      // keep reading until caught up
    }
  }

  @Test
  void buildsTheDailySalesReadModelFromTheEventLog() throws Exception {
    placeOrder("paid", "prepaid", 899);
    placeOrder("paid", "prepaid", 501);
    placeOrder("cod_placed", "cod", 1299);
    placeOrder("failed", "prepaid", 999);

    assertThat(consumer.lag()).isGreaterThan(0);
    drain();
    assertThat(consumer.lag()).isZero();

    var row = jdbc.sql("select sum(orders) o, sum(prepaid_revenue) p, sum(cod_revenue) c, sum(pieces) n from ops_daily_sales")
        .query((rs, i) -> new long[] {rs.getLong("o"), rs.getLong("p"), rs.getLong("c"), rs.getLong("n")}).single();
    assertThat(row).containsExactly(3, 1400, 1299, 3);

    mvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + ownerToken()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.last30.orders").value(3))
        .andExpect(jsonPath("$.last30.revenue").value(2699))
        .andExpect(jsonPath("$.queue.toPack").value(3))
        .andExpect(jsonPath("$.eventLag").value(0));
  }

  @Test
  void theDashboardCatchesUpOnItsOwnWhenTheSchedulerIsAsleep() throws Exception {
    placeOrder("paid", "prepaid", 700);
    placeOrder("cod_placed", "cod", 300);
    assertThat(consumer.lag()).isGreaterThan(0); // the scheduler is set to wait an hour in tests
    mvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + ownerToken()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.today.orders").value(2))
        .andExpect(jsonPath("$.eventLag").value(0));
  }

  @Test
  void neverCountsAnEventTwiceAcrossRestarts() {
    placeOrder("paid", "prepaid", 500);
    drain();
    long position = consumer.position();
    drain(); // a second instance, or a restart, starts from the committed position
    assertThat(consumer.position()).isEqualTo(position);
    assertThat(jdbc.sql("select sum(orders) from ops_daily_sales").query(Long.class).single()).isEqualTo(1);
  }

}
