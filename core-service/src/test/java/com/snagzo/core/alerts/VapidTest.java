package com.snagzo.core.alerts;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import org.junit.jupiter.api.Test;

class VapidTest {
  static byte[] fixed(BigInteger v) {
    byte[] b = v.toByteArray();
    byte[] out = new byte[32];
    System.arraycopy(b, Math.max(0, b.length - 32), out, Math.max(0, 32 - b.length), Math.min(32, b.length));
    return out;
  }

  @Test
  void tokenVerifiesWithThePublicKeyAndNamesTheAudience() throws Exception {
    var g = KeyPairGenerator.getInstance("EC");
    g.initialize(new ECGenParameterSpec("secp256r1"));
    var kp = g.generateKeyPair();
    ECPublicKey pub = (ECPublicKey) kp.getPublic();
    byte[] raw = new byte[65];
    raw[0] = 4;
    System.arraycopy(fixed(pub.getW().getAffineX()), 0, raw, 1, 32);
    System.arraycopy(fixed(pub.getW().getAffineY()), 0, raw, 33, 32);
    var b64 = Base64.getUrlEncoder().withoutPadding();
    String pubB64 = b64.encodeToString(raw);
    String privB64 = b64.encodeToString(fixed(((ECPrivateKey) kp.getPrivate()).getS()));

    String header = new Vapid(pubB64, privB64).header("https://fcm.googleapis.com", "https://snagzo.example", 1_800_000_000L);
    assertThat(header).startsWith("vapid t=").endsWith(", k=" + pubB64);
    String token = header.substring("vapid t=".length(), header.indexOf(", k="));
    String[] parts = token.split("\\.");
    String claims = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
    assertThat(claims).contains("\"aud\":\"https://fcm.googleapis.com\"").contains("\"exp\":1800043200");
    Signature v = Signature.getInstance("SHA256withECDSAinP1363Format");
    v.initVerify(pub);
    v.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
    assertThat(v.verify(Base64.getUrlDecoder().decode(parts[2]))).isTrue();
  }

  @Test
  void onlyTheBrowsersPushServicesAreAllowed() {
    var p = new AlertProperties(null, null, null, null);
    assertThat(p.allowed("fcm.googleapis.com")).isTrue();
    assertThat(p.allowed("wns2-par02p.notify.windows.com")).isTrue();
    assertThat(p.allowed("web.push.apple.com")).isTrue();
    assertThat(p.allowed("evil.com")).isFalse();
    assertThat(p.allowed("fcm.googleapis.com.evil.com")).isFalse();
    assertThat(p.allowed("169.254.169.254")).isFalse();
    assertThat(p.allowed(null)).isFalse();
    assertThat(Arrays.asList("x")).isEqualTo(List.of("x"));
  }
}
