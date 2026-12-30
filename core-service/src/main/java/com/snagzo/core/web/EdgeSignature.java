package com.snagzo.core.web;

import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * The Worker signs each call: x-snagzo-edge: t=&lt;unix seconds&gt;,s=&lt;hex HMAC-SHA256&gt; over
 * "t\nMETHOD\n/path\nsha256hex(body)". Same function as src/lib/server/core.ts; contracts/vectors/edge.json pins it.
 */
public final class EdgeSignature {
  private EdgeSignature() {}

  public static String sign(String secret, long t, String method, String path, byte[] body) {
    try {
      String payload = t + "\n" + method.toUpperCase() + "\n" + path + "\n" + sha256Hex(body);
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
      return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException | InvalidKeyException e) {
      throw new IllegalStateException(e);
    }
  }

  public static String sha256Hex(byte[] body) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(body));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }

  /** Constant-time check of a header value against the request. */
  public static boolean verify(String secret, String header, String method, String path, byte[] body, long nowSeconds, long skewSeconds) {
    if (header == null) return false;
    long t = -1;
    String s = null;
    for (String part : header.split(",")) {
      String[] kv = part.trim().split("=", 2);
      if (kv.length != 2) continue;
      if (kv[0].equals("t")) {
        try { t = Long.parseLong(kv[1]); } catch (NumberFormatException e) { return false; }
      } else if (kv[0].equals("s")) s = kv[1];
    }
    if (t < 0 || s == null || Math.abs(nowSeconds - t) > skewSeconds) return false;
    byte[] want = sign(secret, t, method, path, body).getBytes(StandardCharsets.US_ASCII);
    return MessageDigest.isEqual(want, s.getBytes(StandardCharsets.US_ASCII));
  }
}
