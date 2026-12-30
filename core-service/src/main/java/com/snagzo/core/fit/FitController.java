package com.snagzo.core.fit;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.ProblemDetail;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class FitController {
  private final FitService service;

  public FitController(FitService service) {
    this.service = service;
  }

  public record FitRequest(
      @NotNull @Pattern(regexp = "^[a-z0-9-]{3,32}$") String pieceId,
      @NotNull @DecimalMin("140") @DecimalMax("210") Double heightCm,
      @NotNull @DecimalMin("35") @DecimalMax("160") Double weightKg,
      @NotNull @Pattern(regexp = "^(male|female)$") String shape,
      @Pattern(regexp = "^(snug|regular|relaxed|oversized)$") String prefer) {}

  @Operation(summary = "Fit Studio", description = "How this exact piece, and its other sizes, fit a body of this height and weight, "
      + "and where each flaw lands on that body. Nothing sent here is stored.")
  @PostMapping("/fit")
  public ResponseEntity<?> fit(@Valid @RequestBody FitRequest req) {
    String prefer = req.prefer() == null ? "regular" : req.prefer();
    var key = service.key(req.pieceId(), req.heightCm(), req.weightKg(), req.shape(), prefer);
    return service.fit(key).<ResponseEntity<?>>map(ResponseEntity::ok)
        .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND).body(ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "No such piece.")));
  }
}
