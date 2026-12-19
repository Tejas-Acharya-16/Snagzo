package com.snagzo.ops.orders;

import com.snagzo.ops.audit.AuditService;
import com.snagzo.ops.common.BadRequestException;
import com.snagzo.ops.common.ConflictException;
import com.snagzo.ops.common.NotFoundException;
import com.snagzo.ops.security.Actor;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Moves an order through packing, shipping and delivery.
 *
 * <p>The status change is a compare-and-set: {@code update orders set status = :to where id = :id and status = :from}.
 * If two people press "Ship" at once, Postgres runs the updates one after the other; the second re-checks the
 * WHERE clause against the committed row, matches nothing, and gets a clear "this order changed" answer instead
 * of shipping twice. The storefront's trigger turns each change into a chained order event in the same
 * transaction, so the history and the read models see it too.
 */
@Service
public class FulfilmentService {

  private final ShopOrderRepository orders;
  private final JdbcClient jdbc;
  private final AuditService audit;
  private final MeterRegistry meters;

  public FulfilmentService(ShopOrderRepository orders, JdbcClient jdbc, AuditService audit, MeterRegistry meters) {
    this.orders = orders;
    this.jdbc = jdbc;
    this.audit = audit;
    this.meters = meters;
  }

  public record ShipInfo(String courier, String trackingNumber) {}

  @Transactional
  public void apply(String orderId, FulfilmentAction action, ShipInfo ship, Actor actor) {
    if (action.ownerOnly() && !actor.isOwner()) {
      throw new AccessDeniedException("owner only");
    }
    ShopOrder order = orders.findById(orderId).orElseThrow(() -> new NotFoundException("No order " + orderId + "."));
    OrderStatus from = order.getStatus();
    OrderStatus to = action.next(from);
    if (action == FulfilmentAction.SHIP && (ship == null || blank(ship.courier()) || blank(ship.trackingNumber()))) {
      throw new BadRequestException("Add the courier and tracking number to mark this order shipped.");
    }

    int changed = jdbc.sql("update orders set status = :to where id = :id and status = :from")
        .param("to", to.db())
        .param("id", orderId)
        .param("from", from.db())
        .update();
    if (changed == 0) {
      throw new ConflictException("This order changed while you were looking at it. Reload and try again.");
    }

    switch (action) {
      case PACK -> jdbc.sql("""
              insert into ops_shipments (order_id, packed_at, packed_by, updated_at) values (:id, now(), :by, now())
              on conflict (order_id) do update set packed_at = excluded.packed_at, packed_by = excluded.packed_by, updated_at = now()
              """).param("id", orderId).param("by", actor.email()).update();
      case SHIP -> jdbc.sql("""
              insert into ops_shipments (order_id, courier, tracking_number, shipped_at, updated_at) values (:id, :c, :t, now(), now())
              on conflict (order_id) do update set courier = excluded.courier, tracking_number = excluded.tracking_number,
                shipped_at = excluded.shipped_at, updated_at = now()
              """).param("id", orderId).param("c", ship.courier().trim()).param("t", ship.trackingNumber().trim()).update();
      case DELIVER -> jdbc.sql("""
              insert into ops_shipments (order_id, delivered_at, updated_at) values (:id, now(), now())
              on conflict (order_id) do update set delivered_at = excluded.delivered_at, updated_at = now()
              """).param("id", orderId).update();
      case MARK_REFUNDED -> { /* the money moves in Razorpay; this only records that it was done */ }
    }

    Map<String, Object> detail = new LinkedHashMap<>();
    detail.put("from", from.db());
    detail.put("to", to.db());
    if (action == FulfilmentAction.SHIP) {
      detail.put("courier", ship.courier().trim());
    }
    audit.record(actor.email(), "order." + action.name().toLowerCase(), "order:" + orderId, detail);
    meters.counter("snagzo.fulfilment.actions", "action", action.name().toLowerCase()).increment();
  }

  private static boolean blank(String s) {
    return s == null || s.isBlank();
  }
}
