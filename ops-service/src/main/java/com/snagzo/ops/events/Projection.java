package com.snagzo.ops.events;

/**
 * A read model fed by order events. {@link #apply} runs inside the consumer's transaction, together with the
 * offset update, so each event changes a read model exactly once even if the service crashes mid-batch.
 */
public interface Projection {
  void apply(OrderEventRecord event);
}
