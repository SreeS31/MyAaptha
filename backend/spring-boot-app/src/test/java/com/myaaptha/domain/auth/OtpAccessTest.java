package com.myaaptha.domain.auth;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.*;
import com.myaaptha.domain.user.*;
import com.myaaptha.domain.user.model.UserEntity;
import com.myaaptha.platform.state.EphemeralState;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.*;

@SpringBootTest(properties="MYAAPTHA_VERIFIED_ACCESS_ENABLED=true") @AutoConfigureMockMvc
class OtpAccessTest {
  @Autowired MockMvc mvc;@Autowired ObjectMapper json;@Autowired UserRepository users;@Autowired PasswordEncoder encoder;@Autowired EphemeralState state;
  @Autowired OtpAccess access;
  @MockitoBean InvitationEmailSender email;@MockitoBean Msg91Otp sms;
  Map<String,String> codes=new ConcurrentHashMap<>();String ip;
  @BeforeEach void setup(){ip="otp-"+UUID.randomUUID();when(email.configured()).thenReturn(true);when(sms.configured()).thenReturn(true);when(sms.configured(anyString())).thenReturn(true);when(sms.purposes()).thenReturn(List.of("REGISTER","LOGIN","RECOVER","VERIFY"));
    doAnswer(call->{codes.put(call.getArgument(0),call.getArgument(1));return null;}).when(email).sendAccess(anyString(),anyString(),anyString(),anyString());
    doAnswer(call->{codes.put(call.getArgument(0),call.getArgument(1));return null;}).when(sms).send(anyString(),anyString(),anyString());
  }
  String address(){return "otp-"+UUID.randomUUID()+"@example.test";}
  UserEntity person(String status,boolean verified){var u=new UserEntity();u.setUsername("otp_"+UUID.randomUUID());u.setEmail(address());u.setPhoneNumber("+17"+String.format("%012d",Math.abs(UUID.randomUUID().getLeastSignificantBits()%1000000000000L)));u.setPasswordHash(encoder.encode("PreviousSecret123"));u.setAccountStatus(status);u.setEmailVerified(verified);u.setPhoneVerified(verified);u.setFirstName("Existing name");return users.saveAndFlush(u);}
  ResultActions post(String path,Object body)throws Exception{return mvc.perform(postRequest(path).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));}
  org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder postRequest(String path){return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path).with(r->{r.setRemoteAddr(ip);return r;});}
  String start(String channel,String purpose,String destination)throws Exception{return json.readTree(post("/api/auth/otp/start",Map.of("channel",channel,"purpose",purpose,"destination",destination)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("challengeId").asText();}
  Map<String,Object> complete(String id,String destination){return new HashMap<>(Map.of("challengeId",id,"code",codes.get(destination)));}
  String passwordLogin(UserEntity u)throws Exception{return json.readTree(post("/api/auth/login",Map.of("identifier",u.getUsername(),"password","PreviousSecret123")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("accessToken").asText();}
  @Test void verifiedEmailRegistrationAndCookieLoginNeverExposeBearerTokensToBrowser()throws Exception{
    String address=address(),id=start("EMAIL","REGISTER",address);var input=complete(id,address);input.put("username","member_"+UUID.randomUUID().toString().replace("-",""));input.put("password","ChosenSecret123");input.put("motherTongue","te");
    post("/api/auth/otp/register",input).andExpect(status().isOk());var user=users.findByEmail(address).orElseThrow();assertThat(user.isEmailVerified()).isTrue();assertThat(user.getPhoneNumber()).isNull();assertThat(user.getMotherTongue()).isEqualTo("te");
    String loginId=start("EMAIL","LOGIN",address);mvc.perform(postRequest("/api/web-auth/otp-login").header("Origin","http://localhost:3000").header("X-MyAaptha-Web","1").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(complete(loginId,address))))
      .andExpect(status().isOk()).andExpect(header().exists("Set-Cookie")).andExpect(jsonPath("$.accessToken").doesNotExist()).andExpect(jsonPath("$.expiresIn").isNumber());
    post("/api/auth/otp/login",complete(loginId,address)).andExpect(status().isBadRequest());
  }
  @Test void motherTongueIsAnAccountOnlyPreference()throws Exception{
    String path="/api/account/mother-tongue";
    var user=person("ACTIVE",true);String token=passwordLogin(user);
    mvc.perform(get(path)).andExpect(status().isUnauthorized());
    mvc.perform(put(path).header("Authorization","Bearer "+token)
        .contentType(MediaType.APPLICATION_JSON).content("{\"motherTongue\":\"bn\"}"))
        .andExpect(status().isOk()).andExpect(jsonPath("$.motherTongue").value("bn"));
    mvc.perform(get(path).header("Authorization","Bearer "+token))
        .andExpect(status().isOk()).andExpect(jsonPath("$.motherTongue").value("bn"));
    assertThat(users.findById(user.getId()).orElseThrow().getMotherTongue()).isEqualTo("bn");
  }
  @Test void smsClaimsExistingInvitationWithoutCreatingAnotherPerson()throws Exception{
    var user=person("INVITED",false);String id=start("SMS","REGISTER",user.getPhoneNumber());var body=complete(id,user.getPhoneNumber());body.put("username","member_"+UUID.randomUUID().toString().replace("-",""));body.put("password","ChosenSecret123");body.put("name","Should not replace tree name");
    long before=users.count();post("/api/auth/otp/register",body).andExpect(status().isOk()).andExpect(jsonPath("$.userId").value(user.getId()));var saved=users.findById(user.getId()).orElseThrow();assertThat(users.count()).isEqualTo(before);assertThat(saved.isPhoneVerified()).isTrue();assertThat(saved.isEmailVerified()).isFalse();assertThat(saved.getFirstName()).isEqualTo("Existing name");
  }
  @Test void recoveryCodeCannotBeUsedForLoginAndPasswordResetRevokesExistingSessions()throws Exception{
    var user=person("ACTIVE",true);String token=passwordLogin(user);String id=start("EMAIL","RECOVER",user.getEmail());var body=complete(id,user.getEmail());
    post("/api/auth/otp/login",body).andExpect(status().isBadRequest());body.put("password","ReplacementSecret123");post("/api/auth/otp/recover",body).andExpect(status().isNoContent());
    mvc.perform(get("/api/auth/me").header("Authorization","Bearer "+token)).andExpect(status().isUnauthorized());
    assertThat(encoder.matches("ReplacementSecret123",users.findById(user.getId()).orElseThrow().getPasswordHash())).isTrue();
  }
  @Test void unverifiedSavedContactRequiresAuthenticatedVerificationBeforePasswordlessAccess()throws Exception{
    var user=person("ACTIVE",false);start("EMAIL","LOGIN",user.getEmail());assertThat(codes).doesNotContainKey(user.getEmail());
    String token=passwordLogin(user);String id=json.readTree(mvc.perform(postRequest("/api/account/contact-verification/start").header("Authorization","Bearer "+token).contentType(MediaType.APPLICATION_JSON).content("{\"channel\":\"EMAIL\"}")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("challengeId").asText();
    mvc.perform(postRequest("/api/account/contact-verification/complete").header("Authorization","Bearer "+token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(complete(id,user.getEmail())))).andExpect(status().isNoContent());
    assertThat(users.findById(user.getId()).orElseThrow().isEmailVerified()).isTrue();String loginId=start("EMAIL","LOGIN",user.getEmail());post("/api/auth/otp/login",complete(loginId,user.getEmail())).andExpect(status().isOk());
  }
  @Test void administratorManagedAndAbsentAccountsDoNotReceiveLoginOrRecoveryCodes()throws Exception{
    var admin=person("ACTIVE",true);admin.setRole("ADMIN");users.saveAndFlush(admin);var managed=person("MANAGED",false);managed.setIdentityType("MANAGED");users.saveAndFlush(managed);
    for(var user:List.of(admin,managed)){start("EMAIL","LOGIN",user.getEmail());start("EMAIL","RECOVER",user.getEmail());}
    start("EMAIL","LOGIN",address());verify(email,never()).sendAccess(anyString(),anyString(),anyString(),anyString());
  }
  @Test void resendingAndCredentialChangesInvalidatePreviousCodes()throws Exception{
    var user=person("ACTIVE",true);String first=start("EMAIL","LOGIN",user.getEmail());var old=complete(first,user.getEmail());String second=start("EMAIL","LOGIN",user.getEmail());
    post("/api/auth/otp/login",old).andExpect(status().isBadRequest());var valid=complete(second,user.getEmail());user.setPasswordHash(encoder.encode("ChangedPassword123"));users.saveAndFlush(user);post("/api/auth/otp/login",valid).andExpect(status().isBadRequest());
  }
  @Test void expiresAndLimitsWrongAttempts()throws Exception{
    var user=person("ACTIVE",true);String id=start("EMAIL","LOGIN",user.getEmail());String wrong=codes.get(user.getEmail()).equals("000000")?"111111":"000000";
    for(int i=0;i<5;i++)post("/api/auth/otp/login",Map.of("challengeId",id,"code",wrong)).andExpect(status().isBadRequest());post("/api/auth/otp/login",complete(id,user.getEmail())).andExpect(status().isTooManyRequests());
    var other=person("ACTIVE",true);String expired=start("EMAIL","LOGIN",other.getEmail());state.delete("otp-code:"+expired);post("/api/auth/otp/login",complete(expired,other.getEmail())).andExpect(status().isBadRequest());
  }
  @Test void verifiedModeBlocksUnverifiedLegacyRegistration()throws Exception{
    post("/api/users",Map.of("username","unverified_bypass","phoneNumber","+15555551001","password","Secret12345")).andExpect(status().isBadRequest());
  }
  @Test void registrationRoutesOnlyAfterProofAndNeverOverwritesAnExistingAccount()throws Exception{
    var existing=person("ACTIVE",false);String previous=existing.getPasswordHash();String id=start("EMAIL","REGISTER",existing.getEmail());
    post("/api/auth/otp/registration-route",Map.of("challengeId",id,"code","not-a-code")).andExpect(status().isBadRequest());
    post("/api/auth/otp/registration-route",complete(id,existing.getEmail())).andExpect(status().isOk()).andExpect(jsonPath("$.action").value("SIGN_IN")).andExpect(jsonPath("$.setupTicket").isEmpty());
    assertThat(users.findById(existing.getId()).orElseThrow().getPasswordHash()).isEqualTo(previous);
    var pending=person("INVITED",false);String claim=start("SMS","REGISTER",pending.getPhoneNumber());
    var route=json.readTree(post("/api/auth/otp/registration-route",complete(claim,pending.getPhoneNumber())).andExpect(status().isOk()).andExpect(jsonPath("$.savedConnection").value(true)).andReturn().getResponse().getContentAsString());
    var body=Map.of("setupTicket",route.path("setupTicket").asText(),"username","joined_"+UUID.randomUUID(),"password","ChosenSecret123");
    post("/api/auth/otp/registration-setup",body).andExpect(status().isOk()).andExpect(jsonPath("$.userId").value(pending.getId()));
    post("/api/auth/otp/registration-setup",Map.of("setupTicket",route.path("setupTicket").asText(),"username","other_"+UUID.randomUUID(),"password","ChangedSecret123")).andExpect(status().isBadRequest());
    post("/api/auth/otp/registration-route",complete(claim,pending.getPhoneNumber())).andExpect(status().isBadRequest());
  }
  @Test void editingProfileEmailRequiresVerificationAgainAndInvalidatesOutstandingCodes()throws Exception{
    var user=person("ACTIVE",true);String token=passwordLogin(user);String old=start("EMAIL","LOGIN",user.getEmail());var oldCode=complete(old,user.getEmail());String replacement=address();
    mvc.perform(put("/api/profile/me").header("Authorization","Bearer "+token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("firstName","Existing name","email",replacement.toUpperCase(Locale.ROOT),"photos",List.of())))).andExpect(status().isOk());
    var saved=users.findById(user.getId()).orElseThrow();assertThat(saved.getEmail()).isEqualTo(replacement);assertThat(saved.isEmailVerified()).isFalse();assertThat(saved.isPhoneVerified()).isTrue();
    mvc.perform(get("/api/auth/me").header("Authorization","Bearer "+token)).andExpect(status().isUnauthorized());
    assertThatThrownBy(()->access.startOwn(user.getId(),"EMAIL",ip,"revoked-session")).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
    post("/api/auth/otp/login",oldCode).andExpect(status().isBadRequest());start("EMAIL","RECOVER",replacement);assertThat(codes).doesNotContainKey(replacement);
  }
}
