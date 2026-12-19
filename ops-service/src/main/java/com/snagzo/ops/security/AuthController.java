package com.snagzo.ops.security;

import com.snagzo.ops.common.OpsProperties;
import com.snagzo.ops.common.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Sign-in for the back office. The access token goes in the response body (the app keeps it in memory); the
 * refresh token goes in an httpOnly, SameSite=Strict cookie scoped to /api/auth, so scripts can never read it.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

  static final String COOKIE = "snagzo_ops_rt";
  static final String CSRF_HEADER = "X-Requested-With";
  static final String CSRF_VALUE = "snagzo-ops";

  private final AuthService auth;
  private final LoginRateLimiter limiter;
  private final boolean secureCookie;

  public AuthController(AuthService auth, LoginRateLimiter limiter, OpsProperties props) {
    this.auth = auth;
    this.limiter = limiter;
    this.secureCookie = props.cookieSecure();
  }

  public record LoginRequest(@NotBlank @Email @Size(max = 120) String email, @NotBlank @Size(max = 200) String password) {}

  public record UserView(UUID id, String email, String name, Role role) {
    static UserView of(OpsUser u) {
      return new UserView(u.getId(), u.getEmail(), u.getDisplayName(), u.getRole());
    }
  }

  public record TokenResponse(String accessToken, long expiresInSeconds, UserView user) {}

  @PostMapping("/login")
  public ResponseEntity<TokenResponse> login(@Valid @RequestBody LoginRequest body, HttpServletRequest req) {
    if (!limiter.tryAcquire(req.getRemoteAddr())) {
      throw new TooManyAttempts();
    }
    return withCookie(auth.login(body.email(), body.password()));
  }

  @PostMapping("/refresh")
  public ResponseEntity<TokenResponse> refresh(@CookieValue(name = COOKIE, required = false) String token,
                                               @RequestHeader(name = CSRF_HEADER, required = false) String csrf) {
    if (!CSRF_VALUE.equals(csrf)) {
      throw new org.springframework.security.access.AccessDeniedException("missing header");
    }
    if (token == null || token.isBlank()) {
      throw new AuthService.AuthFailure("Please sign in again.");
    }
    return withCookie(auth.refresh(token));
  }

  @PostMapping("/logout")
  public ResponseEntity<Void> logout(@CookieValue(name = COOKIE, required = false) String token) {
    if (token != null && !token.isBlank()) {
      auth.logout(token);
    }
    return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString()).build();
  }

  @GetMapping("/me")
  public UserView me() {
    Actor a = Actor.current();
    return UserView.of(auth.activeUser(a.id()));
  }

  private ResponseEntity<TokenResponse> withCookie(AuthService.Session s) {
    return ResponseEntity.ok()
        .header(HttpHeaders.SET_COOKIE, cookie(s.refreshToken(), s.refreshTtl()).toString())
        .body(new TokenResponse(s.accessToken(), s.accessTtl().toSeconds(), UserView.of(s.user())));
  }

  private ResponseCookie cookie(String value, Duration maxAge) {
    return ResponseCookie.from(COOKIE, value).httpOnly(true).secure(secureCookie).sameSite("Strict").path("/api/auth").maxAge(maxAge).build();
  }

  static class TooManyAttempts extends RuntimeException {}

  @ExceptionHandler(AuthService.AuthFailure.class)
  ResponseEntity<ProblemDetail> failed(AuthService.AuthFailure e) {
    ProblemDetail p = ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, e.getMessage());
    p.setProperty("requestId", MDC.get(RequestIdFilter.MDC_KEY));
    return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(p);
  }

  @ExceptionHandler(TooManyAttempts.class)
  ResponseEntity<ProblemDetail> tooMany() {
    ProblemDetail p = ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS, "Too many tries. Wait a minute.");
    p.setProperty("requestId", MDC.get(RequestIdFilter.MDC_KEY));
    return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).header(HttpHeaders.RETRY_AFTER, "60").body(p);
  }
}
