package com.snagzo.core.alerts;

import java.sql.Array;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;

/** The drop_alerts table (010_drop_alerts.sql). */
public class AlertStore {
  private final JdbcClient jdbc;

  public AlertStore(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  public record Alert(long id, String endpoint, String fit, List<String> sizes, Instant lastSentAt) {}

  /** One row per browser; asking again just changes what it wants. */
  public void save(String endpoint, String fit, List<String> sizes) {
    jdbc.sql("""
        insert into drop_alerts (endpoint, fit, sizes) values (:e, :f, cast(:s as text[]))
        on conflict (endpoint) do update set fit = excluded.fit, sizes = excluded.sizes""")
        .param("e", endpoint).param("f", fit).param("s", sizes.toArray(String[]::new)).update();
  }

  public int remove(String endpoint) {
    return jdbc.sql("delete from drop_alerts where endpoint = :e").param("e", endpoint).update();
  }

  public List<Alert> dueSince(Instant before) {
    return jdbc.sql("select id, endpoint, fit, sizes, last_sent_at from drop_alerts where last_sent_at is null or last_sent_at < :b order by id")
        .param("b", java.sql.Timestamp.from(before))
        .query((rs, i) -> {
          Array arr = rs.getArray("sizes");
          List<String> sizes = arr == null ? List.of() : Arrays.asList((String[]) arr.getArray());
          var ts = rs.getTimestamp("last_sent_at");
          return new Alert(rs.getLong("id"), rs.getString("endpoint"), rs.getString("fit"), List.copyOf(sizes), ts == null ? null : ts.toInstant());
        }).list();
  }

  public void sent(long id, Instant at) {
    jdbc.sql("update drop_alerts set last_sent_at = :t where id = :id").param("t", java.sql.Timestamp.from(at)).param("id", id).update();
  }

  public void forget(long id) {
    jdbc.sql("delete from drop_alerts where id = :id").param("id", id).update();
  }
}
