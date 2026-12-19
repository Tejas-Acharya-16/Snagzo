package com.snagzo.ops.orders;

import java.util.Set;

/**
 * The fulfilment state machine. Each action names the statuses it may start from and the status it leads to;
 * everything else is refused. The database change itself is a compare-and-set on the expected status
 * (see {@link FulfilmentService}), so the machine also protects against two people acting at once.
 *
 * <pre>
 *   paid / cod_placed --PACK--> packed --SHIP--> shipped --DELIVER--> delivered
 *   needs_refund --MARK_REFUNDED--> refunded        (owner only)
 * </pre>
 */
public enum FulfilmentAction {
  PACK(Set.of(OrderStatus.PAID, OrderStatus.COD_PLACED), OrderStatus.PACKED, false),
  SHIP(Set.of(OrderStatus.PACKED), OrderStatus.SHIPPED, false),
  DELIVER(Set.of(OrderStatus.SHIPPED), OrderStatus.DELIVERED, false),
  MARK_REFUNDED(Set.of(OrderStatus.NEEDS_REFUND), OrderStatus.REFUNDED, true);

  private final Set<OrderStatus> from;
  private final OrderStatus to;
  private final boolean ownerOnly;

  FulfilmentAction(Set<OrderStatus> from, OrderStatus to, boolean ownerOnly) {
    this.from = from;
    this.to = to;
    this.ownerOnly = ownerOnly;
  }

  public OrderStatus target() {
    return to;
  }

  public boolean ownerOnly() {
    return ownerOnly;
  }

  public boolean allowedFrom(OrderStatus status) {
    return from.contains(status);
  }

  /** The status this action leads to from {@code current}, or an exception naming why not. */
  public OrderStatus next(OrderStatus current) {
    if (!allowedFrom(current)) {
      throw new IllegalTransitionException(this, current);
    }
    return to;
  }
}
