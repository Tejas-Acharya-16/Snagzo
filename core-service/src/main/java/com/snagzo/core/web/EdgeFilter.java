package com.snagzo.core.web;

import com.snagzo.core.CoreProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Front door for /api/**: a request id on every response and log line, a body size limit, and the edge signature check.
 * Only the storefront Worker holds the secret, so nobody can call the Core directly and skip the Worker's own checks.
 * Logs one line per call: route, status, milliseconds, request id. Never the body (it can hold height and weight).
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class EdgeFilter extends OncePerRequestFilter {
  static final String EDGE_OK = "snagzo.edge.ok";
  static final int MAX_BODY = 16 * 1024;
  /** a photo for try-on: 2.5 MB of image as base64 */
  static final int MAX_PHOTO_BODY = 3_500_000;
  private static final Logger log = LoggerFactory.getLogger("access");

  private final CoreProperties props;
  private final Clock clock;

  public EdgeFilter(CoreProperties props, Clock clock) {
    this.props = props;
    this.clock = clock;
  }

  @Override
  protected boolean shouldNotFilter(HttpServletRequest req) {
    return !req.getRequestURI().startsWith("/api/");
  }

  @Override
  protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
    long start = System.nanoTime();
    String rid = req.getHeader("x-request-id");
    if (rid == null || !rid.matches("^[A-Za-z0-9-]{8,64}$")) rid = UUID.randomUUID().toString();
    MDC.put("requestId", rid);
    res.setHeader("x-request-id", rid);
    try {
      int limit = req.getRequestURI().equals("/api/v1/tryon") ? MAX_PHOTO_BODY : MAX_BODY;
      if (req.getContentLengthLong() > limit) {
        problem(res, 413, "Request body too large.");
        return;
      }
      byte[] body = req.getInputStream().readNBytes(limit + 1);
      if (body.length > limit) {
        problem(res, 413, "Request body too large.");
        return;
      }
      CachedBodyRequest wrapped = new CachedBodyRequest(req, body);
      String secret = props.edgeSecret();
      if (secret != null && !secret.isBlank()) {
        boolean ok = EdgeSignature.verify(secret, req.getHeader("x-snagzo-edge"), req.getMethod(), req.getRequestURI(), body,
            clock.instant().getEpochSecond(), 60);
        if (!ok) {
          problem(res, 401, "Not signed by the storefront.");
          return;
        }
        wrapped.setAttribute(EDGE_OK, Boolean.TRUE);
      }
      chain.doFilter(wrapped, res);
    } finally {
      log.info("route={} status={} ms={} requestId={}", req.getRequestURI(), res.getStatus(), (System.nanoTime() - start) / 1_000_000, rid);
      MDC.remove("requestId");
    }
  }

  static void problem(HttpServletResponse res, int status, String detail) throws IOException {
    res.setStatus(status);
    res.setContentType("application/problem+json");
    res.getWriter().write("{\"status\":" + status + ",\"detail\":\"" + detail + "\"}");
  }
}
