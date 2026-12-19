package com.snagzo.ops.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.snagzo.ops.support.PostgresIT;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

class AuthFlowIT extends PostgresIT {

  private MvcResult signIn(String password) throws Exception {
    return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
        .content("{\"email\":\"" + OWNER_EMAIL + "\",\"password\":\"" + password + "\"}")).andReturn();
  }

  private MvcResult refresh(Cookie rt) throws Exception {
    return mvc.perform(post("/api/auth/refresh").cookie(rt).header("X-Requested-With", "snagzo-ops")).andReturn();
  }

  @Test
  void signsInAndSetsAStrictHttpOnlyRefreshCookie() throws Exception {
    mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\":\"" + OWNER_EMAIL.toUpperCase() + "\",\"password\":\"" + OWNER_PASSWORD + "\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.user.role").value("OWNER"))
        .andExpect(jsonPath("$.accessToken").isString())
        .andExpect(cookie().httpOnly("snagzo_ops_rt", true))
        .andExpect(cookie().path("snagzo_ops_rt", "/api/auth"));
  }

  @Test
  void refusesAWrongPasswordWithoutSayingWhichPartWasWrong() throws Exception {
    MvcResult wrong = signIn("not the password");
    assertThat(wrong.getResponse().getStatus()).isEqualTo(401);
    MvcResult unknown = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
        .content("{\"email\":\"nobody@snagzo.test\",\"password\":\"whatever it is\"}")).andReturn();
    assertThat(unknown.getResponse().getStatus()).isEqualTo(401);
    assertThat(read(unknown.getResponse().getContentAsString()).get("detail").asText())
        .isEqualTo(read(wrong.getResponse().getContentAsString()).get("detail").asText());
  }

  @Test
  void locksTheAccountAfterFiveWrongPasswords() throws Exception {
    for (int i = 0; i < 5; i++) {
      assertThat(signIn("wrong password " + i).getResponse().getStatus()).isEqualTo(401);
    }
    assertThat(signIn(OWNER_PASSWORD).getResponse().getStatus()).isEqualTo(401);
    Boolean locked = jdbc.sql("select locked_until > now() + interval '14 minutes' from ops_users where email = :e")
        .param("e", OWNER_EMAIL).query(Boolean.class).single();
    assertThat(locked).as("locked for about 15 minutes").isTrue();
  }

  @Test
  void rotatesTheRefreshTokenAndRevokesTheFamilyWhenAnOldOneIsReused() throws Exception {
    Cookie first = signIn(OWNER_PASSWORD).getResponse().getCookie("snagzo_ops_rt");

    MvcResult rotated = refresh(first);
    assertThat(rotated.getResponse().getStatus()).isEqualTo(200);
    Cookie second = rotated.getResponse().getCookie("snagzo_ops_rt");
    assertThat(second.getValue()).isNotEqualTo(first.getValue());

    // Someone replays the first token (stolen?): refused, and the whole family is revoked.
    assertThat(refresh(first).getResponse().getStatus()).isEqualTo(401);
    assertThat(refresh(second).getResponse().getStatus()).isEqualTo(401);
  }

  @Test
  void refreshNeedsTheAppHeaderSoAnotherSiteCannotTriggerIt() throws Exception {
    Cookie rt = signIn(OWNER_PASSWORD).getResponse().getCookie("snagzo_ops_rt");
    assertThat(mvc.perform(post("/api/auth/refresh").cookie(rt)).andReturn().getResponse().getStatus()).isIn(400, 401, 403);
  }

  @Test
  void signedOutRequestsGet401AndTokensWorkForMe() throws Exception {
    mvc.perform(get("/api/orders")).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + ownerToken()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.email").value(OWNER_EMAIL));
  }

  @Test
  void packersCannotReachOwnerScreens() throws Exception {
    String packer = packerToken();
    mvc.perform(get("/api/dashboard").header("Authorization", "Bearer " + packer)).andExpect(status().isForbidden());
    mvc.perform(get("/api/users").header("Authorization", "Bearer " + packer)).andExpect(status().isForbidden());
    mvc.perform(get("/api/reviews").header("Authorization", "Bearer " + packer)).andExpect(status().isForbidden());
    mvc.perform(get("/api/orders").header("Authorization", "Bearer " + packer)).andExpect(status().isOk());
  }

  @Test
  void aDeactivatedPackerIsSignedOut() throws Exception {
    String packer = packerToken();
    String id = jdbc.sql("select id::text from ops_users where role = 'PACKER'").query(String.class).single();
    mvc.perform(post("/api/users/" + id + "/deactivate").header("Authorization", "Bearer " + ownerToken())).andExpect(status().isOk());
    mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + packer)).andExpect(status().isUnauthorized());
  }
}
