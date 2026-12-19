package com.snagzo.ops.contracts;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.snagzo.ops.catalog.PricingRules;
import com.snagzo.ops.crypto.PhoneHasher;
import com.snagzo.ops.crypto.PiiCipher;
import com.snagzo.ops.crypto.PiiException;
import com.snagzo.ops.events.ChainHasher;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.HexFormat;
import org.junit.jupiter.api.Test;

/**
 * The same vector files the storefront's TypeScript tests check (contracts/vectors, written by `npm run contracts`).
 * If either side changes a rule, one of the two test suites fails.
 */
class ContractVectorsTest {

  private static final ObjectMapper JSON = new ObjectMapper();

  private static JsonNode vector(String name) throws Exception {
    return JSON.readTree(Files.readString(Path.of("../contracts/vectors/" + name + ".json")));
  }

  @Test
  void opensAndSealsCustomerDetailsExactlyLikeTheStorefront() throws Exception {
    JsonNode v = vector("pii");
    PiiCipher cipher = PiiCipher.fromBase64(v.get("key").asText(), null);
    String sealed = v.get("sealed").asText();
    String context = v.get("context").asText();

    assertThat(cipher.open(sealed, context)).isEqualTo(v.get("plaintext").asText());
    assertThat(cipher.seal(v.get("plaintext").asText(), context, HexFormat.of().parseHex(v.get("ivHex").asText()))).isEqualTo(sealed);
    assertThat(PhoneHasher.fromBase64(v.get("hashKey").asText()).hash(v.get("phone").asText())).isEqualTo(v.get("phoneHash").asText());
  }

  @Test
  void refusesAnotherOrdersContextTamperingAndUnknownKeys() throws Exception {
    JsonNode v = vector("pii");
    PiiCipher cipher = PiiCipher.fromBase64(v.get("key").asText(), null);
    String sealed = v.get("sealed").asText();
    assertThatThrownBy(() -> cipher.open(sealed, "order:SOMEONE-ELSE")).isInstanceOf(PiiException.class);

    byte[] raw = Base64.getUrlDecoder().decode(sealed.substring(9));
    raw[30] ^= 1;
    String tampered = sealed.substring(0, 9) + Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
    assertThatThrownBy(() -> cipher.open(tampered, v.get("context").asText())).isInstanceOf(PiiException.class);

    PiiCipher other = new PiiCipher(new byte[32], null);
    assertThatThrownBy(() -> other.open(sealed, v.get("context").asText())).hasMessageContaining("No key");
  }

  @Test
  void stillOpensOldValuesAfterAKeyRotation() throws Exception {
    JsonNode v = vector("pii");
    byte[] fresh = new byte[32];
    fresh[0] = 1;
    PiiCipher rotated = new PiiCipher(fresh, Base64.getDecoder().decode(v.get("key").asText()));
    assertThat(rotated.open(v.get("sealed").asText(), v.get("context").asText())).isEqualTo(v.get("plaintext").asText());
  }

  @Test
  void hashesOrderEventsExactlyLikePostgresAndTheStorefront() throws Exception {
    JsonNode v = vector("chain");
    String h = ChainHasher.hash(v.get("prev").asText(), v.get("orderId").asText(), v.get("seq").asInt(), v.get("type").asText(),
        v.get("status").asText(), v.get("dataText").asText(), Long.parseLong(v.get("epochMicros").asText()));
    assertThat(h).isEqualTo(v.get("hash").asText());
  }

  @Test
  void pricesEveryCaseExactlyLikeTheStorefront() throws Exception {
    JsonNode v = vector("pricing");
    for (JsonNode c : v.get("cases")) {
      int mrp = c.get("mrp").asInt();
      int off = c.get("off").asInt();
      assertThat(PricingRules.priceFor(mrp, off)).as("%d at %d%%", mrp, off).isEqualTo(c.get("price").asInt());
      assertThat(PricingRules.offShown(mrp, c.get("price").asInt())).isEqualTo(c.get("offShown").asInt());
    }
    for (PricingRules.Grade g : PricingRules.Grade.values()) {
      JsonNode range = v.get("grades").get(g.name().toLowerCase());
      assertThat(g.min).isEqualTo(range.get("min").asInt());
      assertThat(g.max).isEqualTo(range.get("max").asInt());
    }
  }
}
