package com.myaaptha.domain.auth;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.domain.user.model.UserEntity;
import com.myaaptha.platform.state.EphemeralState;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest @AutoConfigureMockMvc
class EmailInvitationClaimTest {
  @Autowired MockMvc mvc; @Autowired ObjectMapper json; @Autowired UserRepository users;
  @Autowired org.springframework.security.crypto.password.PasswordEncoder passwords;
  @Autowired EphemeralState state;
  @MockitoBean InvitationEmailSender sender;
  AtomicReference<String> code=new AtomicReference<>();
  String ip;
  @BeforeEach void setup(){ip="test-"+UUID.randomUUID();when(sender.configured()).thenReturn(true);
    doAnswer(call->{code.set(call.getArgument(1));return null;}).when(sender).send(anyString(),anyString(),anyString());}
  UserEntity person(String status){var u=new UserEntity();u.setUsername("invite_"+UUID.randomUUID());u.setEmail("test-"+UUID.randomUUID()+"@example.test");u.setPhoneNumber("+17"+String.format("%012d",Math.abs(UUID.randomUUID().getLeastSignificantBits()%1000000000000L)));u.setPasswordHash(passwords.encode("PreviousSecret123"));u.setFirstName("Existing person");u.setIdentityType("ACCOUNT");u.setAccountStatus(status);u.setRole("USER");return users.saveAndFlush(u);}
  org.springframework.test.web.servlet.ResultActions start(String email)throws Exception{return mvc.perform(post("/api/auth/email-invitation/start").with(r->{r.setRemoteAddr(ip);return r;}).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("email",email))));}
  org.springframework.test.web.servlet.ResultActions claim(UserEntity user,String value,String name)throws Exception{return mvc.perform(post("/api/auth/email-invitation/claim").with(r->{r.setRemoteAddr(ip);return r;}).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("email",user.getEmail(),"code",value,"username",name,"password","ChosenSecret123"))));}
  @Test void claimsSameIdentityAndPermitsEmailLoginWithoutAssertingPhoneOwnership()throws Exception{
    var user=person("INVITED");start(user.getEmail().toUpperCase(Locale.ROOT)).andExpect(status().isAccepted());
    String name="member_"+UUID.randomUUID().toString().replace("-","");String otp=code.get();
    assertThat(otp).matches("[0-9]{6}");claim(user,otp,name).andExpect(status().isNoContent());
    var saved=users.findById(user.getId()).orElseThrow();assertThat(saved.getId()).isEqualTo(user.getId());
    assertThat(saved.getFirstName()).isEqualTo("Existing person");assertThat(saved.getClaimStatus()).isEqualTo("EMAIL_VERIFIED");assertThat(saved.isPhoneVerified()).isFalse();
    mvc.perform(post("/api/auth/login").with(r->{r.setRemoteAddr(ip);return r;}).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("identifier",saved.getEmail(),"password","ChosenSecret123")))).andExpect(status().isOk());
    claim(user,otp,name+"x").andExpect(status().isBadRequest());
  }
  @Test void wrongOrExpiredCodeCannotActivateInvitation()throws Exception{
    var u=person("INVITED");start(u.getEmail()).andExpect(status().isAccepted());
    String wrong=code.get().equals("000000")?"111111":"000000";
    claim(u,wrong,"someone").andExpect(status().isBadRequest());assertThat(users.findById(u.getId()).orElseThrow().getAccountStatus()).isEqualTo("INVITED");
    state.delete("email-invitation:"+HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(u.getEmail().getBytes(java.nio.charset.StandardCharsets.UTF_8))));
    claim(u,code.get(),"someone").andExpect(status().isBadRequest());
  }
  @Test void activeManagedAndAbsentAccountsDoNotGetCodesOrRevealEligibility()throws Exception{
    for(String status:List.of("ACTIVE","MANAGED")){var u=person(status);start(u.getEmail()).andExpect(status().isAccepted());}
    start("absent-"+UUID.randomUUID()+"@example.test").andExpect(status().isAccepted());verify(sender,never()).send(anyString(),anyString(),anyString());
  }
  @Test void unavailableProviderNeverPretendsToSend()throws Exception{
    when(sender.configured()).thenReturn(false);mvc.perform(get("/api/auth/email-invitation/policy")).andExpect(status().isOk()).andExpect(jsonPath("$.configured").value(false));
    start("anything@example.test").andExpect(status().isServiceUnavailable());verify(sender,never()).send(anyString(),anyString(),anyString());
  }
  @Test void deliveryFailureRemovesCodeAndDoesNotActivateAccount()throws Exception{
    var u=person("INVITED");doThrow(new IllegalStateException("private provider failure")).when(sender).send(anyString(),anyString(),anyString());
    start(u.getEmail()).andExpect(status().isServiceUnavailable()).andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("private provider failure"))));
    assertThat(users.findById(u.getId()).orElseThrow().getAccountStatus()).isEqualTo("INVITED");
  }
  @Test void resendInvalidatesOldCodeAndLimitsRequests()throws Exception{
    var u=person("INVITED");start(u.getEmail()).andExpect(status().isAccepted());String first=code.get();
    start(u.getEmail()).andExpect(status().isAccepted());if(!first.equals(code.get()))claim(u,first,"member_name").andExpect(status().isBadRequest());
    start(u.getEmail()).andExpect(status().isAccepted());start(u.getEmail()).andExpect(status().isTooManyRequests());
  }
  @Test void fiveWrongAttemptsLockVerification()throws Exception{
    var u=person("INVITED");start(u.getEmail()).andExpect(status().isAccepted());String wrong=code.get().equals("000000")?"111111":"000000";
    for(int i=0;i<5;i++)claim(u,wrong,"member_name").andExpect(status().isBadRequest());claim(u,code.get(),"member_name").andExpect(status().isTooManyRequests());
  }
  @Test void mandatoryPhonePolicyIsNeverWeakenedByEmailActivation(){
    var phone=mock(PhoneVerificationService.class);when(phone.required()).thenReturn(true);
    var controller=new EmailInvitationClaim(users,state,sender,passwords,phone);
    assertThat(controller.policy().get("configured")).isEqualTo(false);
  }
}
