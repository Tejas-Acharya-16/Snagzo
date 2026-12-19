package com.snagzo.ops.events;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Reads the storefront's order_events table: the log the consumers follow and the history the order page shows. */
@Repository
public class EventLog {

  private final JdbcClient jdbc;
  private final ObjectMapper json;

  public EventLog(JdbcClient jdbc, ObjectMapper json) {
    this.jdbc = jdbc;
    this.json = json;
  }

  /**
   * Events after {@code offset}, oldest first. Only events at least {@code safetySeconds} old are returned: ids come
   * from a sequence, and a transaction that took a lower id can commit after a higher one, so reading right at the
   * head could skip it. Order transactions last milliseconds; the window is far longer than that.
   */
  public List<OrderEventRecord> after(long offset, int limit, int safetySeconds) {
    return jdbc.sql("""
            select id, order_id, seq, type, status, data::text as data, created_at
            from order_events
            where id > :offset and created_at <= now() - make_interval(secs => :safety)
            order by id
            limit :limit
            """)
        .param("offset", offset)
        .param("safety", safetySeconds)
        .param("limit", limit)
        .query((rs, i) -> new OrderEventRecord(rs.getLong("id"), rs.getString("order_id"), rs.getInt("seq"), rs.getString("type"),
            rs.getString("status"), parse(rs.getString("data")), rs.getObject("created_at", OffsetDateTime.class)))
        .list();
  }

  public long headId() {
    return jdbc.sql("select coalesce(max(id), 0) from order_events").query(Long.class).single();
  }

  /** The chain links of one order, with the jsonb text and epoch microseconds exactly as Postgres hashed them. */
  public List<Link> links(String orderId) {
    return jdbc.sql("""
            select seq, type, status, data::text as data_text, (extract(epoch from created_at) * 1000000)::bigint as micros,
                   created_at, prev_hash, hash
            from order_events where order_id = :id order by seq
            """)
        .param("id", orderId)
        .query((rs, i) -> new Link(new ChainHasher.Link(rs.getInt("seq"), rs.getString("type"), rs.getString("status"),
            rs.getString("data_text"), rs.getLong("micros"), rs.getString("prev_hash"), rs.getString("hash")),
            rs.getObject("created_at", OffsetDateTime.class)))
        .list();
  }

  public record Link(ChainHasher.Link link, OffsetDateTime at) {}

  private JsonNode parse(String s) {
    try {
      return json.readTree(s);
    } catch (Exception e) {
      return json.createObjectNode();
    }
  }
}
