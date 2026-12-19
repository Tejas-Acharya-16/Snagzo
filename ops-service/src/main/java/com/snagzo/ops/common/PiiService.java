package com.snagzo.ops.common;

import com.snagzo.ops.crypto.PhoneHasher;
import com.snagzo.ops.crypto.PiiCipher;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Holds the storefront's encryption keys. Without them the service still runs (orders written before encryption
 * still read fine), but sealed details show as "encrypted" instead of failing the page.
 */
@Service
public class PiiService {

  private static final Logger log = LoggerFactory.getLogger(PiiService.class);

  private final PiiCipher cipher;
  private final PhoneHasher hasher;

  public PiiService(OpsProperties props) {
    OpsProperties.Pii p = props.pii();
    if (p != null && !p.key().isBlank() && !p.hashKey().isBlank()) {
      this.cipher = PiiCipher.fromBase64(p.key(), p.previousKey());
      this.hasher = PhoneHasher.fromBase64(p.hashKey());
    } else {
      log.warn("PII_KEY / PII_HASH_KEY not set: encrypted customer details will not be readable");
      this.cipher = null;
      this.hasher = null;
    }
  }

  public boolean enabled() {
    return cipher != null;
  }

  public Optional<PiiCipher> cipher() {
    return Optional.ofNullable(cipher);
  }

  public Optional<PhoneHasher> hasher() {
    return Optional.ofNullable(hasher);
  }
}
