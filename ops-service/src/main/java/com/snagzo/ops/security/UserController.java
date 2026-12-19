package com.snagzo.ops.security;

import com.snagzo.ops.common.ConflictException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The owner adds and removes back-office accounts, for example someone at the shop who packs parcels. */
@RestController
@RequestMapping("/api/users")
@PreAuthorize("hasRole('OWNER')")
public class UserController {

  private final UserService service;

  public UserController(UserService service) {
    this.service = service;
  }

  public record NewUser(@NotBlank @Email @Size(max = 120) String email,
                        @NotBlank @Size(max = 40) String name,
                        @NotBlank @Size(min = 12, max = 200, message = "Use at least 12 characters") String password,
                        @NotNull Role role) {}

  @GetMapping
  public List<AuthController.UserView> list() {
    return service.list();
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public AuthController.UserView create(@Valid @RequestBody NewUser body) {
    return service.create(body);
  }

  @PostMapping("/{id}/deactivate")
  public AuthController.UserView deactivate(@PathVariable UUID id) {
    if (id.equals(Actor.current().id())) {
      throw new ConflictException("You cannot deactivate your own account.");
    }
    return service.deactivate(id);
  }
}
