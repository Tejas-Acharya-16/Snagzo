package com.snagzo.ops.security;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** A refresh token, stored only as its SHA-256 hash. One family per login; every refresh replaces the token. */
@Entity
@Table(name = "ops_refresh_tokens")
public class RefreshToken {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(nullable = false)
  private UUID family;

  @Column(name = "token_hash", nullable = false, unique = true)
  private String tokenHash;

  @Column(name = "expires_at", nullable = false)
  private Instant expiresAt;

  @Column(name = "used_at")
  private Instant usedAt;

  @Column(name = "revoked_at")
  private Instant revokedAt;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt = Instant.now();

  protected RefreshToken() {}

  public RefreshToken(UUID userId, UUID family, String tokenHash, Instant expiresAt) {
    this.userId = userId;
    this.family = family;
    this.tokenHash = tokenHash;
    this.expiresAt = expiresAt;
  }

  public boolean usableAt(Instant now) {
    return usedAt == null && revokedAt == null && expiresAt.isAfter(now);
  }

  public void markUsed(Instant now) { usedAt = now; }
  public void revoke(Instant now) { if (revokedAt == null) { revokedAt = now; } }

  public UUID getUserId() { return userId; }
  public UUID getFamily() { return family; }
  public Instant getUsedAt() { return usedAt; }
  public Instant getRevokedAt() { return revokedAt; }
  public Instant getExpiresAt() { return expiresAt; }
}
