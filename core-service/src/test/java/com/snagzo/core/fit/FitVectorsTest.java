package com.snagzo.core.fit;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.snagzo.core.Repo;
import com.snagzo.core.catalog.Piece;
import java.nio.file.Files;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * The fit engine's answers, pinned in contracts/vectors/fit.json. Here the Java side is the source: run
 * `mvn test -Dsnagzo.writeFitVectors=true` after changing the engine; the storefront's fallback (src/lib/fit.ts)
 * reads the same file in its own tests, so both always give the buyer the same answer.
 */
class FitVectorsTest {
  static final double[][] BODIES = {{152, 48}, {165, 60}, {175, 70}, {182, 88}, {190, 110}};
  static final String[] SHAPES = {"male", "female"};

  @Test
  void answersMatchThePinnedVectors() throws Exception {
    JsonNode input = Repo.read("contracts/vectors/fit-input.json");
    List<Piece> pieces = Repo.JSON.convertValue(input.get("pieces"), new TypeReference<>() {});
    ObjectNode out = Repo.JSON.createObjectNode();
    out.put("note", "Written by core-service FitVectorsTest (-Dsnagzo.writeFitVectors=true). src/lib/fit.ts must match every case.");
    out.set("pieces", input.get("pieces"));
    ArrayNode cases = out.putArray("cases");
    for (Piece p : pieces) {
      for (String shape : SHAPES) {
        for (double[] hw : BODIES) {
          for (String prefer : FitEngine.PREFERENCES) {
            Body b = BodyEstimator.estimate(hw[0], hw[1], shape);
            ObjectNode c = cases.addObject();
            c.put("pieceId", p.id()).put("heightCm", hw[0]).put("weightKg", hw[1]).put("shape", shape).put("prefer", prefer);
            c.set("body", Repo.JSON.valueToTree(b));
            c.set("fit", Repo.JSON.valueToTree(FitEngine.fit(p, b, prefer)));
          }
        }
      }
      ObjectNode f = cases.addObject();
      f.put("pieceId", p.id()).put("flawsOnly", true);
      f.set("garment", Repo.JSON.valueToTree(FitEngine.garment(p)));
      f.set("flaws", Repo.JSON.valueToTree(FlawPlacer.place(p)));
    }
    var file = Repo.path("contracts/vectors/fit.json");
    if (Boolean.getBoolean("snagzo.writeFitVectors")) {
      Files.writeString(file, Repo.JSON.writeValueAsString(out) + "\n");
    }
    JsonNode pinned = Repo.JSON.readTree(file.toFile());
    assertThat(pinned).isEqualTo((JsonNode) out);
  }
}
