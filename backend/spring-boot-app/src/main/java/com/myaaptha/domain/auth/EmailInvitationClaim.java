package com.myaaptha.domain.auth;

import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.platform.state.EphemeralState;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.*;
import org.springframework.http.*;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Claims only pre-existing ACCOUNT invitations; never resets an active account. */
@RestController
@RequestMapping("/api/auth/email-invitation")
public class EmailInvitationClaim {
  private final UserRepository users;
  private final EphemeralState state;
  private final InvitationEmailSender mail;
  private final PasswordEncoder passwords;
  private final PhoneVerificationService phones;
  private final SecureRandom random = new SecureRandom();
  public EmailInvitationClaim(UserRepository users, EphemeralState state, InvitationEmailSender mail,
      PasswordEncoder passwords, PhoneVerificationService phones) {
    this.users=users; this.state=state; this.mail=mail; this.passwords=passwords; this.phones=phones;
  }
  public record Start(@NotBlank @Email @Size(max=254) String email) {}
  public record Finish(@NotBlank @Email @Size(max=254) String email,
      @NotBlank @Pattern(regexp="[0-9]{6}") String code,
      @NotBlank @Pattern(regexp="[A-Za-z0-9_]{3,40}") String username,
      @NotBlank @Size(min=8,max=128) String password) {}
  @GetMapping("/policy") public Map<String,Object> policy() {
    return Map.of("configured",configured(),"codeLifetimeMinutes",10);
  }
  private boolean configured() { return mail.configured() && !phones.required(); }
  private void available() {
    if(!configured()) throw error(HttpStatus.SERVICE_UNAVAILABLE,"Email invitation sign-in is awaiting email service setup. Your existing tree entry is safe.");
  }
  private String email(String value) { return value.trim().toLowerCase(Locale.ROOT); }
  private String hash(String value) {
    try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
    catch(Exception failure) { throw new IllegalStateException(failure); }
  }
  private String key(String email) { return "email-invitation:"+hash(email); }
  private boolean eligible(com.myaaptha.domain.user.model.UserEntity user) {
    return "INVITED".equals(user.getAccountStatus()) && "ACCOUNT".equals(user.getIdentityType())
        && "USER".equals(user.getRole()) && user.getGuardianUserId()==null;
  }
  @PostMapping("/start") public ResponseEntity<Void> start(@Valid @RequestBody Start input,HttpServletRequest request) {
    available(); String address=email(input.email()); String key=key(address);
    if(state.increment("email-invite-ip:"+hash(request.getRemoteAddr()),Duration.ofHours(1))>10
        || state.increment(key+":send",Duration.ofHours(1))>3)
      throw error(HttpStatus.TOO_MANY_REQUESTS,"Please wait before requesting another email code.");
    var user=users.findByEmail(address).filter(this::eligible).orElse(null);
    // Same public response for absent, active, managed and invited addresses.
    if(user!=null) {
      String code=String.format(Locale.ROOT,"%06d",random.nextInt(1_000_000));
      String salt=UUID.randomUUID().toString();
      String challenge=user.getId()+":"+salt+":"+hash(salt+":"+address+":"+code);
      state.put(key,challenge,Duration.ofMinutes(10));
      try { mail.send(address,code,salt); }
      catch(RuntimeException failure) { state.deleteIfValue(key,challenge); throw error(HttpStatus.SERVICE_UNAVAILABLE,"Email delivery is temporarily unavailable. Please try again later."); }
    }
    return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).build();
  }
  @PostMapping("/claim") @Transactional
  public ResponseEntity<Void> claim(@Valid @RequestBody Finish input) {
    available(); String address=email(input.email()),key=key(address);
    if(state.increment(key+":attempt",Duration.ofMinutes(10))>5)
      throw error(HttpStatus.TOO_MANY_REQUESTS,"Too many code attempts. Please wait 10 minutes.");
    if(!input.password().matches(".*[A-Za-z].*") || !input.password().matches(".*[0-9].*"))
      throw error(HttpStatus.BAD_REQUEST,"Use letters and numbers in your password.");
    String challenge=state.get(key);
    if(challenge==null) throw invalid();
    String[] parts=challenge.split(":",3);
    if(parts.length!=3 || !MessageDigest.isEqual(parts[2].getBytes(StandardCharsets.UTF_8),
        hash(parts[1]+":"+address+":"+input.code()).getBytes(StandardCharsets.UTF_8))) throw invalid();
    var user=users.lockForTreeEdit(Long.valueOf(parts[0])).filter(this::eligible)
        .filter(value->address.equals(value.getEmail())).orElseThrow(this::invalid);
    // Account locking and atomic challenge consumption prevent concurrent claims.
    if(users.findByUsernameIgnoreCase(input.username()).isPresent())
      throw error(HttpStatus.CONFLICT,"Choose another username.");
    String encoded=passwords.encode(input.password());
    if(!state.deleteIfValue(key,challenge)) throw invalid();
    user.setUsername(input.username()); user.setPasswordHash(encoded);
    user.setAccountStatus("ACTIVE"); user.setClaimStatus("EMAIL_VERIFIED");
    user.setEmailVerified(true);
    // Email verification does not assert ownership of the supplied phone number.
    user.setPhoneVerified(false); users.saveAndFlush(user);
    return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
  }
  private ResponseStatusException invalid() { return error(HttpStatus.BAD_REQUEST,"The code is invalid or expired. Request a new code if needed."); }
  private ResponseStatusException error(HttpStatus status,String message) { return new ResponseStatusException(status,message); }
}
