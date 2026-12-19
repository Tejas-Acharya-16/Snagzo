package com.snagzo.ops.events;

import java.util.List;
import org.springframework.stereotype.Service;

/** An order's timeline, checked link by link in Java (the same recipe as Postgres and the storefront). */
@Service
public class OrderHistoryService {

  private final EventLog log;

  public OrderHistoryService(EventLog log) {
    this.log = log;
  }

  public OrderHistory forOrder(String orderId) {
    List<EventLog.Link> rows = log.links(orderId);
    ChainHasher.Verdict v = ChainHasher.verify(orderId, rows.stream().map(EventLog.Link::link).toList());
    List<OrderHistory.Step> steps = rows.stream()
        .map(r -> new OrderHistory.Step(r.link().seq(), r.link().type(), r.link().status(), r.at(), r.link().hash().substring(0, 12)))
        .toList();
    return new OrderHistory(v.intact(), v.reason(), v.brokenAt(), steps);
  }
}
