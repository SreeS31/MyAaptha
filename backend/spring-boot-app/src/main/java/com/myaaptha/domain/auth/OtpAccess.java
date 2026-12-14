package com.myaaptha.domain.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.domain.user.model.UserEntity;
import com.myaaptha.platform.security.FieldEncryption;
import com.myaaptha.platform.state.EphemeralState;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Duration;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** A code is bound to one recipient, action, account snapshot and single use. */
@Service
public class OtpAccess {
  private final UserRepository users;private final EphemeralState state;private final InvitationEmailSender email;
  private final Msg91Otp sms;private final ObjectMapper json;private final FieldEncryption encryption;
  private final PasswordEncoder passwords;private final AuthTokenRepository sessions;
  private final boolean enabled;private final int smsDailyLimit;private final SecureRandom random=new SecureRandom();
  public OtpAccess(UserRepository users,EphemeralState state,InvitationEmailSender email,Msg91Otp sms,
      ObjectMapper json,FieldEncryption encryption,PasswordEncoder passwords,AuthTokenRepository sessions,
      @Value("${MYAAPTHA_VERIFIED_ACCESS_ENABLED:false}") boolean enabled,
      @Value("${MYAAPTHA_SMS_DAILY_LIMIT:100}") int smsDailyLimit){
    this.users=users;this.state=state;this.email=email;this.sms=sms;this.json=json;this.encryption=encryption;
    this.passwords=passwords;this.sessions=sessions;this.enabled=enabled;this.smsDailyLimit=smsDailyLimit;
  }
  public record Challenge(String id,String channel,String purpose,String destination,Long userId,String snapshot,String digest){}
  public Map<String,Object> policy(){return Map.of("enabled",enabled,"email",enabled&&email.configured(),"sms",enabled&&sms.configured(),"expiryMinutes",10,"smsExpiryMinutes",5,"smsPurposes",enabled?sms.purposes():List.of());}
  private ResponseStatusException error(HttpStatus status,String message){return new ResponseStatusException(status,message);}
  private ResponseStatusException invalid(){return error(HttpStatus.BAD_REQUEST,"The code is invalid, expired or no longer eligible. Request a fresh code for this action.");}
  private String hash(String value){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));}catch(Exception failure){throw new IllegalStateException(failure);}}
  private String destination(String channel,String input){
    String value=input==null?"":input.trim();
    if("EMAIL".equals(channel)){
      value=value.toLowerCase(Locale.ROOT);if(value.length()>254||!value.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))throw error(HttpStatus.BAD_REQUEST,"Enter a valid email address.");
    }else if("SMS".equals(channel)){
      value=value.replaceAll("[ ()-]","");if(value.matches("[0-9]{10}"))value="+91"+value;
      if(!value.matches("\\+[1-9][0-9]{7,14}"))throw error(HttpStatus.BAD_REQUEST,"Enter a mobile number with country code.");
    }else throw error(HttpStatus.BAD_REQUEST,"Choose SMS or email.");
    return value;
  }
  private void available(String channel,String purpose){
    if(!enabled||!("EMAIL".equals(channel)?email.configured():"SMS".equals(channel)&&sms.configured(purpose)))
      throw error(HttpStatus.SERVICE_UNAVAILABLE,"This verification channel is not configured yet.");
  }
  private Optional<UserEntity> account(String channel,String address){return "EMAIL".equals(channel)?users.findByEmail(address):users.findByPhoneNumber(address);}
  private String snapshot(UserEntity user){return hash(user.getPasswordHash()+":"+user.getAccountStatus()+":"+user.getRole()+":"+user.getEmail()+":"+user.getPhoneNumber());}
  private boolean member(UserEntity user){return "USER".equals(user.getRole())&&"ACCOUNT".equals(user.getIdentityType())&&user.getGuardianUserId()==null;}
  private boolean eligible(UserEntity user,String channel,String purpose){
    if(!member(user))return false;
    if("REGISTER".equals(purpose))return "INVITED".equals(user.getAccountStatus())||"ACTIVE".equals(user.getAccountStatus());
    return "ACTIVE".equals(user.getAccountStatus())&&("VERIFY".equals(purpose)||("EMAIL".equals(channel)?user.isEmailVerified():user.isPhoneVerified()));
  }
  public String start(String channel,String purpose,String input,String ip,Long principal){
    available(channel,purpose);String address=destination(channel,input);
    if(!Set.of("REGISTER","LOGIN","RECOVER","VERIFY").contains(purpose)||"VERIFY".equals(purpose)&&principal==null)throw invalid();
    if(state.increment("otp-ip:"+hash(ip),Duration.ofHours(1))>10||state.increment("otp-send:"+hash(address),Duration.ofHours(1))>3)
      throw error(HttpStatus.TOO_MANY_REQUESTS,"Please wait before requesting another code.");
    var user=account(channel,address).orElse(null);
    if("VERIFY".equals(purpose)&&(user==null||!user.getId().equals(principal)))throw invalid();
    boolean send=user==null?"REGISTER".equals(purpose):eligible(user,channel,purpose);
    String id=UUID.randomUUID().toString(),code=String.format(Locale.ROOT,"%06d",random.nextInt(1_000_000));
    var challenge=new Challenge(id,channel,purpose,address,user==null?null:user.getId(),user==null?"":snapshot(user),hash(id+":"+code));
    String encoded;try{encoded=encryption.encrypt(json.writeValueAsString(challenge));}catch(Exception failure){throw new IllegalStateException("Could not prepare verification");}
    // Dummy challenge has identical public shape but cannot complete or expose account existence.
    if(!send)encoded="ineligible";
    Duration lifetime=Duration.ofMinutes("SMS".equals(channel)?5:10);
    state.put("otp-code:"+id,encoded,lifetime);
    if(send){
      state.put("otp-latest:"+hash(address),id,lifetime);
      try{
        if("EMAIL".equals(channel))email.sendAccess(address,code,id,purpose);
        else {
          if(state.increment("otp-sms-budget",Duration.ofDays(1))>smsDailyLimit)throw error(HttpStatus.TOO_MANY_REQUESTS,"SMS daily allowance reached. Try email.");
          sms.send(address,code,purpose);
        }
      }catch(RuntimeException failure){
        state.deleteIfValue("otp-code:"+id,encoded);state.deleteIfValue("otp-latest:"+hash(address),id);
        if(failure instanceof ResponseStatusException status)throw status;
        throw error(HttpStatus.SERVICE_UNAVAILABLE,"Code delivery is temporarily unavailable. Please try again later.");
      }
    }
    return id;
  }
  @Transactional public String startOwn(Long principal,String channel,String ip,String sessionId){
    var user=users.lockForTreeEdit(principal).orElseThrow(this::invalid);
    if(sessionId==null||!sessions.activeSession(sessionId,principal,user.getRole(),java.time.Instant.now()))
      throw error(HttpStatus.UNAUTHORIZED,"Sign in again before verifying a changed contact.");
    return start(channel,"VERIFY","EMAIL".equals(channel)?user.getEmail():user.getPhoneNumber(),ip,principal);
  }
  private Challenge check(String id,String code,String purpose,Long principal){
    if(id==null||!id.matches("[a-f0-9-]{36}")||code==null||!code.matches("[0-9]{6}"))throw invalid();
    String key="otp-code:"+id,encoded=state.get(key);
    if(encoded==null||encoded.equals("ineligible"))throw invalid();
    Challenge c;try{c=json.readValue(encryption.decrypt(encoded),Challenge.class);}catch(Exception failure){throw invalid();}
    available(c.channel(),c.purpose());
    if(!purpose.equals(c.purpose())||"VERIFY".equals(purpose)&&!Objects.equals(c.userId(),principal))throw invalid();
    if(state.increment("otp-try:"+id,Duration.ofMinutes(10))>5||state.increment("otp-try-recipient:"+hash(c.destination()),Duration.ofMinutes(10))>10)
      throw error(HttpStatus.TOO_MANY_REQUESTS,"Too many verification attempts. Please wait 10 minutes.");
    if(!id.equals(state.get("otp-latest:"+hash(c.destination()))))throw invalid();
    if(c.userId()!=null){
      var user=users.lockForTreeEdit(c.userId()).orElseThrow(this::invalid);
      if(!eligible(user,c.channel(),purpose)||!snapshot(user).equals(c.snapshot())||!c.destination().equals("EMAIL".equals(c.channel())?user.getEmail():user.getPhoneNumber()))throw invalid();
    }else if(!"REGISTER".equals(purpose)||account(c.channel(),c.destination()).isPresent())throw invalid();
    boolean valid=MessageDigest.isEqual(c.digest().getBytes(StandardCharsets.UTF_8),hash(id+":"+code).getBytes(StandardCharsets.UTF_8));
    if(!valid)throw invalid();
    if(!state.deleteIfValue("otp-latest:"+hash(c.destination()),id))throw invalid();
    if(!state.deleteIfValue(key,encoded))throw invalid();
    return c;
  }
  private String password(String value){if(value==null||value.length()<8||value.length()>128||!value.matches(".*[A-Za-z].*")||!value.matches(".*[0-9].*"))throw error(HttpStatus.BAD_REQUEST,"Use 8–128 characters, including letters and numbers.");return passwords.encode(value);}
  public record RegistrationRoute(String action,String setupTicket,boolean savedConnection){}
  @Transactional public RegistrationRoute resolveRegistration(String id,String code){
    var c=check(id,code,"REGISTER",null);
    if(c.userId()!=null&&"ACTIVE".equals(users.findById(c.userId()).orElseThrow(this::invalid).getAccountStatus()))
      return new RegistrationRoute("SIGN_IN",null,false);
    String ticket=UUID.randomUUID().toString();
    try{state.put("otp-setup:"+ticket,encryption.encrypt(json.writeValueAsString(c)),Duration.ofMinutes(10));}
    catch(Exception failure){throw new IllegalStateException("Could not prepare account setup");}
    return new RegistrationRoute("SETUP",ticket,c.userId()!=null);
  }
  private Challenge setup(String ticket){
    if(ticket==null||!ticket.matches("[a-f0-9-]{36}"))throw invalid();
    String key="otp-setup:"+ticket,encoded=state.get(key);if(encoded==null)throw invalid();
    Challenge c;try{c=json.readValue(encryption.decrypt(encoded),Challenge.class);}catch(Exception failure){throw invalid();}
    available(c.channel(),"REGISTER");
    if(c.userId()!=null){var u=users.lockForTreeEdit(c.userId()).orElseThrow(this::invalid);
      if(!member(u)||!"INVITED".equals(u.getAccountStatus())||!snapshot(u).equals(c.snapshot()))throw invalid();
    }else if(account(c.channel(),c.destination()).isPresent())throw invalid();
    if(!state.deleteIfValue(key,encoded))throw invalid();return c;
  }
  @Transactional public Long registerSetup(String ticket,String username,String secret,String name){return registerSetup(ticket,username,secret,name,null);}
  @Transactional public Long registerSetup(String ticket,String username,String secret,String name,String motherTongue){
    return registerInternal(null,null,ticket,username,secret,name,motherTongue);
  }
  @Transactional public Long register(String id,String code,String username,String secret,String name){
    return register(id,code,username,secret,name,null);
  }
  @Transactional public Long register(String id,String code,String username,String secret,String name,String motherTongue){
    return registerInternal(id,code,null,username,secret,name,motherTongue);
  }
  private Long registerInternal(String id,String code,String ticket,String username,String secret,String name,String motherTongue){
    if(username==null||!username.matches("[A-Za-z0-9._-]{3,64}"))throw error(HttpStatus.BAD_REQUEST,"Choose a valid username.");
    if(users.findByUsernameIgnoreCase(username).isPresent())throw error(HttpStatus.CONFLICT,"Choose another username.");
    String encoded=password(secret);var c=ticket==null?check(id,code,"REGISTER",null):setup(ticket);
    var user=c.userId()==null?new UserEntity():users.lockForTreeEdit(c.userId()).orElseThrow(this::invalid);
    if(c.userId()!=null&&!"INVITED".equals(user.getAccountStatus()))throw error(HttpStatus.CONFLICT,"Your account is ready. Sign in or reset your password.");
    if(motherTongue!=null)user.setMotherTongue(motherTongue);
    user.setUsername(username);user.setPasswordHash(encoded);user.setAccountStatus("ACTIVE");
    if("EMAIL".equals(c.channel())){user.setEmail(c.destination());user.setEmailVerified(true);user.setClaimStatus("EMAIL_VERIFIED");}
    else {user.setPhoneNumber(c.destination());user.setPhoneVerified(true);if(c.userId()!=null)user.setClaimStatus("CLAIMED");}
    if(c.userId()==null&&name!=null&&!name.isBlank()){if(name.length()>100)throw error(HttpStatus.BAD_REQUEST,"Name is too long.");user.setFirstName(name.trim());}
    return users.saveAndFlush(user).getId();
  }
  @Transactional public Long login(String id,String code){return check(id,code,"LOGIN",null).userId();}
  @Transactional public void recover(String id,String code,String secret){
    String encoded=password(secret);var c=check(id,code,"RECOVER",null);
    var user=users.lockForTreeEdit(c.userId()).orElseThrow(this::invalid);user.setPasswordHash(encoded);users.saveAndFlush(user);
    sessions.deleteByUserIdAndTokenType(user.getId(),"refresh");
  }
  @Transactional public void verifyOwn(Long principal,String id,String code){
    var c=check(id,code,"VERIFY",principal);var user=users.lockForTreeEdit(principal).orElseThrow(this::invalid);
    if("EMAIL".equals(c.channel()))user.setEmailVerified(true);else user.setPhoneVerified(true);users.saveAndFlush(user);
  }
}
