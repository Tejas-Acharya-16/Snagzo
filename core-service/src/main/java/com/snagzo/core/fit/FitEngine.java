package com.snagzo.core.fit;

import com.snagzo.core.catalog.Piece;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Compares a body with the measured garment. Snagzo measures every piece flat (chest and waist are half the
 * circumference), so the fit comes from that exact piece, not from a brand's size chart.
 *
 * Pure and deterministic: contracts/vectors/fit.json pins its answers, and the storefront's fallback
 * (src/lib/fit.ts) must give the same ones when the Core is asleep.
 */
public final class FitEngine {
  private FitEngine() {}

  public static final List<String> PREFERENCES = List.of("snug", "regular", "relaxed", "oversized");
  static final Set<String> BOTTOMS = Set.of("jeans", "trousers", "joggers", "skirt");

  public static String kind(String category) {
    if (BOTTOMS.contains(category)) return "bottom";
    if ("dress".equals(category)) return "dress";
    return "top";
  }

  public static SizeFit fit(Piece p, Body b, String prefer) {
    int pref = Math.max(0, PREFERENCES.indexOf(prefer));
    List<FitLine> lines = new ArrayList<>();
    int score = 0;
    String kind = kind(p.category());
    Double chestFlat = p.measure("chest") != null ? p.measure("chest") : p.measure("bust");

    if (!"bottom".equals(kind) && chestFlat != null) {
      double extra = "jacket".equals(p.category()) || "hoodie".equals(p.category()) ? 4 : 0; // worn over a layer
      double ease = round1(chestFlat * 2 - b.chest());
      double e = ease - extra;
      int idx = e < 2 ? -1 : e < 8 ? 0 : e < 16 ? 1 : e < 26 ? 2 : 3;
      String dimName = "female".equals(b.shape()) ? "bust" : "chest";
      if (idx < 0) {
        lines.add(new FitLine("chest", ease, "tight", "Tight across the " + dimName + ".", "bad"));
        score += 10;
      } else {
        String band = PREFERENCES.get(idx);
        int off = Math.abs(idx - pref);
        String text = switch (band) {
          case "snug" -> "Close to the body, " + cm(ease) + " of room at the " + dimName + ".";
          case "regular" -> "A regular fit, " + cm(ease) + " of room at the " + dimName + ".";
          case "relaxed" -> "A relaxed fit, " + cm(ease) + " of room at the " + dimName + ".";
          default -> "An oversized fit, " + cm(ease) + " of room at the " + dimName + ".";
        };
        lines.add(new FitLine("chest", ease, band, text, off == 0 ? "good" : "ok"));
        score += off * 3;
      }
    }

    if ("top".equals(kind) && p.measure("shoulder") != null) {
      double d = round1(p.measure("shoulder") - b.shoulder());
      if (d < -2.5) { lines.add(new FitLine("shoulder", d, "tight", "Tight at the shoulders.", "bad")); score += 8; }
      else if (d <= 3) lines.add(new FitLine("shoulder", d, "good", "The shoulder seams sit on your shoulders.", "good"));
      else if (d <= 8) { lines.add(new FitLine("shoulder", d, "dropped", "The shoulder seams drop a little past your shoulders.", "ok")); score += pref >= 2 ? 0 : 1; }
      else { lines.add(new FitLine("shoulder", d, "dropped", "A dropped shoulder, for a loose look.", "ok")); score += pref == 3 ? 0 : 2; }
    }

    if (!"bottom".equals(kind) && p.measure("length") != null && "top".equals(kind)) {
      double ideal = "jacket".equals(p.category()) ? b.topLength() - 2 : b.topLength();
      double d = round1(p.measure("length") - ideal);
      if (d < -8) { lines.add(new FitLine("length", d, "short", "Short on you, it ends above the waist.", "ok")); score += 3; }
      else if (d < -3) { lines.add(new FitLine("length", d, "short", "A little short, it ends just above the hips.", "ok")); score += 1; }
      else if (d <= 5) lines.add(new FitLine("length", d, "good", "Ends at your hips.", "good"));
      else if (d <= 10) { lines.add(new FitLine("length", d, "long", "A little long, it covers the top of the hips.", "ok")); score += pref == 3 ? 0 : 1; }
      else { lines.add(new FitLine("length", d, "long", "Long on you, past the hips.", "ok")); score += 2; }
    }

    if ("top".equals(kind) && p.measure("sleeve") != null) {
      double d = round1(p.measure("sleeve") - b.sleeve());
      if (d < -5) { lines.add(new FitLine("sleeve", d, "short", "Sleeves end well above your wrists.", "ok")); score += 2; }
      else if (d < -2) { lines.add(new FitLine("sleeve", d, "short", "Sleeves end a little above your wrists.", "ok")); score += 1; }
      else if (d <= 3) lines.add(new FitLine("sleeve", d, "good", "Sleeves end at your wrists.", "good"));
      else { lines.add(new FitLine("sleeve", d, "long", "Sleeves a little long, roll them once.", "ok")); score += 1; }
    }

    if (!"top".equals(kind) && p.measure("waist") != null) {
      boolean elastic = "joggers".equals(p.category());
      double ease = round1(p.measure("waist") * 2 - b.waist());
      double tight = elastic ? -8 : -2;
      if (ease < tight) { lines.add(new FitLine("waist", ease, "tight", "Too tight at the waist.", "bad")); score += 10; }
      else if (ease <= 4 || elastic && ease <= 10) lines.add(new FitLine("waist", ease, "good", "Fits your waist.", "good"));
      else if (ease <= 9) { lines.add(new FitLine("waist", ease, "loose", "A little loose at the waist, wear a belt.", "ok")); score += 2; }
      else { lines.add(new FitLine("waist", ease, "loose", "Loose at the waist.", "ok")); score += 5; }
    }

    if ("bottom".equals(kind) && p.measure("inseam") != null) {
      double d = round1(p.measure("inseam") - b.inseam());
      if (d < -6) { lines.add(new FitLine("inseam", d, "short", "Ends above the ankle.", "ok")); score += 2; }
      else if (d < -2) lines.add(new FitLine("inseam", d, "ankle", "Ankle length.", "good"));
      else if (d <= 4) lines.add(new FitLine("inseam", d, "good", "Full length.", "good"));
      else { lines.add(new FitLine("inseam", d, "long", "Long, it will stack at the ankle or need a hem.", "ok")); score += 1; }
    }

    if ("bottom".equals(kind) && p.measure("thigh") != null) {
      double ease = round1(p.measure("thigh") * 2 - b.thigh());
      if (ease < 0) { lines.add(new FitLine("thigh", ease, "tight", "Tight on the thighs.", "bad")); score += 8; }
      else if (ease <= 6) lines.add(new FitLine("thigh", ease, "slim", "Slim through the thigh.", "good"));
      else lines.add(new FitLine("thigh", ease, "room", "Room through the thigh.", "good"));
    }

    boolean fits = lines.stream().noneMatch(l -> "bad".equals(l.tone())) && !lines.isEmpty();
    return new SizeFit(p.id(), p.size(), p.available(), score, fits, summary(lines, fits), List.copyOf(lines));
  }

