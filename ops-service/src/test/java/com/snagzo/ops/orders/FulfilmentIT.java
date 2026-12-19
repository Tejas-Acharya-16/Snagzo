package com.snagzo.ops.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.snagzo.ops.support.PostgresIT;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class FulfilmentIT extends PostgresIT {

  private int act(String token, String orderId, String body) throws Exception {
    return mvc.perform(post("/api/orders/" + orderId + "/actions").header("Authorization", "Bearer " + token)
        .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn().getResponse().getStatus();
  }

  @Test
  void movesAnOrderFromPaidToDeliveredAndKeepsTheHistoryChainIntact() throws Exception {
    String token = packerToken();
    String id = placeOrder("paid", "prepaid", 899);

    assertThat(act(token, id, "{\"action\":\"PACK\"}")).isEqualTo(200);
    assertThat(act(token, id, "{\"action\":\"SHIP\",\"courier\":\"Shadowfax\",\"trackingNumber\":\"SFX-12345\"}")).isEqualTo(200);
    assertThat(act(token, id, "{\"action\":\"DELIVER\"}")).isEqualTo(200);

    mvc.perform(get("/api/orders/" + id).header("Authorization", "Bearer " + token))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("delivered"))
        .andExpect(jsonPath("$.shipment.courier").value("Shadowfax"))
        .andExpect(jsonPath("$.shipment.trackingNumber").value("SFX-12345"))
        .andExpect(jsonPath("$.contact.name").value("Asha Rao"))
        .andExpect(jsonPath("$.history.intact").value(true))
        .andExpect(jsonPath("$.history.steps", hasSize(5)));

    Boolean dbSaysIntact = jdbc.sql("select verify_order_chain(:id)").param("id", id).query(Boolean.class).single();
    assertThat(dbSaysIntact).isTrue();
    assertThat(jdbc.sql("select count(*) from ops_audit_log where target = :t").param("t", "order:" + id).query(Long.class).single()).isEqualTo(3);
  }

  @Test
  void refusesSkippedStepsAndShippingWithoutTracking() throws Exception {
    String token = ownerToken();
    String id = placeOrder("paid", "prepaid", 499);
    assertThat(act(token, id, "{\"action\":\"DELIVER\"}")).isEqualTo(409);
    assertThat(act(token, id, "{\"action\":\"PACK\"}")).isEqualTo(200);
    assertThat(act(token, id, "{\"action\":\"SHIP\"}")).isEqualTo(400);
    assertThat(act(token, id, "{\"action\":\"SHIP\",\"courier\":\"Delhivery\",\"trackingNumber\":\"<script>\"}")).isEqualTo(400);
    assertThat(act(token, placeOrder("pending_payment", "prepaid", 499), "{\"action\":\"PACK\"}")).isEqualTo(409);
  }

  @Test
  void onlyTheOwnerMarksARefundDone() throws Exception {
    String id = placeOrder("needs_refund", "prepaid", 699);
    assertThat(act(packerToken(), id, "{\"action\":\"MARK_REFUNDED\"}")).isEqualTo(403);
    assertThat(act(ownerToken(), id, "{\"action\":\"MARK_REFUNDED\"}")).isEqualTo(200);
    assertThat(jdbc.sql("select status from orders where id = :id").param("id", id).query(String.class).single()).isEqualTo("refunded");
  }

  @Test
  void twoPackersPressingPackAtOnceProduceExactlyOneChange() throws Exception {
    String a = packerToken();
    String b = packerToken();
    String id = placeOrder("cod_placed", "cod", 1299);

    ExecutorService pool = Executors.newFixedThreadPool(2);
    CountDownLatch go = new CountDownLatch(1);
    List<Future<Integer>> results = new ArrayList<>();
    for (String token : List.of(a, b)) {
      results.add(pool.submit(() -> {
        go.await();
        return act(token, id, "{\"action\":\"PACK\"}");
      }));
    }
    go.countDown();
    List<Integer> codes = new ArrayList<>();
    for (Future<Integer> f : results) {
      codes.add(f.get());
    }
    pool.shutdown();

    assertThat(codes).containsExactlyInAnyOrder(200, 409);
    assertThat(jdbc.sql("select count(*) from order_events where order_id = :id and type = 'order.packed'").param("id", id).query(Long.class).single()).isEqualTo(1);
  }

  @Test
  void theBoardListsOrdersWaitingToBePackedOldestFirst() throws Exception {
    String token = packerToken();
    String first = placeOrder("paid", "prepaid", 499);
    String second = placeOrder("cod_placed", "cod", 799);
    placeOrder("failed", "prepaid", 999);

    mvc.perform(get("/api/orders").header("Authorization", "Bearer " + token))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.total").value(2))
        .andExpect(jsonPath("$.items[0].id").value(first))
        .andExpect(jsonPath("$.items[1].id").value(second))
        .andExpect(jsonPath("$.items[0].customer").value("Asha"));
  }
}
