package com.snagzo.ops.common;

/** A request the user can fix; the message is shown to them as is, so keep it plain and free of internals. */
public class BadRequestException extends RuntimeException {
  public BadRequestException(String message) {
    super(message);
  }
}
