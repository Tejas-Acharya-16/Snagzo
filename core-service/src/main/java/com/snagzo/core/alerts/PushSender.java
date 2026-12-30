package com.snagzo.core.alerts;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/** Sends one empty web push. Returns the push service's status: 201 sent, 404/410 the browser is gone. */
public class PushSender {
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
  private final Vapid vapid;
  private final AlertProperties props;

  public PushSender(Vapid vapid, AlertProperties props) {
    this.vapid = vapid;
    this.props = props;
  }

  public int send(String endpoint, long nowSeconds) throws Exception {
    URI uri = URI.create(endpoint);
    boolean loopbackTest = "127.0.0.1".equals(uri.getHost()) && props.allowed("127.0.0.1"); // only the tests' stub push service
    if (!"https".equals(uri.getScheme()) && !loopbackTest) throw new IllegalArgumentException("push address must be https");
    if (!props.allowed(uri.getHost())) throw new IllegalArgumentException("not a push service");
    String audience = uri.getScheme() + "://" + uri.getAuthority();
    HttpRequest req = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(10))
        .header("Authorization", vapid.header(audience, props.vapidSubject(), nowSeconds))
        .header("TTL", String.valueOf(24 * 3600))
        .header("Urgency", "normal")
        .POST(HttpRequest.BodyPublishers.noBody()).build();
    return http.send(req, HttpResponse.BodyHandlers.discarding()).statusCode();
  }
}
