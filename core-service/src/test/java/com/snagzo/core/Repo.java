package com.snagzo.core;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Path;

/** Files shared with the storefront, read from the repository root (set by surefire). */
public final class Repo {
  private Repo() {}

  public static final ObjectMapper JSON = new ObjectMapper().findAndRegisterModules();

  public static Path path(String relative) {
    return Path.of(System.getProperty("snagzo.repoRoot", "..")).resolve(relative).normalize();
  }

  public static JsonNode read(String relative) throws IOException {
    return JSON.readTree(path(relative).toFile());
  }
}
