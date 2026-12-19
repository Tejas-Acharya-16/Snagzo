package com.snagzo.ops.dashboard;

import com.snagzo.ops.events.EventConsumer;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Sales and queues. Owner only: packers do not see revenue. */
@RestController
@RequestMapping("/api/dashboard")
@PreAuthorize("hasRole('OWNER')")
public class DashboardController {

  private final DashboardService service;
  private final EventConsumer consumer;

  public DashboardController(DashboardService service, EventConsumer consumer) {
    this.service = service;
    this.consumer = consumer;
  }

  @GetMapping
  public DashboardService.Dashboard get() {
    consumer.catchUp(20); // outside any transaction: each batch commits with its offset
    return service.dashboard();
  }
}
