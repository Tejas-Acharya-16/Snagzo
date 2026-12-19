package com.snagzo.ops.orders;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/** Stores {@link OrderStatus} as the lowercase text the storefront uses. */
@Converter(autoApply = true)
public class OrderStatusConverter implements AttributeConverter<OrderStatus, String> {

  @Override
  public String convertToDatabaseColumn(OrderStatus status) {
    return status == null ? null : status.db();
  }

  @Override
  public OrderStatus convertToEntityAttribute(String value) {
    return value == null ? null : OrderStatus.fromDb(value);
  }
}
