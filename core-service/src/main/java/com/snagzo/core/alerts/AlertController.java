package com.snagzo.core.alerts;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/alerts")
public class AlertController {
  private final AlertService service;

  public AlertController(AlertService service) {
    this.service = service;
  }

  public record AlertIn(@NotNull @Size(max = 600) @Pattern(regexp = "^https://.+") String endpoint,
                        @Pattern(regexp = "^(men|women|any)$") String fit,
                        @Size(max = 12) List<@Pattern(regexp = "^[A-Za-z0-9]{1,6}$") String> sizes) {}

  public record EndpointIn(@NotNull @Size(max = 600) String endpoint) {}

  @Operation(summary = "Turn on Friday drop alerts for a browser", description = "Only the browser's push address and the sizes asked for are kept.")
  @PostMapping
  public ResponseEntity<Map<String, Object>> subscribe(@Valid @RequestBody AlertIn in) {
    return switch (service.subscribe(in.endpoint(), in.fit() == null ? "any" : in.fit(), in.sizes() == null ? List.of() : in.sizes())) {
      case OK -> ResponseEntity.ok(Map.of("ok", true));
      case BAD_ADDRESS -> ResponseEntity.badRequest().body(Map.of("error", "This browser's push address is not one we can use."));
      case NOT_READY -> ResponseEntity.status(503).body(Map.of("error", "Drop alerts are not set up yet."));
    };
  }

  @Operation(summary = "Turn alerts off for a browser")
  @PostMapping("/remove")
  public Map<String, Object> remove(@Valid @RequestBody EndpointIn in) {
    return Map.of("ok", true, "removed", service.unsubscribe(in.endpoint()));
  }
}
