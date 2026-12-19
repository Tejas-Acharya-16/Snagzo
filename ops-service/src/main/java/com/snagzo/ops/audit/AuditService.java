package com.snagzo.ops.audit;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** Who did what in the back office. Append-only; nothing in the service updates or deletes these rows. */
@Service
public class AuditService {

  private final JdbcClient jdbc;
  private final ObjectMapper json;

  public AuditService(JdbcClient jdbc, ObjectMapper json) {
    this.jdbc = jdbc;
    this.json = json;
  }

  public record Entry(OffsetDateTime at, String actor, String action, String target, String detail) {}

  public void record(String actor, String action, String target, Map<String, ?> detail) {
    String detailJson;
    try {
      detailJson = json.writeValueAsString(detail);
    } catch (JsonProcessingException e) {
      detailJson = "{}";
    }
    jdbc.sql("insert into ops_audit_log (actor, action, target, detail) values (:actor, :action, :target, cast(:detail as jsonb))")
        .param("actor", actor)
        .param("action", action)
        .param("target", target)
        .param("detail", detailJson)
        .update();
  }

  public List<Entry> forTarget(String target) {
    return jdbc.sql("select at, actor, action, target, detail::text as detail from ops_audit_log where target = :t order by at desc limit 50")
        .param("t", target)
        .query((rs, i) -> new Entry(rs.getObject("at", OffsetDateTime.class), rs.getString("actor"), rs.getString("action"), rs.getString("target"), rs.getString("detail")))
        .list();
  }
}