  static String summary(List<FitLine> lines, boolean fits) {
    if (lines.isEmpty()) return "Not enough measurements to tell.";
    if (!fits) return lines.stream().filter(l -> "bad".equals(l.tone())).findFirst().map(FitLine::text).orElse("Does not fit.");
    List<String> parts = new ArrayList<>();
    for (FitLine l : lines) {
      switch (l.dim()) {
        case "chest" -> parts.add(cap(l.band()) + " fit");
        case "length" -> parts.add(l.band().equals("good") ? "ends at your hips" : l.band().equals("short") ? "a little short" : "a little long");
        case "waist" -> parts.add(l.band().equals("good") ? "fits your waist" : "loose at the waist");
        case "inseam" -> parts.add(l.band().equals("good") ? "full length" : l.band().equals("ankle") ? "ankle length" : l.band().equals("short") ? "short" : "long");
        default -> { }
      }
    }
    if (parts.isEmpty()) return "Fits you.";
    String s = String.join(", ", parts.subList(0, Math.min(2, parts.size())));
    return cap(s) + ".";
  }

  /** The garment's measurements as circumferences and lengths, for drawing it on the 3D figure. */
  public static Map<String, Double> garment(Piece p) {
    Map<String, Double> g = new LinkedHashMap<>();
    Double chest = p.measure("chest") != null ? p.measure("chest") : p.measure("bust");
    if (chest != null) g.put("chest", round1(chest * 2));
    if (p.measure("waist") != null) g.put("waist", round1(p.measure("waist") * 2));
    if (p.measure("thigh") != null) g.put("thigh", round1(p.measure("thigh") * 2));
    for (String k : List.of("shoulder", "length", "sleeve", "inseam", "rise")) if (p.measure(k) != null) g.put(k, p.measure(k));
    return g;
  }

  static String cm(double v) {
    double r = Math.round(v);
    return (long) r + " cm";
  }

  static String cap(String s) {
    return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
  }

  static double round1(double v) {
    return Math.round(v * 10) / 10.0;
  }
}
