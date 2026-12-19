package com.snagzo.ops.security;

import com.snagzo.ops.common.OpsProperties;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Login and refresh-token rotation.
 *
 * <ul>
 *   <li>Wrong email and wrong password give the same answer and take the same time (a dummy hash is checked).
 *   <li>Five wrong passwords lock the account for 15 minutes.
 *   <li>Each refresh replaces the refresh token. Presenting a token that was already used means it was copied,
 *       so the whole family is revoked and both copies stop working.
 * </ul>
 */
@Service
public class AuthService {


  private final OpsUserRepository users;
  private final RefreshTokenRepository tokens;
  private final PasswordEncoder encoder;
  private final JwtService jwt;
  private final Clock clock;
  private final Duration refreshTtl;
  private final SecureRandom random = new SecureRandom();
  /** BCrypt hash of a random string: checked when the email is unknown, so timing does not reveal accounts. */
  private final String dummyHash;

  public AuthService(OpsUserRepository users, RefreshTokenRepository tokens, PasswordEncoder encoder, JwtService jwt, Clock clock, OpsProperties props) {
    this.users = users;
    this.tokens = tokens;
    this.encoder = encoder;
    this.jwt = jwt;
    this.clock = clock;
    this.refreshTtl = props.jwt().refreshTtl();
    this.dummyHash = encoder.encode(UUID.randomUUID().toString());
  }

  public record Session(OpsUser user, String accessToken, String refreshToken, Duration accessTtl, Duration refreshTtl) {}

  public static class AuthFailure extends RuntimeException {
    public AuthFailure(String message) {
      super(message);
    }
  }

  @Transactional(noRollbackFor = AuthFailure.class)
  public Session login(String email, String password) {
    Instant now = clock.instant();
    OpsUser user = users.findByEmailIgnoreCase(email.trim()).orElse(null);
    if (user == null || !user.isActive()) {
      encoder.matches(password, dummyHash);
      throw new AuthFailure("Wrong email or password.");
    }
    if (user.lockedAt(now)) {
      throw new AuthFailure("Too many wrong tries. Try again in 15 minutes.");
    }
    if (!encoder.matches(password, user.getPasswordHash())) {
      user.recordFailure(now);
      throw new AuthFailure("Wrong email or password.");
    }
    user.recordSuccess();
    return newSession(user, UUID.randomUUID(), now);
  }

  @Transactional(noRollbackFor = AuthFailure.class)
  public Session refresh(String rawToken) {
    Instant now = clock.instant();
    RefreshToken t = tokens.findByTokenHash(sha256(rawToken)).orElseThrow(() -> new AuthFailure("Please sign in again."));
    if (t.getUsedAt() != null && t.getRevokedAt() == null) {
      // replay of a token that was already exchanged: treat both copies as stolen
      tokens.findByFamily(t.getFamily()).forEach(x -> x.revoke(now));
      throw new AuthFailure("Please sign in again.");
    }
    if (!t.usableAt(now)) {
      throw new AuthFailure("Please sign in again.");
    }
    OpsUser user = users.findById(t.getUserId()).filter(OpsUser::isActive).orElseThrow(() -> new AuthFailure("Please sign in again."));
    t.markUsed(now);
    return newSession(user, t.getFamily(), now);
  }

  @Transactional
  public void logout(String rawToken) {
    Instant now = clock.instant();
    tokens.findByTokenHash(sha256(rawToken)).ifPresent(t -> tokens.findByFamily(t.getFamily()).forEach(x -> x.revoke(now)));
  }

  /** The signed-in user, if still active; signed-out otherwise (a deactivated packer's token stops working here). */
  @Transactional(readOnly = true)
  public OpsUser activeUser(UUID id) {
    return users.findById(id).filter(OpsUser::isActive).orElseThrow(() -> new AuthFailure("Please sign in again."));
  }

  private Session newSession(OpsUser user, UUID family, Instant now) {
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    tokens.save(new RefreshToken(user.getId(), family, sha256(raw), now.plus(refreshTtl)));
    return new Session(user, jwt.issue(user), raw, jwt.ttl(), refreshTtl);
  }

  static String sha256(String s) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
