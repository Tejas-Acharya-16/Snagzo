package com.snagzo.ops.orders;

import java.util.Arrays;

/** Order statuses as stored in {@code orders.status} (see supabase/migrations/006_fulfilment.sql). */
public enum OrderStatus {
  PENDING_PAYMENT("pending_payment"),
  PAID("paid"),
  COD_PLACED("cod_placed"),
  FAILED("failed"),
  CANCELLED("cancelled"),
  NEEDS_REFUND("needs_refund"),
  PACKED("packed"),
  SHIPPED("shipped"),
  DELIVERED("delivered"),
  REFUNDED("refunded");

  private final String db;

  OrderStatus(String db) {
    this.db = db;
  }

  public String db() {
    return db;
  }

  public static OrderStatus fromDb(String value) {
    return Arrays.stream(values())
        .filter(s -> s.db.equals(value))
        .findFirst()
        .orElseThrow(() -> new IllegalArgumentException("Unknown order status: " + value));
  }

  /** Orders the shop has to act on: paid or cash on delivery placed, and not yet packed. */
  public boolean awaitingPacking() {
    return this == PAID || this == COD_PLACED;
  }
}
