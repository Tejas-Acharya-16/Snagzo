package com.snagzo.ops.security;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * At most 10 login attempts a minute from one address (sliding window), on top of the per-account lockout.
 * In memory, per instance: enough for a back office with a handful of users.
 */
@Component
public class LoginRateLimiter {

  static final int LIMIT = 10;
  private final Map<String, Deque<Instant>> attempts = new ConcurrentHashMap<>();
  private final Clock clock;

  public LoginRateLimiter(Clock clock) {
    this.clock = clock;
  }

  /** True if this attempt is allowed; the attempt is counted either way. */
  public boolean tryAcquire(String address) {
    Instant now = clock.instant();
    Instant windowStart = now.minusSeconds(60);
    Deque<Instant> q = attempts.computeIfAbsent(address, k -> new ArrayDeque<>());
    synchronized (q) {
      while (!q.isEmpty() && q.peekFirst().isBefore(windowStart)) {
        q.pollFirst();
      }
      q.addLast(now);
      return q.size() <= LIMIT;
    }
  }

  /** Clears all counters (tests). */
  public void reset() {
    attempts.clear();
  }
}
