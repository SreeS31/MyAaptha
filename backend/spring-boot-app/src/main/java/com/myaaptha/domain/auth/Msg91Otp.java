package com.myaaptha.domain.auth;

import java.time.Duration;
import java.util.*;
import org.springframework.core.env.Environment;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

/** MSG91 Flow SMS, with MyAaptha-generated, purpose-bound verification codes. */
@Component
public class Msg91Otp {
  private final RestClient http;
  private final String key,sender;
  private final String invitationTemplate;
  private final Map<String,String> templates=new HashMap<>(),variables=new HashMap<>();
  public Msg91Otp(RestClient.Builder builder,Environment env) {
    invitationTemplate=env.getProperty("MSG91_INVITATION_TEMPLATE_ID","").trim();
    key=env.getProperty("MSG91_AUTHKEY","").trim();sender=env.getProperty("MSG91_SENDER_ID","").trim();
    for(String purpose:List.of("REGISTER","RECOVER","LOGIN","VERIFY")) {
      String prefix=switch(purpose){case "REGISTER"->"REGISTRATION";case "RECOVER"->"RESETPASSWORD";default->purpose;};
      templates.put(purpose,env.getProperty("MSG91_"+prefix+"_TEMPLATE_ID","").trim());
      String variable=env.getProperty("MSG91_"+prefix+"_CODE_VARIABLE","").trim();
      variables.put(purpose,variable.isEmpty()?env.getProperty("MSG91_CODE_VARIABLE","").trim():variable);
    }
    int connect=env.getProperty("MSG91_CONNECT_TIMEOUT",Integer.class,5000),read=env.getProperty("MSG91_READ_TIMEOUT",Integer.class,10000);
    if(connect<1000||connect>15000||read<1000||read>20000)throw new IllegalArgumentException("Invalid SMS timeout limits");
    var factory=new JdkClientHttpRequestFactory(java.net.http.HttpClient.newBuilder().connectTimeout(Duration.ofMillis(connect)).build());
    factory.setReadTimeout(Duration.ofMillis(read));http=builder.requestFactory(factory).baseUrl("https://control.msg91.com").build();
  }
  public boolean configured(){return templates.keySet().stream().anyMatch(this::configured);}
  public boolean configured(String purpose){String template=templates.getOrDefault(purpose,""),variable=variables.getOrDefault(purpose,"");
    return !key.isBlank()&&template.matches("[a-fA-F0-9]{24}")&&variable.matches("[A-Za-z][A-Za-z0-9_]{0,40}")&&!variable.equalsIgnoreCase("mobiles");}
  public List<String> purposes(){return List.of("REGISTER","LOGIN","RECOVER","VERIFY").stream().filter(this::configured).toList();}
  public Map<String,String> publicSetup(){
    Map<String,String> result=new LinkedHashMap<>();result.put("status",configured()?"Templates mapped":"Not started");
    for(var field:Map.of("registration","REGISTER","recovery","RECOVER","login","LOGIN","verification","VERIFY").entrySet()){
      String id=templates.get(field.getValue());if(id!=null&&!id.isBlank())result.put(field.getKey(),id);
    }
    String variable=variables.get("REGISTER");if(variable!=null&&!variable.isBlank())result.put("variable",variable);
    return Map.copyOf(result);
  }
  public void send(String phone,String code,String purpose){
    if(!configured(purpose))throw unavailable();
    Map<String,Object> body=new LinkedHashMap<>();body.put("template_id",templates.get(purpose));body.put("short_url","0");body.put("realTimeResponse","1");
    if(!sender.isBlank())body.put("sender",sender);
    body.put("recipients",List.of(Map.of("mobiles",phone.substring(1),variables.get(purpose),code)));
    post(body);
  }
  public boolean invitationConfigured(){
    return !key.isBlank()&&invitationTemplate.matches("[a-fA-F0-9]{24}")&&!templates.containsValue(invitationTemplate);
  }
  public static final String JOIN_URL="https://myaaptha.com/verify-access?purpose=REGISTER";
  public static String invitationName(String value){
    if(value==null)return "A MyAaptha member";
    var name=value.strip().replaceAll(" +"," ");
    return name.matches("[\\p{L}][\\p{L}\\p{M} '-]{0,29}")?name:"A MyAaptha member";
  }
  public void invite(String phone,String name){
    if(!invitationConfigured()||!phone.matches("\\+[1-9][0-9]{7,14}"))throw unavailable();
    Map<String,Object> body=new LinkedHashMap<>();
    body.put("template_id",invitationTemplate);
    body.put("short_url","0");body.put("realTimeResponse","1");
    body.put("recipients",List.of(Map.of("mobiles",phone.substring(1),"name",invitationName(name),"url",JOIN_URL)));
    post(body);
  }
  private void post(Map<String,Object> body){
    try {
      var response=http.post().uri("/api/v5/flow/").header("authkey",key).accept(MediaType.APPLICATION_JSON)
          .contentType(MediaType.APPLICATION_JSON).body(body).retrieve()
          .onStatus(status->!status.is2xxSuccessful(),(request,reply)->{throw unavailable();}).body(Map.class);
      if(response==null||!"success".equals(response.get("type"))||!(response.get("message") instanceof String message&&!message.isBlank()))throw unavailable();
    }catch(org.springframework.web.client.RestClientException failure){throw unavailable();}
  }
  private ResponseStatusException unavailable(){return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"SMS verification is unavailable for this action. Choose email or try again later.");}
}
