package com.snagzo.ops.orders;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import org.hibernate.annotations.Immutable;

/** Packing and shipping details for one order (table ops_shipments, owned by this service). Written by SQL upserts. */
@Entity
@Immutable
@Table(name = "ops_shipments")
public class Shipment {

  @Id
  @Column(name = "order_id")
  private String orderId;

  private String courier;

  @Column(name = "tracking_number")
  private String trackingNumber;

  @Column(name = "packed_at")
  private OffsetDateTime packedAt;

  @Column(name = "packed_by")
  private String packedBy;

  @Column(name = "shipped_at")
  private OffsetDateTime shippedAt;

  @Column(name = "delivered_at")
  private OffsetDateTime deliveredAt;

  protected Shipment() {}

  public String getOrderId() { return orderId; }
  public String getCourier() { return courier; }
  public String getTrackingNumber() { return trackingNumber; }
  public OffsetDateTime getPackedAt() { return packedAt; }
  public String getPackedBy() { return packedBy; }
  public OffsetDateTime getShippedAt() { return shippedAt; }
  public OffsetDateTime getDeliveredAt() { return deliveredAt; }
}
