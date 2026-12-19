package com.snagzo.ops.dashboard;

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

  public DashboardController(DashboardService service) {
    this.service = service;
  }

  @GetMapping
  public DashboardService.Dashboard get() {
    return service.dashboard();
  }
}
