package com.snagzo.ops.ai;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai")
@PreAuthorize("hasRole('OWNER')")
public class AiController {

  private final ListingAssistant listings;
  private final AiGateway gateway;

  public AiController(ListingAssistant listings, AiGateway gateway) {
    this.listings = listings;
    this.gateway = gateway;
  }

  public record ListingBody(@NotBlank @Size(max = 40) String brand,
                            @NotBlank @Size(min = 3, max = 60) String item,
                            @NotBlank @Size(max = 12) String size,
                            @Size(max = 30) String colour,
                            @Min(100) @Max(100000) int mrp,
                            @NotEmpty @Size(max = 5) List<@NotBlank @Size(min = 5, max = 200) String> flawNotes,
                            @Pattern(regexp = "^(small|medium|large)?$") String grade) {}

  public record Status(boolean enabled) {}

  @GetMapping("/status")
  public Status status() {
    return new Status(gateway.enabled());
  }

  @PostMapping("/listing-draft")
  public ListingAssistant.Draft draft(@Valid @RequestBody ListingBody b) {
    return listings.draft(new ListingAssistant.Request(b.brand(), b.item(), b.size(), b.colour(), b.mrp(), b.flawNotes(), b.grade()));
  }
}
