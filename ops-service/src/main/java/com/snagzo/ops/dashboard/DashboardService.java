package com.snagzo.ops.dashboard;

import com.snagzo.ops.events.EventConsumer;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The owner's dashboard: reads the daily-sales read model plus a few live counts. */
@Service
@Transactional(readOnly = true)
public class DashboardService {

  private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");

  private final JdbcClient jdbc;
  private final EventConsumer consumer;
  private final Clock clock;

  public DashboardService(JdbcClient jdbc, EventConsumer consumer, Clock clock) {
    this.jdbc = jdbc;
    this.consumer = consumer;
    this.clock = clock;
  }

  public record Day(LocalDate day, int orders, long revenue, long prepaidRevenue, long codRevenue, int pieces, int shipped, int refunds) {}

  public record Totals(int orders, long revenue, int pieces) {}

  public record Queue(long toPack, long toShip, long inTransit, long refundsDue, long reviewsPending, long referralRewardsDue) {}

  public record Dashboard(Totals today, Totals last7, Totals last30, List<Day> days, Queue queue, long eventLag) {}

  public Dashboard dashboard() {
    LocalDate today = LocalDate.now(clock.withZone(INDIA));
    LocalDate from = today.minusDays(29);
    Map<LocalDate, Day> rows = new HashMap<>();
    jdbc.sql("""
            select day, orders, prepaid_revenue, cod_revenue, pieces, shipped, refunds
            from ops_daily_sales where day between :from and :to
            """)
        .param("from", from).param("to", today)
        .query((rs, i) -> {
          long prepaid = rs.getLong("prepaid_revenue");
          long cod = rs.getLong("cod_revenue");
          return new Day(rs.getObject("day", LocalDate.class), rs.getInt("orders"), prepaid + cod, prepaid, cod, rs.getInt("pieces"), rs.getInt("shipped"), rs.getInt("refunds"));
        })
        .list()
        .forEach(d -> rows.put(d.day(), d));

    List<Day> days = new ArrayList<>();
    for (LocalDate d = from; !d.isAfter(today); d = d.plusDays(1)) {
      days.add(rows.getOrDefault(d, new Day(d, 0, 0, 0, 0, 0, 0, 0)));
    }
    return new Dashboard(totals(days, 1), totals(days, 7), totals(days, 30), days, queue(), consumer.lag());
  }

  private static Totals totals(List<Day> days, int lastN) {
    List<Day> slice = days.subList(Math.max(0, days.size() - lastN), days.size());
    return new Totals(slice.stream().mapToInt(Day::orders).sum(), slice.stream().mapToLong(Day::revenue).sum(), slice.stream().mapToInt(Day::pieces).sum());
  }

  private Queue queue() {
    Map<String, Long> byStatus = new HashMap<>();
    jdbc.sql("select status, count(*) as n from orders where status in ('paid','cod_placed','packed','shipped','needs_refund') group by status")
        .query((rs, i) -> Map.entry(rs.getString("status"), rs.getLong("n")))
        .list()
        .forEach(e -> byStatus.put(e.getKey(), e.getValue()));
    long reviews = jdbc.sql("select count(*) from reviews where status = 'pending'").query(Long.class).single();
    long rewards = jdbc.sql("""
            select count(*) from referral_uses u join orders o on o.id = u.order_id
            where u.reward_sent = false and o.status = 'delivered'
            """).query(Long.class).single();
    return new Queue(byStatus.getOrDefault("paid", 0L) + byStatus.getOrDefault("cod_placed", 0L), byStatus.getOrDefault("packed", 0L),
        byStatus.getOrDefault("shipped", 0L), byStatus.getOrDefault("needs_refund", 0L), reviews, rewards);
  }
}
