package com.snagzo.core.pricing;

import com.snagzo.core.catalog.Flaw;
import com.snagzo.core.catalog.Piece;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * Prices a bag: multi-buy offer, one code (coupon or a friend's referral), delivery, cash-on-delivery fee and paid fixes.
 * A pure function of its inputs (the clock is passed in), so the same carts can be replayed from
 * contracts/vectors/quote.json and must give exactly what the TypeScript store gives.
 */
public final class QuoteEngine {
  private final CommerceRules rules;

  public QuoteEngine(CommerceRules rules) {
    this.rules = Objects.requireNonNull(rules);
  }

  /** What the server knows about a code that the browser cannot check: a first order, and whether a referral code exists. */
  public record CodeContext(Boolean firstOrder, Boolean referralValid) {
    public static final CodeContext NONE = new CodeContext(null, null);
  }

  public Quote quote(List<Piece> items, String rawCode, String payment, CodeContext ctx, Set<String> fixes, Instant now) {
    CodeContext c = ctx == null ? CodeContext.NONE : ctx;
    int count = items.size();
    int mrpTotal = 0;
    int itemsTotal = 0;
    for (Piece p : items) {
      int price = p.sellingPrice();
      mrpTotal += p.mrp() != null ? p.mrp() : price;
      itemsTotal += price;
    }

    CommerceRules.MultiBuy mb = rules.multiBuy();
    int multiBuy = mb.active() && count >= mb.minItems() ? floor(itemsTotal * mb.extraPercent() / 100.0) : 0;
    int afterOffers = itemsTotal - multiBuy;

    String code = null;
    String codeLabel = null;
    String codeError = null;
    int codeDiscount = 0;
    String raw = rawCode == null ? "" : rawCode.trim().toUpperCase();
    if (!raw.isEmpty()) {
      var coupon = rules.findCoupon(raw, now);
      CommerceRules.Referral r = rules.referral();
      if (coupon.isPresent()) {
        var cp = coupon.get();
        if (afterOffers < cp.minSubtotal()) codeError = cp.code() + " needs a cart of ₹" + cp.minSubtotal() + " or more.";
        else if (cp.firstOrderOnly() && Boolean.FALSE.equals(c.firstOrder())) codeError = cp.code() + " is for a first order only.";
        else {
          code = cp.code();
          codeLabel = cp.label();
          codeDiscount = "flat".equals(cp.kind()) ? cp.value() : floor(afterOffers * cp.value() / 100.0);
          if (cp.maxDiscount() != null && cp.maxDiscount() > 0) codeDiscount = Math.min(codeDiscount, cp.maxDiscount());
        }
      } else if (r.active() && r.looksLikeCode(raw)) {
        if (afterOffers < r.friendMinSubtotal()) codeError = "Referral codes need a cart of ₹" + r.friendMinSubtotal() + " or more.";
        else if (Boolean.FALSE.equals(c.firstOrder())) codeError = "Referral codes are for a first order only.";
        else if (Boolean.FALSE.equals(c.referralValid())) codeError = "That referral code is not valid.";
        else {
          code = raw;
          codeLabel = "Friend's referral: ₹" + r.friendDiscount() + " off";
          codeDiscount = r.friendDiscount();
        }
      } else {
        codeError = "That code is not valid.";
      }
    }
    // a discount never makes the pieces free
    codeDiscount = Math.min(codeDiscount, Math.max(0, afterOffers - 1));

    CommerceRules.Shipping s = rules.shipping();
    int shipping = count == 0 ? 0 : itemsTotal >= s.freeAbove() ? 0 : s.flat();
    int codFee = count > 0 && "cod".equals(payment) ? rules.codFee() : 0;

    // fixes are a service, not part of the clothes: offers and codes never apply to them
    Set<String> wanted = fixes == null ? Set.of() : fixes;
    int fixTotal = 0;
    int fixCount = 0;
    for (Piece p : items) {
      if (!wanted.contains(p.id())) continue;
      int f = fixPrice(p);
      if (f > 0) {
        fixTotal += f;
        fixCount++;
      }
    }
    int total = count == 0 ? 0 : afterOffers - codeDiscount + shipping + codFee + fixTotal;

    List<String> nudges = new ArrayList<>();
    if (mb.active() && count > 0 && count < mb.minItems()) {
      int more = mb.minItems() - count;
      nudges.add("Add " + more + " more piece" + (more > 1 ? "s" : "") + " to get " + mb.extraPercent() + "% extra off.");
    }
    if (count > 0 && shipping > 0) nudges.add("Add ₹" + (s.freeAbove() - itemsTotal) + " more for free delivery.");

    return new Quote(count, mrpTotal, itemsTotal, mrpTotal - itemsTotal, multiBuy, code, codeDiscount, codeLabel, codeError,
        shipping, codFee, fixTotal, fixCount, total, mrpTotal - itemsTotal + multiBuy + codeDiscount, List.copyOf(nudges));
  }

  /** Every fixable flaw on an available piece, priced together; 0 when nothing can be fixed (same as src/lib/fixes.ts). */
  int fixPrice(Piece p) {
    if (!rules.fixesOn() || !p.available()) return 0;
    int sum = 0;
    for (Flaw f : p.defects()) {
      if (f.fix() == null) continue;
      Integer price = rules.fixPrices().get(f.fix());
      if (price != null) sum += price;
    }
    return sum;
  }

  private static int floor(double n) {
    return (int) Math.max(0, Math.floor(n));
  }
}
