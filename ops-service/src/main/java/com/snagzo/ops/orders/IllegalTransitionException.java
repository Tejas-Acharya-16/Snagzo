package com.snagzo.ops.orders;

import com.snagzo.ops.common.ConflictException;

/** An action that the order's current status does not allow, for example shipping an order that is not packed. */
public class IllegalTransitionException extends ConflictException {
  public IllegalTransitionException(FulfilmentAction action, OrderStatus current) {
    super("Cannot " + action.name().toLowerCase().replace('_', ' ') + " an order that is " + current.db().replace('_', ' '));
  }
}
