package com.snagzo.ops.events;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.OffsetDateTime;

/** One row of order_events, as consumers see it. {@code data} holds payment, total, pieces and the previous status. */
public record OrderEventRecord(long id, String orderId, int seq, String type, String status, JsonNode data, OffsetDateTime createdAt) {

  public int total() {
    return data.path("total").asInt(0);
  }

  public int pieces() {
    JsonNode p = data.get("pieces");
    return p == null || !p.isArray() ? 0 : p.size();
  }

  public boolean prepaid() {
    return "prepaid".equals(data.path("payment").asText());
  }
}
