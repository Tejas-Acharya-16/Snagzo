package com.snagzo.core.fit;

import com.snagzo.core.catalog.Flaw;
import com.snagzo.core.catalog.Piece;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Puts each flaw on the body. A listing can name the zone; otherwise it is read from the flaw note
 * ("inner seam", "left cuff", "under the arm") and from where the flaw sits on photo 1.
 * Snagzo is the only store where this matters: every piece has a flaw, and buyers want to know if anyone will see it.
 */
public final class FlawPlacer {
  private FlawPlacer() {}

  private static final java.util.regex.Pattern UNDER_ARM =
      java.util.regex.Pattern.compile("\\bunder (?:the |an |your )?(?:left |right )?arm");

  record Spot(String part, String zone, double theta, double h, String visibility) {}

  public static List<FlawOnYou> place(Piece p) {
    String kind = FitEngine.kind(p.category());
    Double length = "bottom".equals(kind) ? p.measure("inseam") : p.measure("length");
    List<FlawOnYou> out = new ArrayList<>();
    for (int i = 0; i < p.defects().size(); i++) {
      Flaw f = p.defects().get(i);
      Spot s = spot(f, kind);
      String visibility = f.inside() ? "hidden" : s.visibility();
      Double fromHem = ("torso".equals(s.part()) || s.part().startsWith("leg")) && length != null
          ? (double) Math.round(s.h() * length) : null;
      out.add(new FlawOnYou(i, s.part(), s.zone(), s.theta(), s.h(), fromHem, visibility, sentence(f, s, visibility), f.note()));
    }
    return List.copyOf(out);
  }

  public static boolean allHidden(List<FlawOnYou> flaws) {
    return !flaws.isEmpty() && flaws.stream().allMatch(f -> "hidden".equals(f.visibility()));
  }

  static Spot spot(Flaw f, String kind) {
    String n = (f.zone() != null && !f.zone().isBlank() ? f.zone() : f.note()).toLowerCase(Locale.ROOT);
    double ax = f.at() != null ? f.at().x() : 50;
    double ay = f.at() != null ? f.at().y() : 45;
    // photo 1 shows the wearer facing the camera: the viewer's right is the wearer's left
    boolean wearersLeft = ax >= 50;
    double frontTheta = clamp((ax - 50) * 1.6, -70, 70);
    String side = has(n, "left") ? "left" : has(n, "right") ? "right" : wearersLeft ? "left" : "right";
    double sideSign = "left".equals(side) ? 1 : -1;

    if ("bottom".equals(kind)) {
      double legH = clamp((95 - ay) / 50, 0.02, 0.98);
      String leg = "leg-" + side;
      if (has(n, "waistband", "waist", "belt loop", "button", "zip", "fly")) return new Spot("waistband", "waistband", frontTheta, 1, "partly");
      if (has(n, "back pocket", "seat", "back")) return new Spot("torso", "back", 180, 0.9, "partly");
      if (has(n, "pocket")) return new Spot("torso", "pocket", 25 * sideSign, 0.92, "seen");
      if (has(n, "knee")) return new Spot(leg, "knee", 0, 0.45, "seen");
      if (has(n, "thigh")) return new Spot(leg, "thigh", 0, 0.75, "seen");
      if (has(n, "inseam", "inner leg", "inside leg")) return new Spot(leg, "inseam", 90 * -sideSign, legH, "partly");
      if (has(n, "hem", "ankle", "cuff")) return new Spot(leg, "hem", 0, 0.03, "partly");
      return new Spot(leg, "front", 0, legH, "seen");
    }

    double torsoH = clamp((65 - ay) / 45, 0.04, 0.96);
    if (has(n, "collar", "neckline", "neck")) return new Spot("collar", "collar", 0, 0.98, "seen");
    if (has(n, "cuff", "wrist")) return new Spot("sleeve-" + side, "cuff", 0, 0.05, "partly");
    if (has(n, "underarm", "armpit") || UNDER_ARM.matcher(n).find()) return new Spot("torso", "underarm", 85 * sideSign, 0.86, "partly");
    if (has(n, "elbow")) return new Spot("sleeve-" + side, "elbow", 180, 0.45, "partly");
    if (has(n, "sleeve")) return new Spot("sleeve-" + side, "sleeve", 0, 0.5, "seen");
    if (has(n, "shoulder")) return new Spot("torso", "shoulder", 50 * sideSign, 0.97, "seen");
    if (has(n, "back")) return new Spot("torso", "back", 180, torsoH, "partly");
    if (has(n, "hem")) return new Spot("torso", "hem", frontTheta, 0.04, "partly");
    if (has(n, "pocket")) return new Spot("torso", "pocket", 25 * sideSign, 0.72, "seen");
    if (has(n, "side seam")) return new Spot("torso", "seam", 90 * sideSign, torsoH, "partly");
    if (has(n, "seam")) return new Spot("torso", "seam", frontTheta, torsoH, "partly");
    if (has(n, "button", "placket")) return new Spot("torso", "placket", 0, torsoH, "seen");
    return new Spot("torso", torsoH > 0.55 ? "chest" : "front", frontTheta, torsoH, "seen");
  }

  static String sentence(Flaw f, Spot s, String visibility) {
    String where = switch (s.zone()) {
      case "collar" -> "at the collar";
      case "cuff" -> "at the " + sideWord(s.part()) + " cuff";
      case "underarm" -> "under the " + sideWord(s.part(), s.theta()) + " arm";
      case "elbow" -> "at the " + sideWord(s.part()) + " elbow";
      case "sleeve" -> "on the " + sideWord(s.part()) + " sleeve";
      case "shoulder" -> "on the " + sideWord(s.part(), s.theta()) + " shoulder";
      case "back" -> "on the back";
      case "hem" -> "near the hem";
      case "pocket" -> "by the pocket";
      case "seam" -> "on a seam";
      case "placket" -> "by the buttons";
      case "waistband" -> "at the waistband";
      case "knee" -> "at the " + sideWord(s.part()) + " knee";
      case "thigh" -> "on the " + sideWord(s.part()) + " thigh";
      case "inseam" -> "on the inner leg";
      case "chest" -> "on the chest";
      default -> "on the front";
    };
    String what = f.inside() ? "On the inside, " + where : "Sits " + where;
    String tail = switch (visibility) {
      case "hidden" -> ". Nobody sees it when you wear it.";
      case "partly" -> switch (s.zone()) {
        case "underarm" -> ". Hidden when your arms are down.";
        case "hem" -> s.part().startsWith("leg") ? ". Hidden if you roll them up." : ". Hidden when you tuck it in.";
        case "back" -> ". Only seen from behind.";
        case "cuff" -> ". Hidden if you roll the sleeves.";
        default -> ". Hard to notice when worn.";
      };
      default -> ". Can be seen when worn.";
    };
    return what + tail;
  }

  private static String sideWord(String part) {
    return part.endsWith("left") ? "left" : part.endsWith("right") ? "right" : "";
  }

  private static String sideWord(String part, double theta) {
    String s = sideWord(part);
    if (!s.isEmpty()) return s;
    return theta >= 0 ? "left" : "right";
  }

  /** A word or phrase at the start of a word, so "hem" never matches "them". */
  private static boolean has(String text, String... words) {
    for (String w : words) if (java.util.regex.Pattern.compile("\\b" + java.util.regex.Pattern.quote(w)).matcher(text).find()) return true;
    return false;
  }

  private static double clamp(double v, double lo, double hi) {
    return Math.round(Math.max(lo, Math.min(hi, v)) * 100) / 100.0;
  }
}
