package com.snagzo.core.pricing;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class QuoteController {
  private final QuoteService service;

  public QuoteController(QuoteService service) {
    this.service = service;
  }

  public record Ctx(Boolean firstOrder, Boolean referralValid) {}

  public record QuoteRequest(
      @NotEmpty @Size(max = 30) List<@Pattern(regexp = "^[a-z0-9-]{3,32}$") String> ids,
      @Size(max = 24) String code,
      @Pattern(regexp = "^(prepaid|cod)$") String payment,
      @Size(max = 30) List<@Pattern(regexp = "^[a-z0-9-]{3,32}$") String> fixes,
      Ctx ctx) {}

  @JsonInclude(JsonInclude.Include.NON_NULL)
  public record QuoteResponse(Quote quote, String catalogVersion, String rulesVersion, String error, List<String> unavailable) {}

  @Operation(summary = "Price a bag", description = "Same rules and same answer as the storefront's /api/quote. "
      + "The Worker passes the code context (first order, referral valid) it read from Postgres.")
  @PostMapping("/quote")
  public ResponseEntity<QuoteResponse> quote(@Valid @RequestBody QuoteRequest req) {
    var ctx = req.ctx() == null ? QuoteEngine.CodeContext.NONE : new QuoteEngine.CodeContext(req.ctx().firstOrder(), req.ctx().referralValid());
    String payment = req.payment() == null ? "prepaid" : req.payment();
    return switch (service.quote(req.ids(), req.code(), payment, ctx, req.fixes())) {
      case QuoteService.Priced p -> ResponseEntity.ok(new QuoteResponse(p.quote(), p.catalogVersion(), p.rulesVersion(), null, null));
      case QuoteService.Refused r -> ResponseEntity.status(r.status()).body(new QuoteResponse(null, null, null, r.error(),
          r.unavailable().isEmpty() ? null : r.unavailable()));
    };
  }
}
