package com.snagzo.ops.orders;

import com.snagzo.ops.events.OrderHistory;
import java.time.OffsetDateTime;
import java.util.List;

/** What the order screens receive. */
public final class OrderViews {

  private OrderViews() {}

  public record Item(String id, String brand, String title, String size, int price, List<String> fixJobs) {}

  public record ShipmentView(String courier, String trackingNumber, OffsetDateTime packedAt, String packedBy, OffsetDateTime shippedAt, OffsetDateTime deliveredAt) {
    static ShipmentView of(Shipment s) {
      return s == null ? null : new ShipmentView(s.getCourier(), s.getTrackingNumber(), s.getPackedAt(), s.getPackedBy(), s.getShippedAt(), s.getDeliveredAt());
    }
  }

  public record Summary(String id, OffsetDateTime createdAt, String status, String payment, int total, int pieces,
                        String customer, String city, String trackingNumber) {}

  public record Detail(String id, OffsetDateTime createdAt, String status, String payment, int total, List<Item> items,
                       ContactReader.Contact contact, ShipmentView shipment, List<String> nextActions, OrderHistory history) {}

  public record Page<T>(List<T> items, int page, int size, long total) {}
}
