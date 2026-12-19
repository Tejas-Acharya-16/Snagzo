package com.snagzo.ops.reviews;

import com.snagzo.ops.security.Actor;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Review approval. Approved reviews reach the site through `npm run reviews:pull` in the storefront, which only
 * takes reviews the owner approved here.
 */
@RestController
@RequestMapping("/api/reviews")
@PreAuthorize("hasRole('OWNER')")
public class ReviewController {

  private final ReviewService service;

  public ReviewController(ReviewService service) {
    this.service = service;
  }

  @GetMapping
  public List<ReviewService.ReviewView> list(@RequestParam(required = false) String status) {
    return service.list(status);
  }

  @GetMapping("/{id}/check")
  public ReviewService.ReviewCheck check(@PathVariable UUID id) {
    return service.check(id);
  }

  @PostMapping("/{id}/approve")
  public ReviewService.ReviewView approve(@PathVariable UUID id) {
    return service.decide(id, true, Actor.current());
  }

  @PostMapping("/{id}/reject")
  public ReviewService.ReviewView reject(@PathVariable UUID id) {
    return service.decide(id, false, Actor.current());
  }
}
