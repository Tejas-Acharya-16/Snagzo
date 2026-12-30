package com.snagzo.core.checkout;

import com.snagzo.core.catalog.CatalogService;
import com.snagzo.core.catalog.CatalogSnapshot;
import com.snagzo.core.catalog.Flaw;
import com.snagzo.core.catalog.Piece;
import com.snagzo.core.pricing.CommerceRules;
import com.snagzo.core.pricing.Quote;
import com.snagzo.core.pricing.QuoteEngine;
import com.snagzo.core.pricing.QuoteService;
import com.snagzo.core.pricing.RulesConfig;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

/**
 * Places an order: the same steps, checks and rows as placeOrder in src/lib/server/orders.ts.
 *
 * The Worker stays in charge of the door (rate limits, idempotency keys, the ordering switch) and picks the order id,
 * derived from the buyer's idempotency key, so a repeated call for the same checkout finds the first order here
 * instead of making a second one. Holding pieces and marking them sold happen inside Postgres functions, so the
 * Worker and the Core can never sell one piece twice between them.
 */
@Service
public class CheckoutService {
  private static final Logger log = LoggerFactory.getLogger(CheckoutService.class);
  private static final Pattern REFERRAL = Pattern.compile("^R-[A-Z2-9]{6}$");
  private static final Pattern PHONE = Pattern.compile("^[6-9]\\d{9}$");

  private final ObjectProvider<ShopStore> store;
  private final QuoteService quotes;
  private final QuoteEngine engine;
  private final CatalogService catalog;
  private final RulesConfig.LoadedRules rules;
  private final RazorpayClient razorpay;
  private final CheckoutProperties props;
  private final Clock clock;
  private final MeterRegistry meters;

  public CheckoutService(ObjectProvider<ShopStore> store, QuoteService quotes, QuoteEngine engine, CatalogService catalog,
                         RulesConfig.LoadedRules rules, RazorpayClient razorpay, CheckoutProperties props, Clock clock, MeterRegistry meters) {
    this.store = store;
    this.quotes = quotes;
    this.engine = engine;
    this.catalog = catalog;
    this.rules = rules;
    this.razorpay = razorpay;
    this.props = props;
    this.clock = clock;
    this.meters = meters;
  }

  public record Address(String name, String phone, String email, String line1, String line2, String city, String state, String pincode) {}

  public record Command(String orderId, List<String> ids, String code, List<String> fixes, String payment, Address address) {}

  /** ok: next is "razorpay" (with keyId, rzpOrderId, amount) or "done". Otherwise status and error, as the Worker answers. */
  public record Result(boolean ok, int status, String orderId, String next, Map<String, Object> razorpay, String error, List<String> unavailable) {
    static Result fail(int status, String error) { return new Result(false, status, null, null, null, error, null); }
    static Result fail(int status, String error, List<String> unavailable) { return new Result(false, status, null, null, null, error, unavailable); }
  }

  public boolean ready() {
    return store.getIfAvailable() != null;
  }

  public Map<String, Object> health() {
    ShopStore s = store.getIfAvailable();
    Map<String, Object> h = new LinkedHashMap<>();
    h.put("database", s != null && s.reachable());
    h.put("encrypted", s != null && s.encrypted());
    h.put("payments", props.paymentsSet());
    h.put("catalogVersion", catalog.snapshot().version());
    h.put("rulesVersion", rules.version());
    return h;
  }

