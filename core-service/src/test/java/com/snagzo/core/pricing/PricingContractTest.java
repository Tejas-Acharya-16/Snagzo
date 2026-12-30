package com.snagzo.core.pricing;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.snagzo.core.Repo;
import org.junit.jupiter.api.Test;

class PricingContractTest {

  @Test
  void pricesMatchTheStorefront() throws Exception {
    JsonNode v = Repo.read("contracts/vectors/pricing.json");
    int n = 0;
    for (JsonNode c : v.get("cases")) {
      int price = PricingRules.priceFor(c.get("mrp").asInt(), c.get("off").asInt());
      assertThat(price).as("mrp %s off %s", c.get("mrp"), c.get("off")).isEqualTo(c.get("price").asInt());
      assertThat(PricingRules.offShown(c.get("mrp").asInt(), price)).isEqualTo(c.get("offShown").asInt());
      assertThat(price % 10).isEqualTo(9);
      n++;
    }
    assertThat(n).isEqualTo(100);
  }
}
