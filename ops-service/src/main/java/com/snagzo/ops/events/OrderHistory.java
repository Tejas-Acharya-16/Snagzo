package com.snagzo.ops.events;

import java.time.OffsetDateTime;
import java.util.List;

/** An order's event timeline, with the result of checking its hash chain. */
public record OrderHistory(boolean intact, String verdict, int brokenAt, List<Step> steps) {

  public record Step(int seq, String type, String status, OffsetDateTime at, String hash) {}
}
