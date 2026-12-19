package com.snagzo.ops.orders;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.snagzo.ops.common.NotFoundException;
import com.snagzo.ops.events.OrderHistoryService;
import com.snagzo.ops.security.Actor;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reads for the orders board and the order page. */
@Service
@Transactional(readOnly = true)
public class OrderQueryService {

  /** The board's default columns: everything that still needs someone to act. */
  static final Set<OrderStatus> ACTIVE = Set.of(OrderStatus.PAID, OrderStatus.COD_PLACED, OrderStatus.PACKED, OrderStatus.SHIPPED, OrderStatus.NEEDS_REFUND);

  private final ShopOrderRepository orders;
  private final ShipmentRepository shipments;
  private final ContactReader contacts;
  private final OrderHistoryService history;
  private final ObjectMapper json;

  public OrderQueryService(ShopOrderRepository orders, ShipmentRepository shipments, ContactReader contacts, OrderHistoryService history, ObjectMapper json) {
    this.orders = orders;
    this.shipments = shipments;
    this.contacts = contacts;
    this.history = history;
    this.json = json;
  }

  public OrderViews.Page<OrderViews.Summary> list(String statusCsv, int page, int size) {
    Set<OrderStatus> statuses = statusCsv == null || statusCsv.isBlank()
        ? ACTIVE
        : Arrays.stream(statusCsv.split(",")).map(String::trim).map(OrderStatus::fromDb).collect(Collectors.toSet());
    var result = orders.findByStatusIn(statuses, PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100), Sort.by(Sort.Direction.ASC, "createdAt")));
    Map<String, Shipment> ships = shipments.findByOrderIdIn(result.getContent().stream().map(ShopOrder::getId).toList())
        .stream().collect(Collectors.toMap(Shipment::getOrderId, Function.identity()));
    List<OrderViews.Summary> items = result.getContent().stream().map(o -> {
      ContactReader.Contact c = contacts.read(o);
      Shipment s = ships.get(o.getId());
      return new OrderViews.Summary(o.getId(), o.getCreatedAt(), o.getStatus().db(), o.getPayment(), o.getTotal(), items(o).size(),
          c.firstName(), c.city(), s == null ? null : s.getTrackingNumber());
    }).toList();
    return new OrderViews.Page<>(items, result.getNumber(), result.getSize(), result.getTotalElements());
  }

  public OrderViews.Detail detail(String id) {
    ShopOrder o = orders.findFresh(id).orElseThrow(() -> new NotFoundException("No order " + id + "."));
    Actor actor = Actor.current();
    List<String> next = Arrays.stream(FulfilmentAction.values())
        .filter(a -> a.allowedFrom(o.getStatus()))
        .filter(a -> !a.ownerOnly() || actor.isOwner())
        .map(Enum::name)
        .toList();
    return new OrderViews.Detail(o.getId(), o.getCreatedAt(), o.getStatus().db(), o.getPayment(), o.getTotal(), items(o),
        contacts.read(o), OrderViews.ShipmentView.of(shipments.findById(id).orElse(null)), next, history.forOrder(id));
  }

  List<OrderViews.Item> items(ShopOrder o) {
    List<OrderViews.Item> out = new ArrayList<>();
    try {
      JsonNode arr = json.readTree(o.getItems());
      for (JsonNode n : arr) {
        List<String> jobs = new ArrayList<>();
        JsonNode fix = n.get("fix");
        if (fix != null && fix.has("jobs")) {
          fix.get("jobs").forEach(j -> jobs.add(j.asText()));
        }
        out.add(new OrderViews.Item(n.path("id").asText(), n.path("brand").asText(), n.path("title").asText(), n.path("size").asText(), n.path("price").asInt(), jobs));
      }
    } catch (Exception e) {
      // a malformed items column shows as no items rather than breaking the board
    }
    return out;
  }
}
