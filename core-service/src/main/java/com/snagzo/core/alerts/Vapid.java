package com.snagzo.core.alerts;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.AlgorithmParameters;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPrivateKeySpec;
import java.util.Base64;

/**
 * VAPID (RFC 8292): a short ES256 token that tells a push service which server is sending. With an empty push body
 * there is nothing to encrypt; the service worker fetches what to show from the shop itself.
 * Plain JCA, no extra library.
 */
public final class Vapid {
  private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
  private static final Base64.Decoder B64D = Base64.getUrlDecoder();

  private final ECPrivateKey key;
  private final String publicKey;

  public Vapid(String publicB64, String privateB64) {
    this.publicKey = publicB64;
    try {
      AlgorithmParameters params = AlgorithmParameters.getInstance("EC");
      params.init(new ECGenParameterSpec("secp256r1"));
      ECParameterSpec spec = params.getParameterSpec(ECParameterSpec.class);
      this.key = (ECPrivateKey) KeyFactory.getInstance("EC").generatePrivate(new ECPrivateKeySpec(new BigInteger(1, B64D.decode(privateB64)), spec));
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException("bad VAPID private key", e);
    }
  }

  /** The Authorization header for a push to this endpoint's origin, valid for 12 hours. */
  public String header(String audience, String subject, long nowSeconds) {
    String head = B64.encodeToString("{\"typ\":\"JWT\",\"alg\":\"ES256\"}".getBytes(StandardCharsets.UTF_8));
    String claims = B64.encodeToString(("{\"aud\":\"" + audience + "\",\"exp\":" + (nowSeconds + 12 * 3600) + ",\"sub\":\"" + subject + "\"}")
        .getBytes(StandardCharsets.UTF_8));
    String signingInput = head + "." + claims;
    try {
      Signature s = Signature.getInstance("SHA256withECDSAinP1363Format");
      s.initSign(key);
      s.update(signingInput.getBytes(StandardCharsets.US_ASCII));
      return "vapid t=" + signingInput + "." + B64.encodeToString(s.sign()) + ", k=" + publicKey;
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }
}
