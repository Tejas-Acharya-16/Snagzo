package com.snagzo.ops.reviews;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.DynamicUpdate;

/** A buyer's review from the storefront (table reviews). The back office only changes its status. */
@Entity
@DynamicUpdate
@Table(name = "reviews")
public class Review {

  @Id
  private UUID id;

  @Column(name = "order_id")
  private String orderId;

  @Column(name = "piece_id")
  private String pieceId;

  private String piece;

  private String name;

  private Integer rating;

  @Column(name = "text")
  private String body;

  private String status;

  @Column(name = "created_at")
  private OffsetDateTime createdAt;

  protected Review() {}

  public void decide(boolean approve) {
    this.status = approve ? "approved" : "rejected";
  }

  public UUID getId() { return id; }
  public String getOrderId() { return orderId; }
  public String getPieceId() { return pieceId; }
  public String getPiece() { return piece; }
  public String getName() { return name; }
  public int getRating() { return rating == null ? 0 : rating; }
  public String getBody() { return body; }
  public String getStatus() { return status; }
  public OffsetDateTime getCreatedAt() { return createdAt; }
}
