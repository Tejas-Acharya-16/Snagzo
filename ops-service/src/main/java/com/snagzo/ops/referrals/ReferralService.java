package com.snagzo.ops.referrals;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.snagzo.ops.audit.AuditService;
import com.snagzo.ops.common.ConflictException;
import com.snagzo.ops.common.NotFoundException;
import com.snagzo.ops.common.PiiService;
import com.snagzo.ops.security.Actor;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Referral rewards still to send. The referrer gets a ₹150 coupon (storefront config: offers.referral.referrerReward) once their friend's order is delivered; this
 * lists who is due, with the referrer's number opened from its sealed copy (context {@code referral:<code>}).
 */
@Service
public class ReferralService {

  private final JdbcClient jdbc;
  private final PiiService pii;
  private final ObjectMapper json;
  private final AuditService audit;

  public ReferralService(JdbcClient jdbc, PiiService pii, ObjectMapper json, AuditService audit) {
    this.jdbc = jdbc;
    this.pii = pii;
    this.json = json;
    this.audit = audit;
  }

  public record Pending(String orderId, String code, String friendOrderStatus, String referrerPhone, boolean rewardDue, OffsetDateTime usedAt) {}

  @Transactional(readOnly = true)
  public List<Pending> pending() {
    return jdbc.sql("""
            select u.order_id, u.code, u.created_at, o.status, c.phone, c.phone_sealed
            from referral_uses u
            join orders o on o.id = u.order_id
            join referral_codes c on c.code = u.code
            where u.reward_sent = false
            order by u.created_at
            """)
        .query((rs, i) -> {
          String code = rs.getString("code");
          String status = rs.getString("status");
          return new Pending(rs.getString("order_id"), code, status, phone(code, rs.getString("phone"), rs.getString("phone_sealed")),
              "delivered".equals(status), rs.getObject("created_at", OffsetDateTime.class));
        })
        .list();
  }

  @Transactional
  public void markSent(String orderId, Actor actor) {
    String status = jdbc.sql("select o.status from referral_uses u join orders o on o.id = u.order_id where u.order_id = :id")
        .param("id", orderId).query(String.class).optional()
        .orElseThrow(() -> new NotFoundException("No referral for order " + orderId + "."));
    if (!"delivered".equals(status)) {
      throw new ConflictException("Send the reward after the friend's order is delivered.");
    }
    int n = jdbc.sql("update referral_uses set reward_sent = true where order_id = :id and reward_sent = false").param("id", orderId).update();
    if (n == 0) {
      throw new ConflictException("This reward was already marked as sent.");
    }
    audit.record(actor.email(), "referral.reward_sent", "order:" + orderId, Map.of());
  }

  private String phone(String code, String plain, String sealed) {
    if (sealed == null) {
      return plain == null ? "" : plain;
    }
    return pii.cipher().map(c -> {
      try {
        return json.readValue(c.open(sealed, "referral:" + code), String.class);
      } catch (Exception e) {
        return "(encrypted)";
      }
    }).orElse("(encrypted)");
  }
}
