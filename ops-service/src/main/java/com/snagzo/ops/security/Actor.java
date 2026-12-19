package com.snagzo.ops.security;

import java.util.UUID;
import org.springframework.security.core.context.SecurityContextHolder;

/** The signed-in user, as the rest of the code sees them. */
public record Actor(UUID id, String email, Role role) {

  public boolean isOwner() {
    return role == Role.OWNER;
  }

  public static Actor current() {
    var auth = SecurityContextHolder.getContext().getAuthentication();
    if (auth != null && auth.getPrincipal() instanceof Actor a) {
      return a;
    }
    throw new IllegalStateException("No signed-in user");
  }
}
