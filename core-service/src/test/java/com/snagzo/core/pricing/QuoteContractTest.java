package com.snagzo.core.pricing;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.snagzo.core.Repo;
import com.snagzo.core.catalog.Piece;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/** Every cart in contracts/vectors/quote.json, priced by the TypeScript store, must get the identical quote here. */
class QuoteContractTest {

  @Test
  void everyCartMatchesTheStorefrontToTheRupee() throws Exception {
    CommerceRules rules = Repo.JSON.treeToValue(Repo.read("contracts/commerce.json").get("rules"), CommerceRules.class);
    QuoteEngine engine = new QuoteEngine(rules);
    JsonNode v = Repo.read("contracts/vectors/quote.json");
    List<Piece> pieces = Repo.JSON.convertValue(v.get("pieces"), new TypeReference<>() {});
    Map<String, Piece> byId = pieces.stream().collect(Collectors.toMap(Piece::id, Function.identity()));

    int n = 0;
    for (JsonNode c : v.get("cases")) {
      List<Piece> items = new ArrayList<>();
      c.get("ids").forEach(id -> items.add(byId.get(id.asText())));
      JsonNode ctxNode = c.get("ctx");
      var ctx = ctxNode == null ? QuoteEngine.CodeContext.NONE : new QuoteEngine.CodeContext(
          ctxNode.has("firstOrder") ? ctxNode.get("firstOrder").asBoolean() : null,
          ctxNode.has("referralValid") ? ctxNode.get("referralValid").asBoolean() : null);
      var fixes = new HashSet<String>();
      if (c.has("fixes")) c.get("fixes").forEach(f -> fixes.add(f.asText()));
      Quote q = engine.quote(items, c.has("code") ? c.get("code").asText() : null, c.has("payment") ? c.get("payment").asText() : "prepaid",
          ctx, fixes, OffsetDateTime.parse(c.get("now").asText()).toInstant());
      JsonNode got = Repo.JSON.valueToTree(q);
      assertThat(got).as(c.get("name").asText()).isEqualTo(c.get("quote"));
      n++;
    }
    assertThat(n).isGreaterThanOrEqualTo(12);
  }
}
