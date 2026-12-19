package com.snagzo.ops.orders;

import java.util.Collection;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ShopOrderRepository extends JpaRepository<ShopOrder, String> {

  Page<ShopOrder> findByStatusIn(Collection<OrderStatus> statuses, Pageable pageable);

  long countByStatus(OrderStatus status);

  @Query("select o from ShopOrder o where o.id = :id")
  java.util.Optional<ShopOrder> findFresh(String id);
}
