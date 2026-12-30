package com.snagzo.core.alerts;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Friday drop alerts over web push.
 *
 * @param vapidPublic   base64url of the uncompressed P-256 public key (65 bytes); not secret, the browser needs it too
 * @param vapidPrivate  base64url of the 32-byte private scalar; a secret, only in the host's environment
 * @param vapidSubject  who runs the sender, as the push services ask (the shop's own address, never a person's)
 * @param pushHosts     the only hosts a push may go to: the browsers' own push services, so the Core cannot be made
 *                      to send requests anywhere else
 */
@ConfigurationProperties(prefix = "snagzo.alerts")
public record AlertProperties(String vapidPublic, String vapidPrivate, String vapidSubject, List<String> pushHosts) {
  public AlertProperties {
    if (vapidSubject == null || vapidSubject.isBlank()) vapidSubject = "https://snagzo.snagzoindia.workers.dev";
    if (pushHosts == null || pushHosts.isEmpty()) {
      pushHosts = List.of("fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com", ".notify.windows.com", ".push.apple.com");
    }
  }

  public boolean keysSet() {
    return vapidPublic != null && !vapidPublic.isBlank() && vapidPrivate != null && !vapidPrivate.isBlank();
  }

  public boolean allowed(String host) {
    if (host == null) return false;
    for (String h : pushHosts) if (h.startsWith(".") ? host.endsWith(h) : host.equals(h)) return true;
    return false;
  }
}
