package com.myaaptha.domain.project;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
@SpringBootTest(properties={"spring.datasource.url=jdbc:h2:mem:workchat;MODE=PostgreSQL;DB_CLOSE_DELAY=-1","security.fields.enabled=true","security.fields.keys=primary=MTIzNDU2Nzg5MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTI="})
@AutoConfigureMockMvc class RemoteWorkChatTest {
 @Autowired MockMvc mvc;@Autowired ObjectMapper json;@Autowired JdbcTemplate db;
 String ownerToken;long ownerId;
 record Account(long id,String token){}
 Account account(boolean admin)throws Exception{String name="work-"+UUID.randomUUID();mvc.perform(post("/api/users").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("username",name,"password","WorkSecret12345","phoneNumber","+1774"+String.format("%010d",Math.abs(UUID.randomUUID().getLeastSignificantBits()%10000000000L)))))).andExpect(status().isOk());long id=db.queryForObject("SELECT id FROM users WHERE username=?",Long.class,name);if(admin)db.update("UPDATE users SET role='ADMIN' WHERE id=?",id);var result=mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("identifier",name,"password","WorkSecret12345")))).andExpect(status().isOk()).andReturn();return new Account(id,"Bearer "+json.readTree(result.getResponse().getContentAsString()).path("accessToken").asText());}
 @BeforeEach void setup()throws Exception{var owner=account(true);ownerId=owner.id();ownerToken=owner.token();db.update("INSERT INTO owner_administrator_authorization(singleton,user_id,reason) VALUES(1,?,'synthetic test')",ownerId);db.update("INSERT INTO administrator_access_events(actor_id,target_id,action) VALUES(?,?,'OWNER_AUTHORIZED')",ownerId,ownerId);db.update("INSERT INTO admin_mfa(user_id,encrypted_secret) VALUES(?,'test-only-enrollment')",ownerId);}
 @AfterEach void clean(){db.update("DELETE FROM owner_administrator_authorization WHERE user_id=?",ownerId);}
 JsonNode postJson(String path,String header,String value,Object body)throws Exception{return json.readTree(mvc.perform(post(path).header(header,value).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());}
 JsonNode send(UUID request,String text)throws Exception{return postJson("/api/admin/work-chat/messages","Authorization",ownerToken,Map.of("requestId",request,"text",text));}
 JsonNode pair()throws Exception{var code=postJson("/api/admin/work-chat/connectors","Authorization",ownerToken,Map.of("name","Synthetic computer"));return postJson("/api/work-connector/pair","X-Work-Connector","",Map.of("code",code.path("code").asText()));}
 JsonNode worker(String path,String token,Object body)throws Exception{return postJson("/api/work-connector/"+path,"X-Work-Connector","Bearer "+token,body);}
 @Test void onlyEnrolledOwnerCanReadOrSubmitAndWorkerHasNoAdminAccess()throws Exception{
  mvc.perform(get("/api/admin/work-chat")).andExpect(status().isUnauthorized());for(var other:List.of(account(false),account(true)))mvc.perform(get("/api/admin/work-chat").header("Authorization",other.token())).andExpect(status().isForbidden());
  db.update("DELETE FROM admin_mfa WHERE user_id=?",ownerId);mvc.perform(get("/api/admin/work-chat").header("Authorization",ownerToken)).andExpect(status().isForbidden());db.update("INSERT INTO admin_mfa(user_id,encrypted_secret) VALUES(?,'test')",ownerId);
  String token=pair().path("token").asText();mvc.perform(get("/api/admin/launch-board").header("X-Work-Connector","Bearer "+token)).andExpect(status().isUnauthorized());mvc.perform(post("/api/work-connector/poll").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
 }
 @Test void submissionIsRetrySafeEncryptedAndCancelableBeforeClaim()throws Exception{
  UUID request=UUID.randomUUID();var first=send(request,"Fix tree arrows safely");assertThat(send(request,"Fix tree arrows safely").path("id")).isEqualTo(first.path("id"));
  mvc.perform(post("/api/admin/work-chat/messages").header("Authorization",ownerToken).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("requestId",request,"text","different")))).andExpect(status().isConflict());
  assertThat(db.queryForObject("SELECT request_text FROM work_chat_messages WHERE id=?",String.class,first.path("id").asText())).startsWith("enc:v1:").doesNotContain("arrows");
  postJson("/api/admin/work-chat/messages/"+first.path("id").asText()+"/cancel","Authorization",ownerToken,Map.of());String token=pair().path("token").asText();assertThat(worker("poll",token,Map.of()).path("waiting").asBoolean()).isTrue();
 }
 @Test void pairingCodesAreSingleUseExpireAndRevocationStopsDelivery()throws Exception{
  var code=postJson("/api/admin/work-chat/connectors","Authorization",ownerToken,Map.of("name","PC"));String raw=code.path("code").asText();var linked=postJson("/api/work-connector/pair","X-Work-Connector","",Map.of("code",raw));
  mvc.perform(get("/api/admin/work-chat").header("Authorization",ownerToken)).andExpect(jsonPath("$.connectors[0].lastSeen").value(org.hamcrest.Matchers.endsWith("Z")));
  mvc.perform(post("/api/work-connector/pair").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("code",raw)))).andExpect(status().isUnauthorized());
  String token=linked.path("token").asText();assertThat(db.queryForObject("SELECT credential_hash FROM work_connectors WHERE id=?",String.class,linked.path("id").asText())).doesNotContain(token);
  mvc.perform(delete("/api/admin/work-chat/connectors/"+linked.path("id").asText()).header("Authorization",ownerToken)).andExpect(status().isOk());mvc.perform(post("/api/work-connector/poll").header("X-Work-Connector","Bearer "+token).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
  code=postJson("/api/admin/work-chat/connectors","Authorization",ownerToken,Map.of("name","Expired"));db.update("UPDATE work_connectors SET expires_at=TIMESTAMP '2020-01-01 00:00:00' WHERE id=?",code.path("id").asText());mvc.perform(post("/api/work-connector/pair").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("code",code.path("code").asText())))).andExpect(status().isUnauthorized());
 }
 @Test void claimsReceiptsAndRepliesAreScopedAndNeverAutomaticallyRepeated()throws Exception{
  String token=pair().path("token").asText();String id=send(UUID.randomUUID(),"Improve parent selector").path("id").asText();assertThat(worker("poll",token,Map.of()).path("id").asText()).isEqualTo(id);assertThat(worker("poll",token,Map.of()).path("waiting").asBoolean()).isTrue();
  mvc.perform(post("/api/admin/work-chat/messages/"+id+"/cancel").header("Authorization",ownerToken).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isConflict());
  mvc.perform(post("/api/work-connector/messages/"+UUID.randomUUID()+"/reply").header("X-Work-Connector","Bearer "+token).contentType(MediaType.APPLICATION_JSON).content("{\"text\":\"wrong message\"}")).andExpect(status().isConflict());
  worker("messages/"+id+"/receipt",token,Map.of("state","QUEUED_IN_CODEX"));worker("messages/"+id+"/receipt",token,Map.of("state","QUEUED_IN_CODEX"));worker("messages/"+id+"/reply",token,Map.of("text","Implemented and tested."));worker("messages/"+id+"/receipt",token,Map.of("state","QUEUED_IN_CODEX"));
  assertThat(db.queryForObject("SELECT reply_text FROM work_chat_messages WHERE id=?",String.class,id)).startsWith("enc:v1:");mvc.perform(get("/api/admin/work-chat").header("Authorization",ownerToken)).andExpect(jsonPath("$.messages[0].state").value("REPLIED")).andExpect(jsonPath("$.messages[0].reply").value("Implemented and tested."));
 }
 @Test void interruptedClaimsRequireReviewAndOwnerRevocationInvalidatesCredential()throws Exception{
  String token=pair().path("token").asText(),id=send(UUID.randomUUID(),"Retain ambiguous work for review").path("id").asText();worker("poll",token,Map.of());db.update("UPDATE work_chat_messages SET updated_at=TIMESTAMP '2020-01-01 00:00:00' WHERE id=?",id);assertThat(worker("poll",token,Map.of()).path("waiting").asBoolean()).isTrue();assertThat(db.queryForObject("SELECT state FROM work_chat_messages WHERE id=?",String.class,id)).isEqualTo("NEEDS_ATTENTION");
  db.update("DELETE FROM owner_administrator_authorization WHERE user_id=?",ownerId);mvc.perform(post("/api/work-connector/poll").header("X-Work-Connector","Bearer "+token).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
 }
}
