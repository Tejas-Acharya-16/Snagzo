package com.snagzo.core.checkout;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.SecureRandom;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * The shop tables, through the same SQL functions the Worker uses (supabase/migrations). Selling a piece once is
 * decided inside Postgres (advisory locks in hold_pieces and mark_cod_placed), so the Core and the Worker are
 * interchangeable callers: whichever places an order, the database keeps the rule.
 */
public class ShopStore {
  private static final String PLACED = "('paid','cod_placed','packed','shipped','delivered')";
  private static final String OPEN_COD = "('cod_placed','packed','shipped')";
  private static final String REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  private static final SecureRandom RANDOM = new SecureRandom();

  private final JdbcClient jdbc;
  private final ObjectMapper mapper;
  private final PiiCipher cipher;
  private final PhoneHasher hasher;

  public ShopStore(JdbcClient jdbc, CheckoutProperties props, ObjectMapper mapper) {
    this.jdbc = jdbc;
    this.mapper = mapper;
    this.cipher = props.piiSet() ? PiiCipher.fromBase64(props.piiKey(), props.piiKeyPrevious()) : null;
    this.hasher = props.piiSet() ? PhoneHasher.fromBase64(props.piiHashKey()) : null;
  }

  public boolean encrypted() {
    return cipher != null;
  }

  public boolean reachable() {
    try {
      return jdbc.sql("select 1").query(Integer.class).single() == 1;
    } catch (RuntimeException e) {
      return false;
    }
  }

  /** What an existing order needs to answer a repeated checkout call. */
  public record Existing(String status, String payment, String razorpayOrderId, int total) {}

  public Optional<Existing> find(String orderId) {
    return jdbc.sql("select status, payment, razorpay_order_id, total from orders where id = :id").param("id", orderId)
        .query((rs, i) -> new Existing(rs.getString(1), rs.getString(2), rs.getString(3), rs.getInt(4))).optional();
  }

  /** Holds all the pieces for the order or none; returns the ids someone else is holding or bought. */
  public List<String> holdPieces(List<String> ids, String orderId, int minutes) {
    if (ids.isEmpty()) return List.of();
    String[] arr = ids.toArray(String[]::new);
    List<String> taken = jdbc.sql("select unnest(coalesce(hold_pieces(cast(:ids as text[]), :order, :minutes), '{}'::text[]))")
        .param("ids", arr).param("order", orderId).param("minutes", minutes).query(String.class).list();
    return List.copyOf(taken);
  }

  public void releaseHolds(String orderId) {
    jdbc.sql("delete from piece_holds where order_id = :id").param("id", orderId).update();
  }

  public record NewOrder(String id, String createdAt, String payment, Object items, Object quote, Object address, String phone,
                         String razorpayOrderId, String referralCode, int total) {}

  /** Inserts the order; contact details are sealed with the order id as authenticated data, as the Worker does. */
  public void createOrder(NewOrder o) {
    var q = jdbc.sql("""
        insert into orders (id, created_at, status, payment, items, quote, address, phone, pii, phone_hash, razorpay_order_id, payment_id, referral_code, total)
        values (:id, cast(:created as timestamptz), 'pending_payment', :payment, cast(:items as jsonb), cast(:quote as jsonb),
                cast(:address as jsonb), :phone, :pii, :phoneHash, :rzp, null, :ref, :total)""")
        .param("id", o.id()).param("created", o.createdAt()).param("payment", o.payment())
        .param("items", json(o.items())).param("quote", json(o.quote()))
        .param("rzp", o.razorpayOrderId()).param("ref", o.referralCode()).param("total", o.total());
    if (cipher != null) {
      q = q.param("address", null).param("phone", null)
          .param("pii", cipher.seal(json(o.address()), "order:" + o.id())).param("phoneHash", hasher.hash(o.phone()));
    } else {
      q = q.param("address", json(o.address())).param("phone", o.phone()).param("pii", null).param("phoneHash", null);
    }
    q.update();
  }

  /** "ok", "already", "conflict" or "missing", from mark_cod_placed (002_harden_holds.sql). */
  public String markCodPlaced(String orderId) {
    String r = jdbc.sql("select mark_cod_placed(:id)::text").param("id", orderId).query(String.class).optional().orElse(null);
    return r == null ? "ok" : r;
  }

  public int paidOrdersForPhone(String phone) {
    return countForPhone(phone, "status in " + PLACED);
  }

  public int openCodOrdersForPhone(String phone) {
    return countForPhone(phone, "payment = 'cod' and status in " + OPEN_COD);
  }

  private int countForPhone(String phone, String where) {
    String who = hasher != null ? "(phone_hash = :hash or phone = :phone)" : "phone = :phone";
    var q = jdbc.sql("select count(*) from (select 1 from orders where " + who + " and " + where + " limit 1) x").param("phone", phone);
    if (hasher != null) q = q.param("hash", hasher.hash(phone));
    return q.query(Integer.class).single();
  }

  /** The phone that owns a referral code, or empty. */
  public Optional<String> referralOwner(String code) {
    return jdbc.sql("select phone, phone_sealed from referral_codes where code = :code").param("code", code)
        .query((rs, i) -> {
          String sealed = rs.getString("phone_sealed");
          if (sealed != null && cipher != null) return unquote(cipher.open(sealed, "referral:" + code));
          return rs.getString("phone");
        }).optional();
  }

  /** The buyer's own code to share, made on their first placed order. */
  public String referralCodeFor(String phone) {
    String who = hasher != null ? "(phone_hash = :hash or phone = :phone)" : "phone = :phone";
    var q = jdbc.sql("select code from referral_codes where " + who + " limit 1").param("phone", phone);
    if (hasher != null) q = q.param("hash", hasher.hash(phone));
    Optional<String> existing = q.query(String.class).optional();
    if (existing.isPresent()) return existing.get();
    String code = newReferralCode();
    if (cipher != null) {
      jdbc.sql("insert into referral_codes (code, phone, phone_hash, phone_sealed) values (:code, null, :hash, :sealed)")
          .param("code", code).param("hash", hasher.hash(phone)).param("sealed", cipher.seal(json(phone), "referral:" + code)).update();
    } else {
      jdbc.sql("insert into referral_codes (code, phone) values (:code, :phone)").param("code", code).param("phone", phone).update();
    }
    return code;
  }

  public void recordReferralUse(String code, String orderId, String friendPhone) {
    if (hasher != null) {
      jdbc.sql("insert into referral_uses (order_id, code, friend_phone, friend_phone_hash) values (:o, :c, null, :h) on conflict do nothing")
          .param("o", orderId).param("c", code).param("h", hasher.hash(friendPhone)).update();
    } else {
      jdbc.sql("insert into referral_uses (order_id, code, friend_phone) values (:o, :c, :p) on conflict do nothing")
          .param("o", orderId).param("c", code).param("p", friendPhone).update();
    }
  }

  static String newReferralCode() {
    StringBuilder sb = new StringBuilder("R-");
    for (int i = 0; i < 6; i++) sb.append(REF_ALPHABET.charAt(RANDOM.nextInt(REF_ALPHABET.length())));
    return sb.toString();
  }

  private String json(Object o) {
    try {
      return mapper.writeValueAsString(o);
    } catch (JsonProcessingException e) {
      throw new IllegalStateException(e);
    }
  }

  private String unquote(String jsonText) {
    try {
      return mapper.readValue(jsonText, String.class);
    } catch (JsonProcessingException e) {
      return jsonText;
    }
  }
}
