package com.snagzo.ops.web;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** The React app's routes all load index.html; the app's router takes it from there. */
@Controller
public class SpaController {

  @GetMapping({"/", "/login", "/dashboard", "/orders", "/orders/{id}", "/reviews", "/listing", "/referrals", "/users"})
  public String app() {
    return "forward:/index.html";
  }
}
