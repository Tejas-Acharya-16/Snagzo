package com.snagzo.core.tryon;

/** Makes one try-on picture. Images are JPEG or PNG bytes; nothing is kept. */
public interface TryOnBackend {
  byte[] run(byte[] person, byte[] garment, String category) throws Exception;
}
