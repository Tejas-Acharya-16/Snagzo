package com.snagzo.ops.reviews;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ReviewRulesTest {

  @Test
  void passesAnOrdinaryReview() {
    assertThat(ReviewRules.flags("Stitch was a bit loose near the hem but you honestly cannot see it. Fits well.")).isEmpty();
  }

  @Test
  void flagsLinksPhonesEmailsShoutingAndSpam() {
    assertThat(ReviewRules.flags("Great shirt, buy more at www.cheapstuff.xyz today")).contains("Contains a link");
    assertThat(ReviewRules.flags("Call me on 98765 43210 for the same shirt cheaper")).contains("Contains a phone number");
    assertThat(ReviewRules.flags("Write to me at someone@example.com for deals please")).contains("Contains an email address");
    assertThat(ReviewRules.flags("THIS IS THE BEST SHOP EVER BUY BUY BUY NOW")).contains("Mostly capital letters");
    assertThat(ReviewRules.flags("niceeeeeeeee shirt overall good")).contains("Has a character repeated many times");
    assertThat(ReviewRules.flags("ok good")).contains("Very short");
  }
}
