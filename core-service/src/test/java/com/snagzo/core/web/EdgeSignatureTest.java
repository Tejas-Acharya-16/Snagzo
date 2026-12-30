package com.snagzo.core.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.snagzo.core.Repo;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class EdgeSignatureTest {

  @Test
  void signsLikeTheWorker() throws Exception {
    JsonNode v = Repo.read("contracts/vectors/edge.json");
    byte[] body = v.get("body").asText().getBytes(StandardCharsets.UTF_8);
    String sig = EdgeSignature.sign(v.get("secret").asText(), v.get("t").asLong(), "POST", v.get("path").asText(), body);
    assertThat(sig).isEqualTo(v.get("signature").asText());
    String header = "t=" + v.get("t").asLong() + ",s=" + sig;
    assertThat(EdgeSignature.verify(v.get("secret").asText(), header, "POST", "/api/v1/fit", body, v.get("t").asLong() + 30, 60)).isTrue();
  }

  @Test
  void refusesOldTamperedOrForeignSignatures() {
    byte[] body = "{}".getBytes(StandardCharsets.UTF_8);
    String secret = "s".repeat(40);
    String sig = EdgeSignature.sign(secret, 1000, "POST", "/api/v1/quote", body);
    assertThat(EdgeSignature.verify(secret, "t=1000,s=" + sig, "POST", "/api/v1/quote", body, 1100, 60)).as("too old").isFalse();
    assertThat(EdgeSignature.verify(secret, "t=1000,s=" + sig, "POST", "/api/v1/fit", body, 1000, 60)).as("other path").isFalse();
    assertThat(EdgeSignature.verify(secret, "t=1000,s=" + sig, "POST", "/api/v1/quote", "{\"a\":1}".getBytes(), 1000, 60)).as("other body").isFalse();
    assertThat(EdgeSignature.verify("x".repeat(40), "t=1000,s=" + sig, "POST", "/api/v1/quote", body, 1000, 60)).as("other secret").isFalse();
    assertThat(EdgeSignature.verify(secret, null, "POST", "/api/v1/quote", body, 1000, 60)).isFalse();
    assertThat(EdgeSignature.verify(secret, "t=abc,s=1", "POST", "/api/v1/quote", body, 1000, 60)).isFalse();
  }
}
