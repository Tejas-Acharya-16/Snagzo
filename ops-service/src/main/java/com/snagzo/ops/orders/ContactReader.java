package com.snagzo.ops.orders;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.snagzo.ops.common.PiiService;
import com.snagzo.ops.crypto.PiiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Turns an order's stored contact details into readable ones: opens the sealed blob (context {@code order:<id>},
 * exactly like the storefront) or reads the plain columns of older orders. Never logs the details themselves.
 */
@Component
public class ContactReader {

  private static final Logger log = LoggerFactory.getLogger(ContactReader.class);

  private final PiiService pii;
  private final ObjectMapper json;

  public ContactReader(PiiService pii, ObjectMapper json) {
    this.pii = pii;
    this.json = json;
  }

  public record Contact(String name, String phone, String email, String line1, String line2, String city, String state, String pincode, boolean readable) {
    static Contact unreadable() {
      return new Contact("(encrypted)", "", "", "", "", "", "", "", false);
    }

    public String firstName() {
      return readable ? name.split(" ")[0] : name;
    }
  }

  public Contact read(ShopOrder o) {
    String raw;
    if (o.getPii() != null) {
      var cipher = pii.cipher();
      if (cipher.isEmpty()) {
        return Contact.unreadable();
      }
      try {
        raw = cipher.get().open(o.getPii(), "order:" + o.getId());
      } catch (PiiException e) {
        log.warn("could not open contact details for order {}: {}", o.getId(), e.getMessage());
        return Contact.unreadable();
      }
    } else if (o.getAddress() != null) {
      raw = o.getAddress();
    } else {
      return Contact.unreadable();
    }
    try {
      JsonNode a = json.readTree(raw);
      String phone = text(a, "phone").isBlank() && o.getPhone() != null ? o.getPhone() : text(a, "phone");
      return new Contact(text(a, "name"), phone, text(a, "email"), text(a, "line1"), text(a, "line2"), text(a, "city"), text(a, "state"), text(a, "pincode"), true);
    } catch (Exception e) {
      return Contact.unreadable();
    }
  }

  private static String text(JsonNode n, String field) {
    JsonNode v = n.get(field);
    return v == null || v.isNull() ? "" : v.asText();
  }
}
