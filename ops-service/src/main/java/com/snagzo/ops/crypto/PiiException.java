package com.snagzo.ops.crypto;

/** A sealed value could not be opened. The message never contains the value itself. */
public class PiiException extends RuntimeException {
  public PiiException(String message) {
    super(message);
  }
}
