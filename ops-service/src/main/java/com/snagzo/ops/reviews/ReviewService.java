package com.snagzo.ops.reviews;

import com.snagzo.ops.ai.AiGateway;
import com.snagzo.ops.audit.AuditService;
import com.snagzo.ops.common.BadRequestException;
import com.snagzo.ops.common.ConflictException;
import com.snagzo.ops.common.NotFoundException;
import com.snagzo.ops.security.Actor;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReviewService {

  private final ReviewRepository reviews;
  private final AuditService audit;
  private final AiGateway ai;

  public ReviewService(ReviewRepository reviews, AuditService audit, AiGateway ai) {
    this.reviews = reviews;
    this.audit = audit;
    this.ai = ai;
  }

  public record ReviewView(UUID id, String orderId, String piece, String name, int rating, String text, String status, OffsetDateTime createdAt, List<String> flags) {
    static ReviewView of(Review r) {
      return new ReviewView(r.getId(), r.getOrderId(), r.getPiece(), r.getName(), r.getRating(), r.getBody(), r.getStatus(), r.getCreatedAt(), ReviewRules.flags(r.getBody()));
    }
  }

  /** Rule flags plus, when AI is on, a second opinion. The AI never approves or rejects. */
  public record ReviewCheck(List<String> flags, Boolean aiLooksGenuine, List<String> aiConcerns, boolean aiAvailable) {}

  @Transactional(readOnly = true)
  public List<ReviewView> list(String status) {
    String s = status == null || status.isBlank() ? "pending" : status;
    if (!List.of("pending", "approved", "rejected").contains(s)) {
      throw new BadRequestException("Status must be pending, approved or rejected.");
    }
    return reviews.findTop100ByStatusOrderByCreatedAtAsc(s).stream().map(ReviewView::of).toList();
  }

  @Transactional
  public ReviewView decide(UUID id, boolean approve, Actor actor) {
    Review r = reviews.findById(id).orElseThrow(() -> new NotFoundException("No such review."));
    if (!"pending".equals(r.getStatus())) {
      throw new ConflictException("This review was already " + r.getStatus() + ".");
    }
    r.decide(approve);
    audit.record(actor.email(), approve ? "review.approved" : "review.rejected", "review:" + id, Map.of("order", r.getOrderId()));
    return ReviewView.of(r);
  }

  @Transactional(readOnly = true)
  public ReviewCheck check(UUID id) {
    Review r = reviews.findById(id).orElseThrow(() -> new NotFoundException("No such review."));
    List<String> flags = ReviewRules.flags(r.getBody());
    if (!ai.enabled()) {
      return new ReviewCheck(flags, null, List.of(), false);
    }
    return ai.reviewOpinion(r.getBody())
        .map(o -> new ReviewCheck(flags, o.looksGenuine(), o.concerns() == null ? List.of() : o.concerns(), true))
        .orElse(new ReviewCheck(flags, null, List.of(), false));
  }
}
