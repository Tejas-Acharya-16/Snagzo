package com.snagzo.ops.events;

import com.snagzo.ops.common.OpsProperties;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Follows the order_events log like a Kafka consumer group, with Postgres as the log.
 *
 * <ul>
 *   <li>The group's position is a row in ops_consumer_offsets. Each batch locks that row ({@code for update}), so
 *       only one instance consumes at a time, however many are running (one partition, one owner).
 *   <li>Events are applied to the read models and the new position is written in the same transaction: a crash
 *       either keeps both or neither, so no event is counted twice or skipped.
 *   <li>Lag (newest event id minus the group's position) is a Prometheus gauge.
 * </ul>
 */
@Component
public class EventConsumer {

  public static final String GROUP = "ops-read-models";
  private static final Logger log = LoggerFactory.getLogger(EventConsumer.class);

  private final JdbcClient jdbc;
  private final TransactionTemplate tx;
  private final EventLog eventLog;
  private final List<Projection> projections;
  private final OpsProperties.Events cfg;
  private final Counter processed;

  public EventConsumer(JdbcClient jdbc, TransactionTemplate tx, EventLog eventLog, List<Projection> projections, OpsProperties props, MeterRegistry meters) {
    this.jdbc = jdbc;
    this.tx = tx;
    this.eventLog = eventLog;
    this.projections = projections;
    this.cfg = props.events();
    this.processed = Counter.builder("snagzo.events.processed").tag("group", GROUP).register(meters);
    Gauge.builder("snagzo.events.lag", this, c -> c.lagOrZero()).tag("group", GROUP).register(meters);
  }

  @Scheduled(fixedDelayString = "${snagzo.events.poll-interval:PT5S}", initialDelayString = "${snagzo.events.initial-delay:PT15S}")
  public void poll() {
    try {
      int n;
      do {
        n = consumeBatch();
      } while (n == cfg.batchSize());
    } catch (RuntimeException e) {
      log.warn("event consumer batch failed, will retry: {}", e.getMessage());
    }
  }

  /** Applies one batch and moves the position. Returns how many events were applied. */
  public int consumeBatch() {
    Integer n = tx.execute(status -> {
      jdbc.sql("insert into ops_consumer_offsets (consumer) values (:g) on conflict do nothing").param("g", GROUP).update();
      long offset = jdbc.sql("select last_event_id from ops_consumer_offsets where consumer = :g for update")
          .param("g", GROUP).query(Long.class).single();
      List<OrderEventRecord> events = eventLog.after(offset, cfg.batchSize(), cfg.safetySeconds());
      for (OrderEventRecord e : events) {
        for (Projection p : projections) {
          p.apply(e);
        }
      }
      if (!events.isEmpty()) {
        jdbc.sql("update ops_consumer_offsets set last_event_id = :last, updated_at = now() where consumer = :g")
            .param("last", events.get(events.size() - 1).id()).param("g", GROUP).update();
      }
      return events.size();
    });
    int count = n == null ? 0 : n;
    processed.increment(count);
    return count;
  }

  /**
   * Reads until caught up or {@code maxBatches} batches are applied. Called when the owner opens the dashboard, so
   * the numbers are current even on hosts that pause the background scheduler (Cloud Run scales to zero and only
   * gives CPU while a request runs). Concurrent calls queue on the offset row; nothing is applied twice.
   */
  public int catchUp(int maxBatches) {
    int total = 0;
    try {
      for (int i = 0; i < maxBatches; i++) {
        int n = consumeBatch();
        total += n;
        if (n < cfg.batchSize()) {
          break;
        }
      }
    } catch (RuntimeException e) {
      log.warn("catch-up stopped early, the scheduler will continue: {}", e.getMessage());
    }
    return total;
  }

  public long position() {
    return jdbc.sql("select coalesce((select last_event_id from ops_consumer_offsets where consumer = :g), 0)")
        .param("g", GROUP).query(Long.class).single();
  }

  public long lag() {
    return Math.max(0, eventLog.headId() - position());
  }

  private double lagOrZero() {
    try {
      return lag();
    } catch (RuntimeException e) {
      return 0;
    }
  }
}
