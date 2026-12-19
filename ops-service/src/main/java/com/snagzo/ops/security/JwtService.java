package com.snagzo.ops.security;

import com.snagzo.ops.common.OpsProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** Short-lived HS256 access tokens. The refresh side lives in {@link AuthService}. */
@Service
public class JwtService {

  private static final Logger log = LoggerFactory.getLogger(JwtService.class);
  static final String ISSUER = "snagzo-ops";

  private final SecretKey key;
  private final Duration ttl;
  private final Clock clock;

  public JwtService(OpsProperties props, Clock clock) {
    this.clock = clock;
    this.ttl = props.jwt().accessTtl();
    String secret = props.jwt().secret();
    byte[] bytes;
    if (secret == null || secret.isBlank()) {
      log.warn("OPS_JWT_SECRET not set: using a random key; everyone is signed out on restart");
      bytes = new byte[32];
      new SecureRandom().nextBytes(bytes);
    } else {
      bytes = Base64.getDecoder().decode(secret.trim());
    }
    if (bytes.length < 32) {
      throw new IllegalStateException("OPS_JWT_SECRET must be at least 32 bytes (base64)");
    }
    this.key = Keys.hmacShaKeyFor(bytes);
  }

  public record AccessClaims(UUID userId, String email, Role role) {}

  public Duration ttl() {
    return ttl;
  }

  public String issue(OpsUser user) {
    Instant now = clock.instant();
    return Jwts.builder()
        .issuer(ISSUER)
        .subject(user.getId().toString())
        .id(UUID.randomUUID().toString())
        .claim("email", user.getEmail())
        .claim("role", user.getRole().name())
        .issuedAt(Date.from(now))
        .expiration(Date.from(now.plus(ttl)))
        .signWith(key, Jwts.SIG.HS256)
        .compact();
  }

  /** Empty for anything that is not a valid, unexpired token signed by this service. */
  public Optional<AccessClaims> parse(String token) {
    try {
      Claims c = Jwts.parser()
          .verifyWith(key)
          .requireIssuer(ISSUER)
          .clock(() -> Date.from(clock.instant()))
          .build()
          .parseSignedClaims(token)
          .getPayload();
      return Optional.of(new AccessClaims(UUID.fromString(c.getSubject()), c.get("email", String.class), Role.valueOf(c.get("role", String.class))));
    } catch (JwtException | IllegalArgumentException e) {
      return Optional.empty();
    }
  }
}
