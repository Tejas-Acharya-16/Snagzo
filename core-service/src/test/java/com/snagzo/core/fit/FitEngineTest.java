package com.snagzo.core.fit;

import static org.assertj.core.api.Assertions.assertThat;

import com.snagzo.core.catalog.Flaw;
import com.snagzo.core.catalog.Piece;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class FitEngineTest {

  static Piece top(String id, String size, double chest, double length, double shoulder, double sleeve, List<Flaw> flaws) {
    return new Piece(id, false, "Shirt", "Test", "shirt", "men", size,
        Map.of("chest", chest, "length", length, "shoulder", shoulder, "sleeve", sleeve), null, "small", null, 799, flaws, "available", "one", "g", List.of("1.webp"), null, "2026-12-01T00:00:00Z");
  }

  static Flaw flaw(String note, String side, double x, double y) {
    return new Flaw(note, side, new Flaw.Point(x, y), null, null);
  }

  @Test
  void averageMaleBodyIsPlausible() {
    Body b = BodyEstimator.estimate(175, 70, "male");
    assertThat(b.chest()).isEqualTo(96.0);
    assertThat(b.shoulder()).isEqualTo(45.5);
    assertThat(b.topLength()).isEqualTo(72.6);
    Body heavier = BodyEstimator.estimate(175, 90, "male");
    assertThat(heavier.chest()).isGreaterThan(b.chest() + 10);
    Body female = BodyEstimator.estimate(162, 58, "female");
    assertThat(female.chest()).isEqualTo(88.0);
  }

  @Test
  void inputsOutsideTheRangeAreClamped() {
    Body b = BodyEstimator.estimate(400, 5, "male");
    assertThat(b.heightCm()).isEqualTo(210.0);
    assertThat(b.weightKg()).isEqualTo(35.0);
  }

  @Test
  void picksTheSizeThatMatchesThePreferredFit() {
    Body b = BodyEstimator.estimate(175, 70, "male");
    SizeFit s = FitEngine.fit(top("s", "S", 51, 70, 43, 61, List.of()), b, "regular");
    SizeFit m = FitEngine.fit(top("m", "M", 54, 73, 45.5, 62, List.of()), b, "regular");
    SizeFit xl = FitEngine.fit(top("xl", "XL", 62, 78, 50, 64, List.of()), b, "regular");
    assertThat(m.fits()).isTrue();
    assertThat(m.score()).isLessThan(s.score());
    assertThat(m.score()).isLessThan(xl.score());
    assertThat(m.summary()).isEqualTo("Regular fit, ends at your hips.");
    SizeFit xlOversized = FitEngine.fit(top("xl", "XL", 62, 78, 50, 64, List.of()), b, "oversized");
    assertThat(xlOversized.lines().getFirst().band()).isEqualTo("oversized");
  }

  @Test
  void tightChestRulesASizeOut() {
    Body b = BodyEstimator.estimate(180, 95, "male");
    SizeFit s = FitEngine.fit(top("s", "S", 50, 70, 43, 61, List.of()), b, "regular");
    assertThat(s.fits()).isFalse();
    assertThat(s.summary()).isEqualTo("Tight across the chest.");
  }

  @Test
  void jeansUseWaistAndInseam() {
    Piece jeans = new Piece("j", false, "Jeans", "Test", "jeans", "men", "32",
        Map.of("waist", 41.0, "rise", 27.0, "inseam", 79.0, "thigh", 30.0), null, "small", null, 999, List.of(), "available", "one", null, List.of("1.webp"), null, "2026-12-01T00:00:00Z");
    SizeFit f = FitEngine.fit(jeans, BodyEstimator.estimate(175, 70, "male"), "regular");
    assertThat(f.lines()).extracting(FitLine::dim).containsExactly("waist", "inseam", "thigh");
    assertThat(f.fits()).isTrue();
  }

  @Test
  void flawsAreReadFromTheNote() {
    var hidden = FlawPlacer.place(top("a", "M", 56, 74, 46, 63, List.of(
        flaw("Inside: a small mended spot on an inner seam, about 2 cm. Not seen when worn.", "inside", 44, 62))));
    assertThat(hidden.getFirst().visibility()).isEqualTo("hidden");
    assertThat(hidden.getFirst().text()).endsWith("Nobody sees it when you wear it.");
    assertThat(FlawPlacer.allHidden(hidden)).isTrue();

    var under = FlawPlacer.place(top("b", "M", 56, 74, 46, 63, List.of(flaw("A 2 cm open seam under the left arm.", "outside", 30, 30))));
    assertThat(under.getFirst().zone()).isEqualTo("underarm");
    assertThat(under.getFirst().theta()).isEqualTo(85.0);
    assertThat(under.getFirst().visibility()).isEqualTo("partly");

    var cuff = FlawPlacer.place(top("c", "M", 56, 74, 46, 63, List.of(flaw("A faint mark on the right cuff, 1 cm.", "outside", 70, 55))));
    assertThat(cuff.getFirst().part()).isEqualTo("sleeve-right");

    var chest = FlawPlacer.place(top("d", "M", 56, 74, 46, 63, List.of(flaw("A small snag, 5 mm.", "outside", 60, 30))));
    assertThat(chest.getFirst().zone()).isEqualTo("chest");
    assertThat(chest.getFirst().theta()).isEqualTo(16.0);
    assertThat(chest.getFirst().visibility()).isEqualTo("seen");
  }

  @Test
  void hemDoesNotMatchInsideOtherWords() {
    var f = FlawPlacer.place(top("e", "M", 56, 74, 46, 63, List.of(flaw("A mark that shows them where it is, 1 cm.", "outside", 50, 30))));
    assertThat(f.getFirst().zone()).isNotEqualTo("hem");
  }
}
