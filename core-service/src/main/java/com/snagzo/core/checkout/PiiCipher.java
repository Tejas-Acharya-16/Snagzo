package com.snagzo.core.checkout;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Opens and seals customer details with AES-256-GCM, byte-for-byte compatible with the storefront
 * ({@code src/lib/server/pii.ts}).
 *
 * <p>Format: {@code <keyId>.<base64url(iv | tag | ciphertext)>}, where keyId is the first 8 hex characters of
 * SHA-256(key) and the context (for example {@code order:SZ...}) is the GCM additional authenticated data. A
 * sealed value copied onto another order will not open, and a value sealed with the previous key still opens
 * after a key rotation. The format is pinned by {@code contracts/vectors/pii.json}, which both languages test.
 *
 * <p>Java's GCM output is {@code ciphertext | tag}; Node's layout puts the tag first, so the bytes are reordered.
 */
public final class PiiCipher {

  private static final int IV_BYTES = 12;
  private static final int TAG_BYTES = 16;
  private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
  private static final Base64.Decoder B64D = Base64.getUrlDecoder();

  private final byte[] current;
  private final byte[] previous;
  private final SecureRandom random = new SecureRandom();

  public PiiCipher(byte[] current, byte[] previous) {
    if (current == null || current.length != 32) {
      throw new IllegalArgumentException("PII_KEY must be 32 bytes");
    }
    if (previous != null && previous.length != 32) {
      throw new IllegalArgumentException("PII_KEY_PREVIOUS must be 32 bytes");
    }
    this.current = current.clone();
    this.previous = previous == null ? null : previous.clone();
  }

  /** Builds a cipher from base64 keys as they are stored in secrets; empty previous key means none. */
  public static PiiCipher fromBase64(String currentB64, String previousB64) {
    byte[] prev = previousB64 == null || previousB64.isBlank() ? null : Base64.getDecoder().decode(previousB64.trim());
    return new PiiCipher(Base64.getDecoder().decode(currentB64.trim()), prev);
  }

  /** The id written in front of every sealed value: first 8 hex characters of SHA-256(key). */
  public static String keyId(byte[] key) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(key)).substring(0, 8);
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }

  public String open(String sealed, String context) {
    int dot = sealed.indexOf('.');
    if (dot != 8) {
      throw new PiiException("Not a sealed value");
    }
    String id = sealed.substring(0, dot);
    byte[] key = keyFor(id).orElseThrow(() -> new PiiException("No key for this sealed value"));
    byte[] raw;
    try {
      raw = B64D.decode(sealed.substring(dot + 1));
    } catch (IllegalArgumentException e) {
      throw new PiiException("Sealed value is not base64url");
    }
    if (raw.length < IV_BYTES + TAG_BYTES) {
      throw new PiiException("Sealed value is too short");
    }
    byte[] iv = Arrays.copyOfRange(raw, 0, IV_BYTES);
    byte[] tag = Arrays.copyOfRange(raw, IV_BYTES, IV_BYTES + TAG_BYTES);
    byte[] ct = Arrays.copyOfRange(raw, IV_BYTES + TAG_BYTES, raw.length);
    try {
      Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
      c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(TAG_BYTES * 8, iv));
      c.updateAAD(context.getBytes(StandardCharsets.UTF_8));
      byte[] plain = c.doFinal(concat(ct, tag));
      return new String(plain, StandardCharsets.UTF_8);
    } catch (GeneralSecurityException e) {
      // wrong key, wrong context or tampered bytes: GCM refuses all three the same way
      throw new PiiException("Sealed value failed authentication");
    }
  }

  public String seal(String plaintext, String context) {
    byte[] iv = new byte[IV_BYTES];
    random.nextBytes(iv);
    return seal(plaintext, context, iv);
  }

  /** Seals with a given IV. Only the cross-language test vector uses a fixed IV; production uses {@link #seal(String, String)}. */
  public String seal(String plaintext, String context, byte[] iv) {
    if (iv.length != IV_BYTES) {
      throw new IllegalArgumentException("IV must be 12 bytes");
    }
    try {
      Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
      c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(current, "AES"), new GCMParameterSpec(TAG_BYTES * 8, iv));
      c.updateAAD(context.getBytes(StandardCharsets.UTF_8));
      byte[] out = c.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
      byte[] ct = Arrays.copyOfRange(out, 0, out.length - TAG_BYTES);
      byte[] tag = Arrays.copyOfRange(out, out.length - TAG_BYTES, out.length);
      return keyId(current) + "." + B64.encodeToString(concat(concat(iv, tag), ct));
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException("AES-GCM unavailable", e);
    }
  }

  private Optional<byte[]> keyFor(String id) {
    if (keyId(current).equals(id)) {
      return Optional.of(current);
    }
    if (previous != null && keyId(previous).equals(id)) {
      return Optional.of(previous);
    }
    return Optional.empty();
  }

  private static byte[] concat(byte[] a, byte[] b) {
    byte[] out = Arrays.copyOf(a, a.length + b.length);
    System.arraycopy(b, 0, out, a.length, b.length);
    return out;
  }
}
