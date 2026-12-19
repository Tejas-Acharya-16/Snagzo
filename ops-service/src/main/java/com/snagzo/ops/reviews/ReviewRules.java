package com.snagzo.ops.reviews;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Plain checks on a review before the owner approves it. They flag, they never decide: a person approves every
 * review, and Snagzo never edits a buyer's words.
 */
public final class ReviewRules {

  private static final Pattern LINK = Pattern.compile("(?i)(https?://|www\\.|\\b[a-z0-9-]+\\.(com|in|net|org|xyz|io)\\b)");
  private static final Pattern PHONE = Pattern.compile("(?<!\\d)(\\+?91[ -]?)?[6-9]\\d{4}[ -]?\\d{5}(?!\\d)");
  private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+\\.[\\w.]+");
  private static final Pattern REPEAT = Pattern.compile("(.)\\1{5,}");

  private ReviewRules() {}

  public static List<String> flags(String text) {
    List<String> out = new ArrayList<>();
    if (LINK.matcher(text).find()) {
      out.add("Contains a link");
    }
    if (PHONE.matcher(text).find()) {
      out.add("Contains a phone number");
    }
    if (EMAIL.matcher(text).find()) {
      out.add("Contains an email address");
    }
    if (REPEAT.matcher(text).find()) {
      out.add("Has a character repeated many times");
    }
    long letters = text.chars().filter(Character::isLetter).count();
    long upper = text.chars().filter(Character::isUpperCase).count();
    if (letters >= 20 && upper * 10 > letters * 7) {
      out.add("Mostly capital letters");
    }
    if (text.strip().length() < 20) {
      out.add("Very short");
    }
    return out;
  }
}
