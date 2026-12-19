package com.snagzo.ops.security;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OpsUserRepository extends JpaRepository<OpsUser, UUID> {
  Optional<OpsUser> findByEmailIgnoreCase(String email);

  List<OpsUser> findAllByOrderByCreatedAtAsc();
}