  public Result place(Command c) {
    ShopStore s = store.getIfAvailable();
    if (s == null) return Result.fail(503, "The shop is not set up for orders yet.");
    CommerceRules r = rules.rules();
    if ("prepaid".equals(c.payment()) && !props.paymentsSet()) return Result.fail(503, "Online payment is not set up yet.");
    if ("cod".equals(c.payment()) && !r.cod()) return Result.fail(400, "Cash on delivery is not available.");
    if (c.address() == null || !PHONE.matcher(c.address().phone()).matches()) return Result.fail(400, "Enter a 10-digit mobile number");
    if (!r.deliverable(c.address().pincode())) return Result.fail(400, "We do not deliver to this pincode yet.");

    // the same checkout again (a retry after a timeout): answer from the order that already exists
    Optional<ShopStore.Existing> existing = s.find(c.orderId());
    if (existing.isPresent()) return replay(c.orderId(), existing.get());

    if ("cod".equals(c.payment()) && s.openCodOrdersForPhone(c.address().phone()) > 0) {
      return Result.fail(409, "You already have a cash-on-delivery order on the way. Pay online for this one, or wait until the first one is delivered.");
    }

    // items, through the same rules as the quote (unknown, sold and sample pieces refused; per-size cap)
    QuoteService.Result priced = quotes.quote(c.ids(), null, c.payment(), QuoteEngine.CodeContext.NONE, List.of());
    if (priced instanceof QuoteService.Refused refused) return Result.fail(refused.status(), refused.error(), refused.unavailable().isEmpty() ? null : refused.unavailable());
    CatalogSnapshot snap = catalog.snapshot();
    List<Piece> items = new ArrayList<>();
    for (String id : c.ids()) snap.find(id).ifPresent(p -> { if (p.many() || items.stream().noneMatch(x -> x.id().equals(id))) items.add(p); });

    QuoteEngine.CodeContext ctx = codeContext(s, c.code(), c.address().phone());
    Set<String> wanted = c.fixes() == null ? Set.of() : new HashSet<>(c.fixes());
    Quote q = engine.quote(items, c.code(), c.payment(), ctx, wanted, clock.instant());
    if (c.code() != null && !c.code().isBlank() && q.codeError() != null) return Result.fail(400, q.codeError());

    List<String> single = new ArrayList<>(new LinkedHashSet<>(items.stream().filter(p -> !p.many()).map(Piece::id).toList()));
    List<String> taken = s.holdPieces(single, c.orderId(), r.holdMinutes());
    if (!taken.isEmpty()) {
      meters.counter("snagzo.checkout", "result", "held_elsewhere").increment();
      return Result.fail(409, "Someone else is buying some of these pieces right now.", taken);
    }

    List<Map<String, Object>> orderItems = items.stream().map(p -> item(p, wanted.contains(p.id()), r)).toList();
    String referral = q.code() != null && REFERRAL.matcher(q.code()).matches() ? q.code() : null;
    String created = clock.instant().toString();
    try {
      if ("cod".equals(c.payment())) {
        s.createOrder(new ShopStore.NewOrder(c.orderId(), created, "cod", orderItems, q, c.address(), c.address().phone(), null, referral, q.total()));
        String placed = s.markCodPlaced(c.orderId());
        if ("conflict".equals(placed)) {
          meters.counter("snagzo.checkout", "result", "conflict").increment();
          return Result.fail(409, "Someone else bought one of these pieces a moment ago. Nothing was charged.", single);
        }
        afterPurchase(s, referral, c.orderId(), c.address().phone());
        meters.counter("snagzo.checkout", "result", "cod_placed").increment();
        return new Result(true, 200, c.orderId(), "done", null, null, null);
      }
      RazorpayClient.RzpOrder rz = razorpay.createOrder(q.total(), c.orderId(), Map.of("snagzo_order", c.orderId()));
      s.createOrder(new ShopStore.NewOrder(c.orderId(), created, "prepaid", orderItems, q, c.address(), c.address().phone(), rz.id(), referral, q.total()));
      meters.counter("snagzo.checkout", "result", "awaiting_payment").increment();
      return new Result(true, 200, c.orderId(), "razorpay", Map.of("keyId", razorpay.publicKeyId(), "orderId", rz.id(), "amount", rz.amount()), null, null);
    } catch (RuntimeException e) {
      log.warn("checkout failed for {}: {}", c.orderId(), e.getClass().getSimpleName());
      s.releaseHolds(c.orderId());
      meters.counter("snagzo.checkout", "result", "failed").increment();
      return Result.fail(502, "Could not start the payment. Nothing was charged. Please try again.");
    }
  }

  private Result replay(String orderId, ShopStore.Existing e) {
    meters.counter("snagzo.checkout", "result", "replayed").increment();
    if ("cod".equals(e.payment())) return new Result(true, 200, orderId, "done", null, null, null);
    if (e.razorpayOrderId() != null && "pending_payment".equals(e.status())) {
      return new Result(true, 200, orderId, "razorpay", Map.of("keyId", razorpay.publicKeyId(), "orderId", e.razorpayOrderId(), "amount", e.total() * 100), null, null);
    }
    return Result.fail(409, "This order was already placed. Check your order page.");
  }

  private QuoteEngine.CodeContext codeContext(ShopStore s, String code, String phone) {
    Boolean first = phone != null && PHONE.matcher(phone).matches() ? s.paidOrdersForPhone(phone) == 0 : null;
    String c = code == null ? "" : code.trim().toUpperCase();
    Boolean referralValid = null;
    if (REFERRAL.matcher(c).matches()) {
      Optional<String> owner = s.referralOwner(c);
      referralValid = owner.isPresent() && !owner.get().equals(phone);
    }
    return new QuoteEngine.CodeContext(first, referralValid);
  }

  private void afterPurchase(ShopStore s, String referral, String orderId, String phone) {
    if (referral != null) s.recordReferralUse(referral, orderId, phone);
    s.referralCodeFor(phone);
  }

  private static Map<String, Object> item(Piece p, boolean fix, CommerceRules r) {
    Map<String, Object> m = new LinkedHashMap<>();
    m.put("id", p.id());
    m.put("brand", p.brand());
    m.put("title", p.title());
    m.put("size", p.size());
    m.put("price", p.sellingPrice());
    m.put("image", p.firstImageUrl());
    Map<String, Object> f = null;
    if (fix && r.fixesOn() && p.available()) {
      List<String> jobs = new ArrayList<>();
      int price = 0;
      for (Flaw d : p.defects()) {
        if (d.fix() == null || !r.fixPrices().containsKey(d.fix())) continue;
        jobs.add(r.fixLabels().getOrDefault(d.fix(), d.fix()));
        price += r.fixPrices().get(d.fix());
      }
      if (!jobs.isEmpty()) f = Map.of("jobs", jobs, "price", price);
    }
    m.put("fix", f);
    if (p.many()) m.put("stock", "many");
    return m;
  }
}
