package com.myaaptha.domain.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.Map;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
public class OtpAccessController {
  private final OtpAccess access;private final AuthService auth;
  public OtpAccessController(OtpAccess access,AuthService auth){this.access=access;this.auth=auth;}
  public record Start(@NotBlank @Pattern(regexp="EMAIL|SMS") String channel,
      @NotBlank @Pattern(regexp="REGISTER|LOGIN|RECOVER") String purpose,@NotBlank @Size(max=254) String destination){}
  public record Complete(@NotBlank @Pattern(regexp="[a-f0-9-]{36}") String challengeId,
      @NotBlank @Pattern(regexp="[0-9]{6}") String code,@Size(max=64) String username,
      @Size(max=128) String password,@Size(max=100) String name,
      @Pattern(regexp=com.myaaptha.domain.user.MotherTongue.CODES) String motherTongue){}
  public record Setup(@NotBlank @Pattern(regexp="[a-f0-9-]{36}") String setupTicket,@NotBlank @Size(max=64) String username,@NotBlank @Size(max=128) String password,@Size(max=100) String name,@Pattern(regexp=com.myaaptha.domain.user.MotherTongue.CODES) String motherTongue){}
  @PostMapping("/api/auth/otp/registration-route") public ResponseEntity<?> route(@Valid @RequestBody Complete input){return response(access.resolveRegistration(input.challengeId(),input.code()));}
  @PostMapping("/api/auth/otp/registration-setup") public ResponseEntity<?> setup(@Valid @RequestBody Setup input){return response(Map.of("userId",access.registerSetup(input.setupTicket(),input.username(),input.password(),input.name(),input.motherTongue())));}
  public record Channel(@NotBlank @Pattern(regexp="EMAIL|SMS") String channel){}
  @GetMapping("/api/auth/otp/policy") public ResponseEntity<?> policy(){return response(access.policy());}
  @PostMapping("/api/auth/otp/start") public ResponseEntity<?> start(@Valid @RequestBody Start input,HttpServletRequest request){return response(Map.of("challengeId",access.start(input.channel(),input.purpose(),input.destination(),request.getRemoteAddr(),null),"expiryMinutes","SMS".equals(input.channel())?5:10));}
  @PostMapping("/api/auth/otp/register") public ResponseEntity<?> register(@Valid @RequestBody Complete input){return response(Map.of("userId",access.register(input.challengeId(),input.code(),input.username(),input.password(),input.name(),input.motherTongue())));}
  @PostMapping("/api/auth/otp/login") @org.springframework.transaction.annotation.Transactional public ResponseEntity<?> login(@Valid @RequestBody Complete input){return response(auth.verifiedMemberSession(access.login(input.challengeId(),input.code())));}
  @PostMapping("/api/auth/otp/recover") public ResponseEntity<?> recover(@Valid @RequestBody Complete input){access.recover(input.challengeId(),input.code(),input.password());return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();}
  @PostMapping("/api/account/contact-verification/start") public ResponseEntity<?> ownStart(Principal principal,@Valid @RequestBody Channel input,HttpServletRequest request){
    String session=principal instanceof org.springframework.security.core.Authentication a&&a.getDetails() instanceof String sid?sid:null;
    return response(Map.of("challengeId",access.startOwn(Long.valueOf(principal.getName()),input.channel(),request.getRemoteAddr(),session),"expiryMinutes","SMS".equals(input.channel())?5:10));
  }
  @PostMapping("/api/account/contact-verification/complete") public ResponseEntity<?> ownComplete(Principal principal,@Valid @RequestBody Complete input){access.verifyOwn(Long.valueOf(principal.getName()),input.challengeId(),input.code());return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();}
  private ResponseEntity<?> response(Object value){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value);}
}
