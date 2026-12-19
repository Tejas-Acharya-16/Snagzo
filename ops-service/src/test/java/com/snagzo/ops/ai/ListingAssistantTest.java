package com.snagzo.ops.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.snagzo.ops.catalog.PricingRules;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class ListingAssistantTest {

  private final AiGateway ai = mock(AiGateway.class);
  private final ListingAssistant assistant = new ListingAssistant(ai);

  private static ListingAssistant.Request request(String grade) {
    return new ListingAssistant.Request("Allen Solly", "Overshirt", "L", "Olive", 2999,
        List.of("Uneven stitching on the left pocket, about 1 cm"), grade);
  }

  @Test
  void usesThePlainTemplateWhenAiIsOff() {
    when(ai.enabled()).thenReturn(false);
    ListingAssistant.Draft d = assistant.draft(request("small"));
    assertThat(d.source()).isEqualTo("template");
    assertThat(d.title()).isEqualTo("Allen Solly Overshirt olive");
    assertThat(d.description()).contains("Small flaw: Uneven stitching on the left pocket, about 1 cm.");
    assertThat(d.discountMin()).isEqualTo(70);
    assertThat(d.discountMax()).isEqualTo(80);
    assertThat(d.priceAtSuggested()).isEqualTo(PricingRules.priceFor(2999, 75));
    verify(ai, never()).listing(anyString(), anyString());
  }

  @Test
  void acceptsAGoodAiDraftButNeverLetsTheAiSetThePrice() {
    when(ai.enabled()).thenReturn(true);
    when(ai.listing(anyString(), anyString())).thenReturn(Optional.of(new AiGateway.AiListing(
        "Allen Solly olive overshirt", "Original Allen Solly overshirt in olive. The left pocket has uneven stitching, about 1 cm.", "small", "Under 1 cm.")));
    ListingAssistant.Draft d = assistant.draft(request(""));
    assertThat(d.source()).isEqualTo("ai");
    assertThat(d.grade()).isEqualTo("small");
    assertThat(d.suggestedOff()).isEqualTo(75);
    assertThat(d.priceAtSuggested()).isEqualTo(PricingRules.priceFor(2999, 75));
  }

  @Test
  void keepsTheOwnersGradeOverTheAis() {
    when(ai.enabled()).thenReturn(true);
    when(ai.listing(anyString(), anyString())).thenReturn(Optional.of(new AiGateway.AiListing(
        "Allen Solly overshirt", "Original Allen Solly overshirt.", "small", "Looks tiny.")));
    ListingAssistant.Draft d = assistant.draft(request("large"));
    assertThat(d.grade()).isEqualTo("large");
    assertThat(d.discountMin()).isEqualTo(80);
    assertThat(d.notes()).anyMatch(n -> n.contains("your grade is kept"));
  }

  @Test
  void throwsAwayADraftThatClaimsAPartnershipOrDropsTheBrand() {
    when(ai.enabled()).thenReturn(true);
    when(ai.listing(anyString(), anyString())).thenReturn(Optional.of(new AiGateway.AiListing(
        "Official Allen Solly partner overshirt", "Authorised stock.", "small", "")));
    assertThat(assistant.draft(request("small")).source()).isEqualTo("template");

    when(ai.listing(anyString(), anyString())).thenReturn(Optional.of(new AiGateway.AiListing(
        "Olive overshirt", "Nice overshirt.", "small", "")));
    assertThat(assistant.draft(request("small")).source()).isEqualTo("template");
  }

  @Test
  void fallsBackWhenTheModelIsUnavailable() {
    when(ai.enabled()).thenReturn(true);
    when(ai.listing(anyString(), anyString())).thenReturn(Optional.empty());
    ListingAssistant.Draft d = assistant.draft(request("medium"));
    assertThat(d.source()).isEqualTo("template");
    assertThat(d.notes()).anyMatch(n -> n.contains("unavailable"));
  }
}
