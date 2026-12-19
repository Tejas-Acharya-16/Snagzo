package com.snagzo.ops.common;

/** The request was valid but the data changed or is in the wrong state for it. Maps to HTTP 409. */
public class ConflictException extends RuntimeException {
  public ConflictException(String message) {
    super(message);
  }
}
