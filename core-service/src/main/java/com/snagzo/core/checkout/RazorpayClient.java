package com.snagzo.core.checkout;

import com.fasterxml.jackson.databind.JsonNode;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Creates the Razorpay order a buyer pays into. Never retried: a second POST would create a second Razorpay order.
 * The base URL is a setting only so tests can point it at a stub; production always uses api.razorpay.com.
 */
@Component
public class RazorpayClient {
  private final CheckoutProperties props;
  private final RestClient http;

  public RazorpayClient(CheckoutProperties props, org.springframework.core.env.Environment env) {
    this.props = props;
    var factory = new JdkClientHttpRequestFactory(java.net.http.HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
    factory.setReadTimeout(Duration.ofSeconds(10));
    this.http = RestClient.builder().baseUrl(env.getProperty("snagzo.razorpay-base-url", "https://api.razorpay.com")).requestFactory(factory).build();
  }

  public record RzpOrder(String id, int amount) {}

  public RzpOrder createOrder(int amountRupees, String receipt, Map<String, String> notes) {
    if (!props.paymentsSet()) throw new IllegalStateException("Razorpay keys are not set");
    String basic = Base64.getEncoder().encodeToString((props.razorpayKeyId() + ":" + props.razorpayKeySecret()).getBytes(StandardCharsets.UTF_8));
    JsonNode res = http.post().uri("/v1/orders").contentType(MediaType.APPLICATION_JSON).header("Authorization", "Basic " + basic)
        .body(Map.of("amount", amountRupees * 100, "currency", "INR", "receipt", receipt.length() > 40 ? receipt.substring(0, 40) : receipt, "notes", notes))
        .retrieve().body(JsonNode.class);
    if (res == null || !res.path("id").isTextual() || !res.path("amount").isInt()) throw new IllegalStateException("Razorpay returned an unexpected order");
    return new RzpOrder(res.get("id").asText(), res.get("amount").asInt());
  }

  public String publicKeyId() {
    return props.razorpayKeyId();
  }
}
