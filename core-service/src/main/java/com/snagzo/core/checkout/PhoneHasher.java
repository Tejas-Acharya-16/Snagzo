package com.snagzo.core.checkout;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Base64;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * HMAC-SHA256 lookup value for a phone number, the same as {@code phoneHash()} in the storefront: the last ten
 * digits, prefixed with {@code phone:}. Equal numbers match however they were typed; without PII_HASH_KEY the
 * hash cannot be reversed or guessed by trying every number.
 */
public final class PhoneHasher {

  private final byte[] key;

  public PhoneHasher(byte[] key) {
    if (key == null || key.length != 32) {
      throw new IllegalArgumentException("PII_HASH_KEY must be 32 bytes");
    }
    this.key = key.clone();
  }

  public static PhoneHasher fromBase64(String b64) {
    return new PhoneHasher(Base64.getDecoder().decode(b64.trim()));
  }

  public static String normalise(String phone) {
    String digits = phone.replaceAll("\\D", "");
    return digits.length() > 10 ? digits.substring(digits.length() - 10) : digits;
  }

  public String hash(String phone) {
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(new SecretKeySpec(key, "HmacSHA256"));
      return HexFormat.of().formatHex(mac.doFinal(("phone:" + normalise(phone)).getBytes(StandardCharsets.UTF_8)));
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException("HmacSHA256 unavailable", e);
    }
  }
}
