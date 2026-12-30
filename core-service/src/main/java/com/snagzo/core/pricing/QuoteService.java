package com.snagzo.core.pricing;

import com.snagzo.core.CoreProperties;
import com.snagzo.core.catalog.CatalogService;
import com.snagzo.core.catalog.CatalogSnapshot;
import com.snagzo.core.catalog.Piece;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;

/** Turns piece ids into a priced bag. Stock holds stay in Postgres; the Worker passes what it knows about the buyer's code. */
@Service
public class QuoteService {
  private final CatalogService catalog;
  private final QuoteEngine engine;
  private final RulesConfig.LoadedRules rules;
  private final CoreProperties props;
  private final Clock clock;
  private final MeterRegistry meters;

  public QuoteService(CatalogService catalog, QuoteEngine engine, RulesConfig.LoadedRules rules, CoreProperties props,
                      Clock clock, MeterRegistry meters) {
    this.catalog = catalog;
    this.engine = engine;
    this.rules = rules;
    this.props = props;
    this.clock = clock;
    this.meters = meters;
  }

  public sealed interface Result permits Priced, Refused {}

  public record Priced(Quote quote, String catalogVersion, String rulesVersion) implements Result {}

  public record Refused(int status, String error, List<String> unavailable) implements Result {}

  public Result quote(List<String> ids, String code, String payment, QuoteEngine.CodeContext ctx, List<String> fixes) {
    CatalogSnapshot snap = catalog.snapshot();
    List<Piece> items = new ArrayList<>();
    Set<String> bad = new LinkedHashSet<>();
    Map<String, Integer> taken = new HashMap<>();
    int cap = Math.max(1, rules.rules().maxPerSize());
    for (String id : ids) {
      Piece p = snap.find(id).orElse(null);
      if (p == null || !p.available() || (p.sample() && !props.sellSamples())) {
        bad.add(id);
        continue;
      }
      int n = taken.getOrDefault(id, 0);
      if (!p.many()) {
        if (n == 0) {
          taken.put(id, 1);
          items.add(p);
        }
        continue;
      }
      if (n >= cap) {
        meters.counter("snagzo.quote", "result", "over_cap").increment();
        return new Refused(409, "Only " + cap + " of " + p.title() + ", size " + p.size()
            + ", can be ordered. Lower the number in your bag and try again.", List.of());
      }
      taken.put(id, n + 1);
      items.add(p);
    }
    if (!bad.isEmpty()) {
      meters.counter("snagzo.quote", "result", "unavailable").increment();
      return new Refused(409, "Some pieces are no longer available.", List.copyOf(bad));
    }
    Quote q = engine.quote(items, code, payment, ctx, fixes == null ? Set.of() : new HashSet<>(fixes), clock.instant());
    meters.counter("snagzo.quote", "result", "priced").increment();
    return new Priced(q, snap.version(), rules.version());
  }
}
