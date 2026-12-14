package com.myaaptha.domain.user;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.security.Principal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/account/mother-tongue")
public class MotherTongueController {
  private final UserRepository users;

  public MotherTongueController(UserRepository users) {
    this.users = users;
  }

  public record Preference(@NotBlank @Pattern(regexp = MotherTongue.CODES) String motherTongue) {}

  @GetMapping
  public Preference get(Principal principal) {
    return new Preference(users.findById(Long.valueOf(principal.getName()))
        .orElseThrow().getMotherTongue());
  }

  @PutMapping
  @Transactional
  public Preference update(Principal principal, @Valid @RequestBody Preference input) {
    var user = users.lockForTreeEdit(Long.valueOf(principal.getName())).orElseThrow();
    user.setMotherTongue(input.motherTongue());
    return input;
  }
}
