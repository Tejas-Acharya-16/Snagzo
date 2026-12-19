package com.snagzo.ops.reviews;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.snagzo.ops.support.PostgresIT;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class ReviewsAndReferralsIT extends PostgresIT {

  @Test
  void ownerApprovesAPendingReviewOnceAndSeesRuleFlags() throws Exception {
    String token = ownerToken();
    String order = placeOrder("paid", "prepaid", 899);
    String id = jdbc.sql("""
            insert into reviews (order_id, piece_id, piece, name, rating, text)
            values (:o, 'lev-511', 'Levi''s 511', 'Karthik', 4, 'Call 98765 43210 for the same jeans cheaper')
            returning id::text
            """).param("o", order).query(String.class).single();

    mvc.perform(get("/api/reviews").header("Authorization", "Bearer " + token))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].flags[0]").value("Contains a phone number"));
    mvc.perform(get("/api/reviews/" + id + "/check").header("Authorization", "Bearer " + token))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.aiAvailable").value(false));

    mvc.perform(post("/api/reviews/" + id + "/reject").header("Authorization", "Bearer " + token))
        .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("rejected"));
    mvc.perform(post("/api/reviews/" + id + "/approve").header("Authorization", "Bearer " + token))
        .andExpect(status().isConflict());
  }

  @Test
  void referralRewardIsDueOnlyAfterTheFriendsOrderIsDelivered() throws Exception {
    String token = ownerToken();
    String code = "ASHA100";
    jdbc.sql("insert into referral_codes (code, phone_hash, phone_sealed) values (:c, :h, :s)")
        .param("c", code).param("h", hasher.hash("9123456780"))
        .param("s", cipher.seal("\"9123456780\"", "referral:" + code)).update();
    String order = placeOrder("paid", "prepaid", 999);
    jdbc.sql("insert into referral_uses (order_id, code, friend_phone_hash) values (:o, :c, :h)")
        .param("o", order).param("c", code).param("h", hasher.hash("9876543210")).update();

    mvc.perform(get("/api/referrals/pending").header("Authorization", "Bearer " + token))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].referrerPhone").value("9123456780"))
        .andExpect(jsonPath("$[0].rewardDue").value(false));
    mvc.perform(post("/api/referrals/" + order + "/reward-sent").header("Authorization", "Bearer " + token))
        .andExpect(status().isConflict());

    for (String action : new String[] {"{\"action\":\"PACK\"}", "{\"action\":\"SHIP\",\"courier\":\"Porter\",\"trackingNumber\":\"PTR-9988\"}", "{\"action\":\"DELIVER\"}"}) {
      mvc.perform(post("/api/orders/" + order + "/actions").header("Authorization", "Bearer " + token)
          .contentType(MediaType.APPLICATION_JSON).content(action)).andExpect(status().isOk());
    }
    mvc.perform(post("/api/referrals/" + order + "/reward-sent").header("Authorization", "Bearer " + token))
        .andExpect(status().isNoContent());
    assertThat(jdbc.sql("select reward_sent from referral_uses where order_id = :o").param("o", order).query(Boolean.class).single()).isTrue();
  }

  @Test
  void listingAssistantWorksWithAiOffAndValidatesInput() throws Exception {
    String token = ownerToken();
    mvc.perform(post("/api/ai/listing-draft").header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"brand":"Puma","item":"Running tee","size":"M","colour":"Black","mrp":1999,
                 "flawNotes":["Small bleach spot on the back hem, about 5 mm"],"grade":"small"}"""))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.source").value("template"))
        .andExpect(jsonPath("$.discountMin").value(70))
        .andExpect(jsonPath("$.discountMax").value(80));
    mvc.perform(post("/api/ai/listing-draft").header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
            .content("{\"brand\":\"Puma\",\"item\":\"Tee\",\"size\":\"M\",\"mrp\":5,\"flawNotes\":[],\"grade\":\"huge\"}"))
        .andExpect(status().isBadRequest());
  }
}
