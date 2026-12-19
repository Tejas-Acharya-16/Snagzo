package com.snagzo.ops.orders;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShipmentRepository extends JpaRepository<Shipment, String> {
  List<Shipment> findByOrderIdIn(Collection<String> orderIds);
}
