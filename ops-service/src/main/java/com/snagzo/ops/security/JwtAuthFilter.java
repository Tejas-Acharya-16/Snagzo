package com.snagzo.ops.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Reads "Authorization: Bearer <token>" and, if the token is valid, signs the request in as that user. */
@Component
public class JwtAuthFilter extends OncePerRequestFilter {

  private final JwtService jwt;

  public JwtAuthFilter(JwtService jwt) {
    this.jwt = jwt;
  }

  @Override
  protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
      throws ServletException, IOException {
    String header = req.getHeader("Authorization");
    if (header != null && header.startsWith("Bearer ")) {
      jwt.parse(header.substring(7).trim()).ifPresent(c -> {
        Actor actor = new Actor(c.userId(), c.email(), c.role());
        var auth = new UsernamePasswordAuthenticationToken(actor, null, List.of(new SimpleGrantedAuthority(c.role().authority())));
        SecurityContextHolder.getContext().setAuthentication(auth);
      });
    }
    chain.doFilter(req, res);
  }
}
