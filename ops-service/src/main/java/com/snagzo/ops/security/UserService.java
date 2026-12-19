package com.snagzo.ops.security;

import com.snagzo.ops.audit.AuditService;
import com.snagzo.ops.common.ConflictException;
import com.snagzo.ops.common.NotFoundException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

  private final OpsUserRepository users;
  private final PasswordEncoder encoder;
  private final AuditService audit;

  public UserService(OpsUserRepository users, PasswordEncoder encoder, AuditService audit) {
    this.users = users;
    this.encoder = encoder;
    this.audit = audit;
  }

  public List<AuthController.UserView> list() {
    return users.findAllByOrderByCreatedAtAsc().stream().map(AuthController.UserView::of).toList();
  }

  @Transactional
  public AuthController.UserView create(UserController.NewUser n) {
    if (users.findByEmailIgnoreCase(n.email()).isPresent()) {
      throw new ConflictException("An account with this email already exists.");
    }
    OpsUser u = users.save(new OpsUser(n.email(), n.name(), encoder.encode(n.password()), n.role()));
    audit.record(Actor.current().email(), "user.created", "user:" + u.getId(), Map.of("role", n.role().name()));
    return AuthController.UserView.of(u);
  }

  @Transactional
  public AuthController.UserView deactivate(UUID id) {
    OpsUser u = users.findById(id).orElseThrow(() -> new NotFoundException("No such account."));
    u.deactivate();
    audit.record(Actor.current().email(), "user.deactivated", "user:" + id, Map.of());
    return AuthController.UserView.of(u);
  }
}
