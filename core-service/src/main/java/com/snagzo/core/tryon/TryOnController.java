package com.snagzo.core.tryon;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Base64;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/tryon")
public class TryOnController {
  private final TryOnService service;

  public TryOnController(TryOnService service) {
    this.service = service;
  }

  /** The photo as base64 text; consent must be true (the buyer ticked the box on the page themselves). */
  public record TryOnIn(@NotNull @Pattern(regexp = "^[a-z0-9-]{3,32}$") String pieceId,
                        @NotNull @Size(max = 3_400_000) String photo,
                        @AssertTrue boolean consent) {}

  @Operation(summary = "See it on me", description = "One AI picture of the buyer in this piece. The photo is not stored or logged.")
  @PostMapping
  public ResponseEntity<Map<String, Object>> tryOn(@Valid @RequestBody TryOnIn in) {
    byte[] photo;
    try {
      photo = Base64.getDecoder().decode(in.photo());
    } catch (IllegalArgumentException e) {
      return ResponseEntity.badRequest().body(Map.of("error", "The photo could not be read."));
    }
    return switch (service.tryOn(in.pieceId(), photo)) {
      case TryOnService.Picture p -> ResponseEntity.ok().cacheControl(CacheControl.noStore())
          .body(Map.of("image", "data:image/jpeg;base64," + Base64.getEncoder().encodeToString(p.jpeg())));
      case TryOnService.Refused r -> ResponseEntity.status(r.status()).cacheControl(CacheControl.noStore()).body(Map.of("error", r.error()));
    };
  }

  @GetMapping("/status")
  public TryOnService.Status status() {
    return service.status();
  }
}
