package com.snagzo.ops.security;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "ops_users")
public class OpsUser {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @Column(nullable = false, unique = true)
  private String email;

  @Column(name = "display_name", nullable = false)
  private String displayName;

  @Column(name = "password_hash", nullable = false)
  private String passwordHash;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private Role role;

  @Column(nullable = false)
  private boolean active = true;

  @Column(name = "failed_logins", nullable = false)
  private int failedLogins;

  @Column(name = "locked_until")
  private Instant lockedUntil;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt = Instant.now();

  protected OpsUser() {}

  public OpsUser(String email, String displayName, String passwordHash, Role role) {
    this.email = email.trim().toLowerCase();
    this.displayName = displayName;
    this.passwordHash = passwordHash;
    this.role = role;
  }

  public boolean lockedAt(Instant now) {
    return lockedUntil != null && lockedUntil.isAfter(now);
  }

  /** Five wrong passwords in a row lock the account for 15 minutes. */
  public void recordFailure(Instant now) {
    failedLogins++;
    if (failedLogins >= 5) {
      lockedUntil = now.plusSeconds(15 * 60);
      failedLogins = 0;
    }
  }

  public void recordSuccess() {
    failedLogins = 0;
    lockedUntil = null;
  }

  public void deactivate() {
    active = false;
  }

  public UUID getId() { return id; }
  public String getEmail() { return email; }
  public String getDisplayName() { return displayName; }
  public String getPasswordHash() { return passwordHash; }
  public Role getRole() { return role; }
  public boolean isActive() { return active; }
  public int getFailedLogins() { return failedLogins; }
  public Instant getLockedUntil() { return lockedUntil; }
}
