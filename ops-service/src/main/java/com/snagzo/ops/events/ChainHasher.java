package com.snagzo.ops.events;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;

/**
 * The order-history hash chain, identical to {@code order_event_hash()} in Postgres and {@code eventHash()} in
 * the storefront: SHA-256 of {@code prev|orderId|seq|type|status|data|epochMicros}. Java reads {@code data::text}
 * and the epoch microseconds straight from Postgres, so it hashes exactly what the database hashed.
 */
public final class ChainHasher {

  public static final String GENESIS = "0".repeat(64);

  private ChainHasher() {}

  public static String hash(String prev, String orderId, int seq, String type, String status, String dataText, long epochMicros) {
    String text = String.join("|", prev, orderId, Integer.toString(seq), type, status, dataText, Long.toString(epochMicros));
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }

  /** One event as read for verification. */
  public record Link(int seq, String type, String status, String dataText, long epochMicros, String prevHash, String hash) {}

  /** Result of checking one order's history. {@code brokenAt} is the first bad sequence number, or 0 when intact. */
  public record Verdict(boolean intact, int events, int brokenAt, String reason) {
    static Verdict ok(int events) {
      return new Verdict(true, events, 0, "intact");
    }
  }

  /** Checks numbering (1, 2, 3, ...), the link to the previous hash, and each hash against its contents. */
  public static Verdict verify(String orderId, List<Link> links) {
    String prev = GENESIS;
    int expected = 1;
    for (Link l : links) {
      if (l.seq() != expected) {
        return new Verdict(false, links.size(), l.seq(), "gap");
      }
      if (!l.prevHash().equals(prev)) {
        return new Verdict(false, links.size(), l.seq(), "link");
      }
      String h = hash(l.prevHash(), orderId, l.seq(), l.type(), l.status(), l.dataText(), l.epochMicros());
      if (!h.equals(l.hash())) {
        return new Verdict(false, links.size(), l.seq(), "hash");
      }
      prev = l.hash();
      expected++;
    }
    return Verdict.ok(links.size());
  }
}
