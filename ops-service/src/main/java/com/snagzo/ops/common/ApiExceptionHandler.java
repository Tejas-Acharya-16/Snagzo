package com.snagzo.ops.common;

import java.util.Map;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.http.converter.HttpMessageNotReadableException;

/** Errors as RFC 9457 problem details, each with the request id. Never a stack trace, never internal names. */
@RestControllerAdvice
public class ApiExceptionHandler {

  private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

  private static ProblemDetail problem(HttpStatus status, String detail) {
    ProblemDetail p = ProblemDetail.forStatusAndDetail(status, detail);
    p.setProperty("requestId", MDC.get(RequestIdFilter.MDC_KEY));
    return p;
  }

  @ExceptionHandler(NotFoundException.class)
  ProblemDetail notFound(NotFoundException e) {
    return problem(HttpStatus.NOT_FOUND, e.getMessage());
  }

  @ExceptionHandler(ConflictException.class)
  ProblemDetail conflict(ConflictException e) {
    return problem(HttpStatus.CONFLICT, e.getMessage());
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  ProblemDetail invalid(MethodArgumentNotValidException e) {
    ProblemDetail p = problem(HttpStatus.BAD_REQUEST, "Some fields are not valid.");
    Map<String, String> fields = e.getBindingResult().getFieldErrors().stream()
        .collect(Collectors.toMap(f -> f.getField(), f -> String.valueOf(f.getDefaultMessage()), (a, b) -> a));
    p.setProperty("fields", fields);
    return p;
  }

  @ExceptionHandler(BadRequestException.class)
  ProblemDetail badRequest(BadRequestException e) {
    return problem(HttpStatus.BAD_REQUEST, e.getMessage());
  }

  @ExceptionHandler(HandlerMethodValidationException.class)
  ProblemDetail invalidParameter(HandlerMethodValidationException e) {
    return problem(HttpStatus.BAD_REQUEST, "Some values in the request are not valid.");
  }

  @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class, IllegalArgumentException.class})
  ProblemDetail unreadable(Exception e) {
    return problem(HttpStatus.BAD_REQUEST, "The request could not be read.");
  }

  @ExceptionHandler({AccessDeniedException.class, AuthorizationDeniedException.class})
  ProblemDetail denied(Exception e) {
    return problem(HttpStatus.FORBIDDEN, "Your account cannot do this.");
  }

  @ExceptionHandler(Exception.class)
  ProblemDetail unexpected(Exception e) {
    if (e instanceof ErrorResponse framework && framework.getStatusCode().is4xxClientError()) {
      // Spring's own client errors (unknown path, wrong method, missing header): keep their status, plain words.
      HttpStatus status = HttpStatus.valueOf(framework.getStatusCode().value());
      return problem(status, status == HttpStatus.NOT_FOUND ? "Nothing here." : "The request could not be read.");
    }
    log.error("unhandled error", e);
    return problem(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong on our side. Quote the request id if it keeps happening.");
  }
}
