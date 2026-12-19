package com.snagzo.ops.events;

import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Builds ops_daily_sales (CQRS read model): orders, revenue by payment method, pieces, and fulfilment counts per
 * day in India time. The dashboard reads this table instead of scanning every order.
 */
@Component
public class DailySalesProjection implements Projection {

  static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");

  private final JdbcClient jdbc;

  public DailySalesProjection(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  @Override
  public void apply(OrderEventRecord e) {
    LocalDate day = e.createdAt().atZoneSameInstant(INDIA).toLocalDate();
    switch (e.type()) {
      case "order.paid" -> add(day, 1, e.total(), 0, e.pieces(), 0, 0, 0, 0);
      case "order.cod_placed" -> add(day, 1, 0, e.total(), e.pieces(), 0, 0, 0, 0);
      case "order.packed" -> add(day, 0, 0, 0, 0, 1, 0, 0, 0);
      case "order.shipped" -> add(day, 0, 0, 0, 0, 0, 1, 0, 0);
      case "order.delivered" -> add(day, 0, 0, 0, 0, 0, 0, 1, 0);
      case "order.needs_refund" -> add(day, 0, 0, 0, 0, 0, 0, 0, 1);
      default -> { /* created, failed, cancelled, refunded: nothing to count */ }
    }
  }

  private void add(LocalDate day, int orders, long prepaid, long cod, int pieces, int packed, int shipped, int delivered, int refunds) {
    jdbc.sql("""
            insert into ops_daily_sales (day, orders, prepaid_revenue, cod_revenue, pieces, packed, shipped, delivered, refunds)
            values (:day, :orders, :prepaid, :cod, :pieces, :packed, :shipped, :delivered, :refunds)
            on conflict (day) do update set
              orders = ops_daily_sales.orders + excluded.orders,
              prepaid_revenue = ops_daily_sales.prepaid_revenue + excluded.prepaid_revenue,
              cod_revenue = ops_daily_sales.cod_revenue + excluded.cod_revenue,
              pieces = ops_daily_sales.pieces + excluded.pieces,
              packed = ops_daily_sales.packed + excluded.packed,
              shipped = ops_daily_sales.shipped + excluded.shipped,
              delivered = ops_daily_sales.delivered + excluded.delivered,
              refunds = ops_daily_sales.refunds + excluded.refunds
            """)
        .param("day", day)
        .param("orders", orders)
        .param("prepaid", prepaid)
        .param("cod", cod)
        .param("pieces", pieces)
        .param("packed", packed)
        .param("shipped", shipped)
        .param("delivered", delivered)
        .param("refunds", refunds)
        .update();
  }
}
