package com.snagzo.core.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.snagzo.core.Repo;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/**
 * The real app with a signing secret set, reading a copy of the live products.json in which size M of the Hoalen
 * overshirt is in stock, so the tests do not depend on what is on sale today. Every other piece keeps its status.
 */
@SpringBootTest(properties = {"snagzo.edge-secret=" + ApiTest.SECRET, "snagzo.require-edge=true", "snagzo.rate-per-minute=5"})
@AutoConfigureMockMvc
class ApiTest {
  static final String SECRET = "test-secret-for-the-api-test-0123456789";
  static final String FIT = "{\"pieceId\":\"hoalen-overshirt-blue-m\",\"heightCm\":175,\"weightKg\":70,\"shape\":\"male\",\"prefer\":\"regular\"}";

  static final String IN_STOCK = "hoalen-overshirt-blue-m";
  static final String SOLD = "hoalen-overshirt-blue-l";

  @DynamicPropertySource
  static void catalogue(DynamicPropertyRegistry r) throws IOException {
    ArrayNode list = (ArrayNode) Repo.read("src/data/products.json");
    for (var p : list) {
      ObjectNode o = (ObjectNode) p;
      if (o.get("id").asText().equals(IN_STOCK)) o.put("status", "available");
      if (o.get("id").asText().equals(SOLD)) o.put("status", "sold");
    }
    Path file = Files.createTempFile("snagzo-catalog", ".json");
    Repo.JSON.writeValue(file.toFile(), list);
    file.toFile().deleteOnExit();
    r.add("snagzo.catalog-path", file::toString);
  }

  @Autowired MockMvc mvc;

  static String sig(String path, String body) {
    long t = Instant.now().getEpochSecond();
    return "t=" + t + ",s=" + EdgeSignature.sign(SECRET, t, "POST", path, body.getBytes(StandardCharsets.UTF_8));
  }

  @Test
  void fitStudioAnswersForARealPiece() throws Exception {
    mvc.perform(post("/api/v1/fit").contentType(MediaType.APPLICATION_JSON).content(FIT)
            .header("x-snagzo-edge", sig("/api/v1/fit", FIT)).header("x-client-ip", "10.0.0.1").header("x-request-id", "test-request-0001"))
        .andExpect(status().isOk())
        .andExpect(header().string("x-request-id", "test-request-0001"))
        .andExpect(jsonPath("$.pieceId").value("hoalen-overshirt-blue-m"))
        .andExpect(jsonPath("$.sizes.length()").value(5))
        .andExpect(jsonPath("$.recommended").isNotEmpty())
        .andExpect(jsonPath("$.flaws[0].visibility").value("hidden"))
        .andExpect(jsonPath("$.allHidden").value(true));
  }

  @Test
  void refusesUnsignedCalls() throws Exception {
    mvc.perform(post("/api/v1/fit").contentType(MediaType.APPLICATION_JSON).content(FIT).header("x-client-ip", "10.0.0.2"))
        .andExpect(status().isUnauthorized());
  }

  @Test
  void validatesInput() throws Exception {
    String bad = "{\"pieceId\":\"hoalen-overshirt-blue-m\",\"heightCm\":20,\"weightKg\":70,\"shape\":\"male\"}";
    mvc.perform(post("/api/v1/fit").contentType(MediaType.APPLICATION_JSON).content(bad)
            .header("x-snagzo-edge", sig("/api/v1/fit", bad)).header("x-client-ip", "10.0.0.3"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.fields[0]").value("heightCm"));
  }

  @Test
  void unknownPieceIs404() throws Exception {
    String body = "{\"pieceId\":\"no-such-piece\",\"heightCm\":170,\"weightKg\":70,\"shape\":\"male\"}";
    mvc.perform(post("/api/v1/fit").contentType(MediaType.APPLICATION_JSON).content(body)
            .header("x-snagzo-edge", sig("/api/v1/fit", body)).header("x-client-ip", "10.0.0.4"))
        .andExpect(status().isNotFound());
  }

  @Test
  void quotesARealPieceAndRefusesSamples() throws Exception {
    String ok = "{\"ids\":[\"hoalen-overshirt-blue-m\"],\"payment\":\"cod\"}";
    mvc.perform(post("/api/v1/quote").contentType(MediaType.APPLICATION_JSON).content(ok)
            .header("x-snagzo-edge", sig("/api/v1/quote", ok)).header("x-client-ip", "10.0.0.5"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.quote.itemsTotal").value(799))
        .andExpect(jsonPath("$.quote.codFee").value(49))
        .andExpect(jsonPath("$.catalogVersion").isNotEmpty());
    String sold = "{\"ids\":[\"" + SOLD + "\"]}";
    mvc.perform(post("/api/v1/quote").contentType(MediaType.APPLICATION_JSON).content(sold)
            .header("x-snagzo-edge", sig("/api/v1/quote", sold)).header("x-client-ip", "10.0.0.5"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.unavailable[0]").value(SOLD));
    String sample = "{\"ids\":[\"smp-bomber-black\"]}";
    mvc.perform(post("/api/v1/quote").contentType(MediaType.APPLICATION_JSON).content(sample)
            .header("x-snagzo-edge", sig("/api/v1/quote", sample)).header("x-client-ip", "10.0.0.5"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.unavailable[0]").value("smp-bomber-black"));
  }

  @Test
  void rateLimitsPerBuyerAddress() throws Exception {
    for (int i = 0; i < 5; i++) {
      mvc.perform(post("/api/v1/fit").contentType(MediaType.APPLICATION_JSON).content(FIT)
          .header("x-snagzo-edge", sig("/api/v1/fit", FIT)).header("x-client-ip", "10.9.9.9")).andExpect(status().isOk());
    }
    mvc.perform(post("/api/v1/fit").contentType(MediaType.APPLICATION_JSON).content(FIT)
            .header("x-snagzo-edge", sig("/api/v1/fit", FIT)).header("x-client-ip", "10.9.9.9"))
        .andExpect(status().isTooManyRequests())
        .andExpect(header().exists("Retry-After"));
    // another buyer is not affected
    mvc.perform(post("/api/v1/fit").contentType(MediaType.APPLICATION_JSON).content(FIT)
        .header("x-snagzo-edge", sig("/api/v1/fit", FIT)).header("x-client-ip", "10.9.9.10")).andExpect(status().isOk());
  }
}
