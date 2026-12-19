package com.snagzo.ops.orders;

import com.snagzo.ops.security.Actor;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Orders board and fulfilment. Owners and packers both use it; refunds are owner-only (checked in the service). */
@RestController
@RequestMapping("/api/orders")
public class OrderController {

  private final OrderQueryService queries;
  private final FulfilmentService fulfilment;

  public OrderController(OrderQueryService queries, FulfilmentService fulfilment) {
    this.queries = queries;
    this.fulfilment = fulfilment;
  }

  @GetMapping
  public OrderViews.Page<OrderViews.Summary> list(@RequestParam(required = false) String status,
                                                  @RequestParam(defaultValue = "0") int page,
                                                  @RequestParam(defaultValue = "50") int size) {
    return queries.list(status, page, size);
  }

  @GetMapping("/{id}")
  public OrderViews.Detail detail(@PathVariable @Pattern(regexp = "^[A-Za-z0-9]{1,32}$") String id) {
    return queries.detail(id);
  }

  public record ActionRequest(@NotNull FulfilmentAction action,
                              @Size(min = 2, max = 40) String courier,
                              @Size(min = 4, max = 40) @Pattern(regexp = "^[A-Za-z0-9-]*$", message = "Letters, digits and dashes only") String trackingNumber) {}

  @PostMapping("/{id}/actions")
  public OrderViews.Detail act(@PathVariable @Pattern(regexp = "^[A-Za-z0-9]{1,32}$") String id, @Valid @RequestBody ActionRequest body) {
    fulfilment.apply(id, body.action(), new FulfilmentService.ShipInfo(body.courier(), body.trackingNumber()), Actor.current());
    return queries.detail(id); // read again in a fresh transaction, so the answer shows the committed change
  }
}
