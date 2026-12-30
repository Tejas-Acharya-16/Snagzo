package com.snagzo.core.pricing;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.snagzo.core.CoreProperties;
import com.snagzo.core.catalog.CatalogService;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;

@Configuration
public class RulesConfig {

  /** The loaded rules and the first 12 hex of the file's SHA-256, so a shadow comparison can tell rule drift from a bug. */
  public record LoadedRules(CommerceRules rules, String version) {}

  @Bean
  LoadedRules loadedRules(ObjectMapper mapper, CoreProperties props) throws IOException {
    byte[] json;
    String path = props.rulesPath();
    if (path != null && !path.isBlank()) json = Files.readAllBytes(Path.of(path));
    else try (InputStream in = new ClassPathResource("rules/commerce.json").getInputStream()) { json = in.readAllBytes(); }
    var node = mapper.readTree(json);
    CommerceRules rules = mapper.treeToValue(node.get("rules"), CommerceRules.class);
    return new LoadedRules(rules, CatalogService.versionOf(json));
  }

  @Bean
  QuoteEngine quoteEngine(LoadedRules loaded) {
    return new QuoteEngine(loaded.rules());
  }
}
