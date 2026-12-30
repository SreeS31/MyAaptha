package com.myaaptha.domain.auth;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.http.*;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

class Msg91FlowContractTest {
  MockEnvironment env(){return new MockEnvironment().withProperty("MSG91_AUTHKEY","test-key-not-a-real-credential")
    .withProperty("MSG91_REGISTRATION_TEMPLATE_ID","6b1c024f9b33410d0b077192")
    .withProperty("MSG91_RESETPASSWORD_TEMPLATE_ID","6b1c020076c56846550a8752").withProperty("MSG91_CODE_VARIABLE","otp");}
  @Test void approvedInvitationUsesNameAndFixedJoinUrlWithoutOtp(){
    var builder=RestClient.builder().baseUrl("https://control.msg91.com");
    var server=MockRestServiceServer.bindTo(builder).build();
    var provider=new Msg91Otp(RestClient.builder(),env().withProperty("MSG91_INVITATION_TEMPLATE_ID","6b326325d3652e67dd0b64e2"));
    ReflectionTestUtils.setField(provider,"http",builder.build());
    server.expect(requestTo("https://control.msg91.com/api/v5/flow/")).andExpect(method(HttpMethod.POST))
      .andExpect(header("authkey","test-key-not-a-real-credential"))
      .andExpect(jsonPath("$.template_id").value("6b326325d3652e67dd0b64e2"))
      .andExpect(jsonPath("$.short_url").value("0"))
      .andExpect(jsonPath("$.realTimeResponse").value("1"))
      .andExpect(jsonPath("$.recipients[0].mobiles").value("919876543210"))
      .andExpect(jsonPath("$.recipients[0].name").value("Mira"))
      .andExpect(jsonPath("$.recipients[0].url").value("https://myaaptha.com/verify-access?purpose=REGISTER"))
      .andExpect(jsonPath("$.recipients[0].otp").doesNotExist())
      .andRespond(withSuccess("{\"type\":\"success\",\"message\":\"accepted\"}",MediaType.APPLICATION_JSON));
    provider.invite("+919876543210","Mira");server.verify();
    assertThat(Msg91Otp.invitationName("person@example.org")).isEqualTo("A MyAaptha member");
    assertThat(Msg91Otp.invitationName("Mira\nhttps://invalid.example")).isEqualTo("A MyAaptha member");
    assertThat(new Msg91Otp(RestClient.builder(),env().withProperty("MSG91_INVITATION_TEMPLATE_ID","6b1c024f9b33410d0b077192")).invitationConfigured()).isFalse();
  }
  @Test void flowRequestUsesExactTemplateVariableAndHeaderAuthentication(){
    var builder=RestClient.builder().baseUrl("https://control.msg91.com");var server=MockRestServiceServer.bindTo(builder).build();
    var provider=new Msg91Otp(RestClient.builder(),env());ReflectionTestUtils.setField(provider,"http",builder.build());
    server.expect(requestTo("https://control.msg91.com/api/v5/flow/")).andExpect(method(HttpMethod.POST))
      .andExpect(header("authkey","test-key-not-a-real-credential"))
      .andExpect(jsonPath("$.template_id").value("6b1c024f9b33410d0b077192"))
      .andExpect(jsonPath("$.recipients[0].mobiles").value("919876543210"))
      .andExpect(jsonPath("$.recipients[0].otp").value("123456"))
      .andRespond(withSuccess("{\"type\":\"success\",\"message\":\"provider-message-id\"}",MediaType.APPLICATION_JSON));
    provider.send("+919876543210","123456","REGISTER");server.verify();
    assertThat(provider.configured("LOGIN")).isFalse();assertThat(provider.purposes()).containsExactly("REGISTER","RECOVER");
  }
  @Test void http200WithProviderErrorAndRedirectsAreNeverAccepted(){
    for(HttpStatus status:new HttpStatus[]{HttpStatus.OK,HttpStatus.FOUND}){
      var builder=RestClient.builder().baseUrl("https://control.msg91.com");var server=MockRestServiceServer.bindTo(builder).build();
      var provider=new Msg91Otp(RestClient.builder(),env());ReflectionTestUtils.setField(provider,"http",builder.build());
      server.expect(requestTo("https://control.msg91.com/api/v5/flow/")).andRespond(withStatus(status).contentType(MediaType.APPLICATION_JSON).body("{\"type\":\"error\",\"message\":\"private provider details\"}"));
      assertThatThrownBy(()->provider.send("+919876543210","123456","RECOVER")).isInstanceOf(ResponseStatusException.class).hasMessageNotContaining("private provider details");server.verify();
    }
  }
  @Test void unconfirmedVariableNameDisablesSmsInsteadOfGuessing(){
    var env=env().withProperty("MSG91_CODE_VARIABLE","");var provider=new Msg91Otp(RestClient.builder(),env);
    assertThat(provider.configured()).isFalse();assertThatThrownBy(()->provider.send("+919876543210","123456","REGISTER")).isInstanceOf(ResponseStatusException.class);
  }
}
