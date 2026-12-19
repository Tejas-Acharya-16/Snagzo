package com.snagzo.ops.referrals;

import com.snagzo.ops.security.Actor;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/referrals")
@PreAuthorize("hasRole('OWNER')")
public class ReferralController {

  private final ReferralService service;

  public ReferralController(ReferralService service) {
    this.service = service;
  }

  @GetMapping("/pending")
  public List<ReferralService.Pending> pending() {
    return service.pending();
  }

  @PostMapping("/{orderId}/reward-sent")
  public ResponseEntity<Void> markSent(@PathVariable String orderId) {
    service.markSent(orderId, Actor.current());
    return ResponseEntity.noContent().build();
  }
}
