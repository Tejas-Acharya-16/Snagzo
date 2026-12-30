package com.snagzo.core.tryon;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.List;

/**
 * Calls the try-on Space through Gradio's HTTP API: POST /gradio_api/call/tryon gives an event id, and
 * GET /gradio_api/call/tryon/{id} streams the answer. Images go as base64 text, so the Space never saves a file.
 */
public class GradioBackend implements TryOnBackend {
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).followRedirects(HttpClient.Redirect.NEVER).build();
  private final TryOnProperties props;
  private final ObjectMapper mapper;

  public GradioBackend(TryOnProperties props, ObjectMapper mapper) {
    this.props = props;
    this.mapper = mapper;
  }

  @Override
  public byte[] run(byte[] person, byte[] garment, String category) throws Exception {
    var b64 = Base64.getEncoder();
    String body = mapper.writeValueAsString(java.util.Map.of("data", List.of(props.secret(), b64.encodeToString(person), b64.encodeToString(garment), category)));
    String base = props.url().replaceAll("/+$", "");
    HttpRequest.Builder start = HttpRequest.newBuilder(URI.create(base + "/gradio_api/call/tryon")).timeout(Duration.ofSeconds(30))
        .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body));
    if (props.hfToken() != null && !props.hfToken().isBlank()) start.header("Authorization", "Bearer " + props.hfToken());
    HttpResponse<String> started = http.send(start.build(), HttpResponse.BodyHandlers.ofString());
    if (started.statusCode() != 200) throw new IllegalStateException("try-on start " + started.statusCode());
    String eventId = mapper.readTree(started.body()).path("event_id").asText("");
    if (!eventId.matches("^[A-Za-z0-9_-]{4,80}$")) throw new IllegalStateException("try-on gave no event id");

    HttpRequest.Builder poll = HttpRequest.newBuilder(URI.create(base + "/gradio_api/call/tryon/" + eventId)).timeout(Duration.ofSeconds(120)).GET();
    if (props.hfToken() != null && !props.hfToken().isBlank()) poll.header("Authorization", "Bearer " + props.hfToken());
    HttpResponse<java.io.InputStream> stream = http.send(poll.build(), HttpResponse.BodyHandlers.ofInputStream());
    try (BufferedReader r = new BufferedReader(new InputStreamReader(stream.body(), StandardCharsets.UTF_8))) {
      String event = null;
      for (String line; (line = r.readLine()) != null; ) {
        if (line.startsWith("event:")) event = line.substring(6).trim();
        else if (line.startsWith("data:") && "complete".equals(event)) {
          JsonNode data = mapper.readTree(line.substring(5).trim());
          return Base64.getDecoder().decode(data.path(0).asText(""));
        } else if (line.startsWith("data:") && "error".equals(event)) {
          throw new IllegalStateException("try-on failed");
        }
      }
    }
    throw new IllegalStateException("try-on ended without a picture");
  }
}
