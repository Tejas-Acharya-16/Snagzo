package com.snagzo.ops.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.EnumSet;
import java.util.Set;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.api.Test;

class FulfilmentActionTest {

  @Test
  void followsTheHappyPath() {
    assertThat(FulfilmentAction.PACK.next(OrderStatus.PAID)).isEqualTo(OrderStatus.PACKED);
    assertThat(FulfilmentAction.PACK.next(OrderStatus.COD_PLACED)).isEqualTo(OrderStatus.PACKED);
    assertThat(FulfilmentAction.SHIP.next(OrderStatus.PACKED)).isEqualTo(OrderStatus.SHIPPED);
    assertThat(FulfilmentAction.DELIVER.next(OrderStatus.SHIPPED)).isEqualTo(OrderStatus.DELIVERED);
    assertThat(FulfilmentAction.MARK_REFUNDED.next(OrderStatus.NEEDS_REFUND)).isEqualTo(OrderStatus.REFUNDED);
  }

  @ParameterizedTest
  @EnumSource(OrderStatus.class)
  void shipsOnlyPackedOrders(OrderStatus s) {
    if (s == OrderStatus.PACKED) {
      assertThat(FulfilmentAction.SHIP.allowedFrom(s)).isTrue();
    } else {
      assertThatThrownBy(() -> FulfilmentAction.SHIP.next(s)).isInstanceOf(IllegalTransitionException.class);
    }
  }

  @Test
  void neverPacksAnUnpaidFailedOrFinishedOrder() {
    Set<OrderStatus> packable = EnumSet.of(OrderStatus.PAID, OrderStatus.COD_PLACED);
    for (OrderStatus s : OrderStatus.values()) {
      assertThat(FulfilmentAction.PACK.allowedFrom(s)).as(s.db()).isEqualTo(packable.contains(s));
    }
  }

  @Test
  void onlyRefundsAreOwnerOnly() {
    assertThat(FulfilmentAction.MARK_REFUNDED.ownerOnly()).isTrue();
    assertThat(FulfilmentAction.PACK.ownerOnly()).isFalse();
    assertThat(FulfilmentAction.SHIP.ownerOnly()).isFalse();
  }

  @Test
  void explainsARefusalInPlainWords() {
    assertThatThrownBy(() -> FulfilmentAction.DELIVER.next(OrderStatus.PAID)).hasMessage("Cannot deliver an order that is paid");
  }

  @Test
  void readsAndWritesTheStorefrontsStatusText() {
    for (OrderStatus s : OrderStatus.values()) {
      assertThat(OrderStatus.fromDb(s.db())).isEqualTo(s);
    }
    assertThatThrownBy(() -> OrderStatus.fromDb("lost")).isInstanceOf(IllegalArgumentException.class);
  }
}
