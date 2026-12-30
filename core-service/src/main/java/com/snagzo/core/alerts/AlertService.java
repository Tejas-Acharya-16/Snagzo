package com.snagzo.core.alerts;

import com.snagzo.core.catalog.CatalogService;
import com.snagzo.core.catalog.Piece;
import io.micrometer.core.instrument.MeterRegistry;
import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Friday drop alerts. A buyer turns them on in the browser; every Friday at 7 pm India time the Core looks at what was
 * listed in the last week and pushes once to each browser whose fit and sizes match. Pushes go out on virtual threads,
 * 16 at a time; a browser the push service says is gone is forgotten.
 */
@Service
public class AlertService {
  private static final Logger log = LoggerFactory.getLogger(AlertService.class);

  private final ObjectProvider<AlertStore> store;
  private final CatalogService catalog;
  private final AlertProperties props;
  private final Clock clock;
  private final MeterRegistry meters;
  private final PushSender sender;

  public AlertService(ObjectProvider<AlertStore> store, CatalogService catalog, AlertProperties props, Clock clock, MeterRegistry meters) {
    this.store = store;
    this.catalog = catalog;
    this.props = props;
    this.clock = clock;
    this.meters = meters;
    this.sender = props.keysSet() ? new PushSender(new Vapid(props.vapidPublic(), props.vapidPrivate()), props) : null;
  }

  public boolean ready() {
    return store.getIfAvailable() != null && sender != null;
  }

  public enum Saved { OK, BAD_ADDRESS, NOT_READY }

  public Saved subscribe(String endpoint, String fit, List<String> sizes) {
    AlertStore s = store.getIfAvailable();
    if (s == null || sender == null) return Saved.NOT_READY;
    URI uri;
    try { uri = URI.create(endpoint); } catch (IllegalArgumentException e) { return Saved.BAD_ADDRESS; }
    if (!"https".equals(uri.getScheme()) || !props.allowed(uri.getHost())) return Saved.BAD_ADDRESS;
    s.save(endpoint, fit, sizes.stream().map(String::toUpperCase).distinct().limit(12).toList());
    meters.counter("snagzo.alerts", "event", "subscribed").increment();
    return Saved.OK;
  }

  public boolean unsubscribe(String endpoint) {
    AlertStore s = store.getIfAvailable();
    return s != null && s.remove(endpoint) > 0;
  }

  /** Every Friday, 7 pm in India: the drop time on the site. */
  @Scheduled(cron = "0 0 19 * * FRI", zone = "Asia/Kolkata")
  public void fridayDrop() {
    int sent = sendDrop();
    log.info("friday drop alerts sent: {}", sent);
  }

  /** Sends this week's alerts; returns how many pushes the push services accepted. */
  public int sendDrop() {
    AlertStore s = store.getIfAvailable();
    if (s == null || sender == null) return 0;
    Instant now = clock.instant();
    List<Piece> fresh = DropMatcher.newPieces(catalog.snapshot().byId().values(), now.minus(Duration.ofDays(7)));
    if (fresh.isEmpty()) return 0;
    AtomicInteger ok = new AtomicInteger();
    Semaphore gate = new Semaphore(16);
    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
      for (AlertStore.Alert a : s.dueSince(now.minus(Duration.ofDays(6)))) {
        if (fresh.stream().noneMatch(p -> DropMatcher.wants(a, p))) continue;
        pool.submit(() -> {
          gate.acquireUninterruptibly();
          try {
            int status = sender.send(a.endpoint(), now.getEpochSecond());
            if (status == 201 || status == 200 || status == 202) { s.sent(a.id(), now); ok.incrementAndGet(); meters.counter("snagzo.alerts", "event", "sent").increment(); }
            else if (status == 404 || status == 410) { s.forget(a.id()); meters.counter("snagzo.alerts", "event", "gone").increment(); }
            else meters.counter("snagzo.alerts", "event", "failed").increment();
          } catch (Exception e) {
            meters.counter("snagzo.alerts", "event", "failed").increment();
          } finally {
            gate.release();
          }
        });
      }
    }
    return ok.get();
  }
}
