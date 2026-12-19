package com.snagzo.ops.security;

import com.snagzo.ops.common.OpsProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates the owner account on first start, from OPS_OWNER_EMAIL and OPS_OWNER_PASSWORD_HASH (a BCrypt hash, so
 * the password itself is never in configuration). Does nothing once any user exists.
 */
@Component
public class UserBootstrap implements ApplicationRunner {

  private static final Logger log = LoggerFactory.getLogger(UserBootstrap.class);

  private final OpsUserRepository users;
  private final OpsProperties props;

  public UserBootstrap(OpsUserRepository users, OpsProperties props) {
    this.users = users;
    this.props = props;
  }

  @Override
  @Transactional
  public void run(ApplicationArguments args) {
    if (users.count() > 0) {
      return;
    }
    OpsProperties.Owner o = props.owner();
    if (o == null || o.email().isBlank() || o.passwordHash().isBlank()) {
      log.warn("No users yet and OPS_OWNER_EMAIL / OPS_OWNER_PASSWORD_HASH not set: nobody can sign in");
      return;
    }
    if (!o.passwordHash().startsWith("$2")) {
      throw new IllegalStateException("OPS_OWNER_PASSWORD_HASH must be a BCrypt hash, not a password");
    }
    users.save(new OpsUser(o.email(), o.name(), o.passwordHash(), Role.OWNER));
    log.info("Created the owner account");
  }
}
