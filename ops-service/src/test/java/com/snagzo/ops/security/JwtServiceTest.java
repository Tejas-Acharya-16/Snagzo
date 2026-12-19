package com.snagzo.ops.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.snagzo.ops.common.OpsProperties;
import java.lang.reflect.Field;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class JwtServiceTest {

  private static final String SECRET = Base64.getEncoder().encodeToString("0123456789abcdef0123456789abcdef".getBytes());
  private static final Instant T0 = Instant.parse("2026-12-20T10:00:00Z");

  private static JwtService service(String secret, Instant now) {
    OpsProperties props = new OpsProperties(new OpsProperties.Jwt(secret, Duration.ofMinutes(15), Duration.ofDays(7)), null, null, null, true);
    return new JwtService(props, Clock.fixed(now, ZoneOffset.UTC));
  }

  private static OpsUser user(Role role) throws Exception {
    OpsUser u = new OpsUser("Owner@Snagzo.in", "Owner", "$2a$04$x", role);
    Field id = OpsUser.class.getDeclaredField("id");
    id.setAccessible(true);
    id.set(u, UUID.randomUUID());
    return u;
  }

  @Test
  void issuesATokenThatParsesBackToTheSameUserAndRole() throws Exception {
    OpsUser u = user(Role.PACKER);
    String token = service(SECRET, T0).issue(u);
    var claims = service(SECRET, T0.plusSeconds(60)).parse(token).orElseThrow();
    assertThat(claims.userId()).isEqualTo(u.getId());
    assertThat(claims.email()).isEqualTo("owner@snagzo.in");
    assertThat(claims.role()).isEqualTo(Role.PACKER);
  }

  @Test
  void refusesExpiredTamperedAndForeignTokens() throws Exception {
    String token = service(SECRET, T0).issue(user(Role.OWNER));
    assertThat(service(SECRET, T0.plus(Duration.ofMinutes(16))).parse(token)).isEmpty();

    String[] parts = token.split("\\.");
    String forgedPayload = Base64.getUrlEncoder().withoutPadding().encodeToString(
        new String(Base64.getUrlDecoder().decode(parts[1])).replace("OWNER", "PACKER").getBytes());
    assertThat(service(SECRET, T0).parse(parts[0] + "." + forgedPayload + "." + parts[2])).isEmpty();

    String other = Base64.getEncoder().encodeToString("ffffffffffffffffffffffffffffffff".getBytes());
    assertThat(service(other, T0).parse(token)).isEmpty();
    assertThat(service(SECRET, T0).parse("not-a-token")).isEmpty();
  }

  @Test
  void rejectsASecretShorterThan32Bytes() {
    String shortSecret = Base64.getEncoder().encodeToString("short".getBytes());
    org.assertj.core.api.Assertions.assertThatThrownBy(() -> service(shortSecret, T0)).hasMessageContaining("32 bytes");
  }
}
