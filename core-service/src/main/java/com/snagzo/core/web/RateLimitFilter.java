package com.snagzo.core.web;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.snagzo.core.CoreProperties;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.ConsumptionProbe;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Token bucket per buyer address and endpoint (Bucket4j). The buyer's address comes from the Worker's x-client-ip
 * header only when the call is signed; otherwise from the socket, so a direct caller cannot pick someone else's bucket.
 * Buckets live in a bounded Caffeine cache, so a flood from many addresses cannot use up the memory.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class RateLimitFilter extends OncePerRequestFilter {
  private final Cache<String, Bucket> buckets = Caffeine.newBuilder().maximumSize(50_000).expireAfterAccess(Duration.ofMinutes(3)).build();
  private final int perMinute;

  public RateLimitFilter(CoreProperties props) {
    this.perMinute = props.ratePerMinute();
  }

  @Override
  protected boolean shouldNotFilter(HttpServletRequest req) {
    return !req.getRequestURI().startsWith("/api/");
  }

  @Override
  protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
    String ip = Boolean.TRUE.equals(req.getAttribute(EdgeFilter.EDGE_OK)) && req.getHeader("x-client-ip") != null
        ? req.getHeader("x-client-ip") : req.getRemoteAddr();
    String key = req.getRequestURI() + "|" + ip;
    // photo try-on uses scarce free GPU time: 3 per 10 minutes per buyer; everything else, the per-minute setting
    boolean photo = req.getRequestURI().equals("/api/v1/tryon");
    Bucket bucket = buckets.get(key, k -> Bucket.builder().addLimit(photo
        ? Bandwidth.builder().capacity(3).refillGreedy(3, Duration.ofMinutes(10)).build()
        : Bandwidth.builder().capacity(perMinute).refillGreedy(perMinute, Duration.ofMinutes(1)).build()).build());
    ConsumptionProbe probe = bucket.tryConsumeAndReturnRemaining(1);
    if (!probe.isConsumed()) {
      res.setHeader("Retry-After", String.valueOf(Math.max(1, probe.getNanosToWaitForRefill() / 1_000_000_000)));
      EdgeFilter.problem(res, 429, "Too many requests. Wait a minute.");
      return;
    }
    res.setHeader("X-RateLimit-Remaining", String.valueOf(probe.getRemainingTokens()));
    chain.doFilter(req, res);
  }
}
