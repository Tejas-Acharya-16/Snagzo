package com.snagzo.core.checkout;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class CheckoutController {
  private final CheckoutService service;

  public CheckoutController(CheckoutService service) {
    this.service = service;
  }

  public record AddressIn(@NotNull @Size(min = 2, max = 60) String name, @NotNull @Pattern(regexp = "^[6-9]\\d{9}$") String phone,
                          @Size(max = 80) String email, @NotNull @Size(min = 5, max = 120) String line1, @Size(max = 120) String line2,
                          @NotNull @Size(min = 2, max = 60) String city, @NotNull @Size(min = 2, max = 60) String state,
                          @NotNull @Pattern(regexp = "^[1-9]\\d{5}$") String pincode) {}

  public record CheckoutIn(
      @NotNull @Pattern(regexp = "^SZ[A-Z0-9x]{8,20}$") String orderId,
      @NotEmpty @Size(max = 10) List<@Pattern(regexp = "^[a-z0-9-]{3,32}$") String> ids,
      @Size(max = 24) String code,
      @Size(max = 10) List<@Pattern(regexp = "^[a-z0-9-]{3,32}$") String> fixes,
      @NotNull @Pattern(regexp = "^(prepaid|cod)$") String payment,
      @NotNull @Valid AddressIn address) {}

  @JsonInclude(JsonInclude.Include.NON_NULL)
  public record CheckoutOut(Boolean ok, String orderId, String next, Map<String, Object> razorpay, String error, List<String> unavailable) {}

  @Operation(summary = "Place an order", description = "Only the storefront Worker calls this (signed). The Worker picks the order id "
      + "from the buyer's idempotency key, so a retry finds the same order.")
  @PostMapping("/checkout")
  public ResponseEntity<CheckoutOut> checkout(@Valid @RequestBody CheckoutIn in) {
    var a = in.address();
    var r = service.place(new CheckoutService.Command(in.orderId(), in.ids(), in.code() == null ? "" : in.code(), in.fixes(), in.payment(),
        new CheckoutService.Address(a.name().trim(), a.phone(), a.email() == null ? "" : a.email().trim(), a.line1().trim(),
            a.line2() == null ? "" : a.line2().trim(), a.city().trim(), a.state(), a.pincode())));
    if (r.ok()) return ResponseEntity.ok(new CheckoutOut(true, r.orderId(), r.next(), r.razorpay(), null, null));
    return ResponseEntity.status(r.status()).body(new CheckoutOut(null, null, null, null, r.error(), r.unavailable()));
  }

  @Operation(summary = "Is checkout ready", description = "The Worker asks this (fast) before sending an order, so a sleeping Core never costs a buyer an order.")
  @GetMapping("/ping")
  public Map<String, Object> ping() {
    return service.health();
  }
}
