package com.myaaptha.domain.person;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.*;
import com.myaaptha.domain.privacy.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
@SpringBootTest @AutoConfigureMockMvc class IndividualSharingPolicyTest {
 @Autowired MockMvc mvc;@Autowired ObjectMapper json;@Autowired JdbcTemplate db;@Autowired UserBlockRepository blocks;
 record Account(long id,String token){}
 Account account()throws Exception{String name="sharing-"+UUID.randomUUID();mvc.perform(post("/api/users").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("username",name,"password","SharingSecret12345","phoneNumber","+1774"+String.format("%010d",Math.abs(UUID.randomUUID().getLeastSignificantBits()%10000000000L)))))).andExpect(status().isOk());long id=db.queryForObject("SELECT id FROM users WHERE username=?",Long.class,name);var result=mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("identifier",name,"password","SharingSecret12345")))).andExpect(status().isOk()).andReturn();return new Account(id,"Bearer "+json.readTree(result.getResponse().getContentAsString()).path("accessToken").asText());}
 JsonNode create(Account a,String path,Object data)throws Exception{return json.readTree(mvc.perform(post(path).header("Authorization",a.token()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(data))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());}
 long relation(Account owner,Account person,String type,String scope)throws Exception{return create(owner,"/api/network/relationships",Map.of("relatedUserId",person.id(),"type",type,"visibilityScope",scope)).path("id").asLong();}
 void block(Account a,Account b){var row=new UserBlockEntity();row.setBlockerUserId(a.id());row.setBlockedUserId(b.id());blocks.saveAndFlush(row);}
 @Test void financeIsPrivateUntilIndividuallySharedAndRecipientsCannotEditRegrantOrKeepRevokedAccess()throws Exception{
  var owner=account();var recipient=account();var stranger=account();relation(owner,recipient,"Wife","PUBLIC");
  long id=create(owner,"/api/finance/transactions",Map.of("amount",123,"direction","EXPENSE","category","GROCERIES","merchant","Private shop")).path("id").asLong();
  mvc.perform(get("/api/finance/summary").header("Authorization",recipient.token())).andExpect(status().isOk()).andExpect(jsonPath("$.transactions").isEmpty());
  var input=Map.of("type","FINANCE_TRANSACTION","resourceId",id,"recipientUserId",recipient.id());var grant=create(owner,"/api/private-shares",input);String path="/api/private-shares/"+grant.path("id").asText();
  assertThat(create(owner,"/api/private-shares",input).path("id")).isEqualTo(grant.path("id"));
  mvc.perform(get(path).header("Authorization",recipient.token())).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store")).andExpect(jsonPath("$.data.amount").value(123));
  mvc.perform(get(path).header("Authorization",stranger.token())).andExpect(status().isNotFound());
  mvc.perform(put(path).header("Authorization",recipient.token()).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isForbidden());
  mvc.perform(delete("/api/finance/transactions/"+id).header("Authorization",recipient.token())).andExpect(status().isNotFound());
  mvc.perform(post("/api/private-shares").header("Authorization",recipient.token()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("type","FINANCE_TRANSACTION","resourceId",id,"recipientUserId",stranger.id())))).andExpect(status().isNotFound());
  mvc.perform(delete(path).header("Authorization",stranger.token())).andExpect(status().isNotFound());
  mvc.perform(delete(path).header("Authorization",owner.token())).andExpect(status().isNoContent());mvc.perform(get(path).header("Authorization",recipient.token())).andExpect(status().isNotFound());
 }
 @Test void healthSharesExcludeOriginalPrivateDocumentsAndRejectGroupsEditingAndBlockedRecipients()throws Exception{
  var owner=account();var recipient=account();
  long id=create(owner,"/api/health/reports",Map.of("reportName","Private blood test","collectedOn",java.time.LocalDate.now().minusDays(1).toString(),"measurements",List.of(Map.of("metricName","Glucose","value",90,"unit","mg/dL")))).path("id").asLong();
  mvc.perform(get("/api/health/dashboard").header("Authorization",recipient.token())).andExpect(status().isOk()).andExpect(jsonPath("$.reports").isEmpty());
  var body=new HashMap<String,Object>(Map.of("type","HEALTH_REPORT","resourceId",id,"recipientUserId",recipient.id()));body.put("circleId",123);
  mvc.perform(post("/api/private-shares").header("Authorization",owner.token()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body))).andExpect(status().isBadRequest());body.remove("circleId");body.put("canEdit",true);
  mvc.perform(post("/api/private-shares").header("Authorization",owner.token()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body))).andExpect(status().isBadRequest());body.remove("canEdit");
  var g=create(owner,"/api/private-shares",body);String path="/api/private-shares/"+g.path("id").asText();mvc.perform(get(path).header("Authorization",recipient.token())).andExpect(status().isOk()).andExpect(jsonPath("$.data.reportName").value("Private blood test")).andExpect(jsonPath("$.data.sourceMediaUrl").doesNotExist());
  block(owner,recipient);mvc.perform(get(path).header("Authorization",recipient.token())).andExpect(status().isNotFound());mvc.perform(get("/api/private-shares?received=true").header("Authorization",recipient.token())).andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
  mvc.perform(get("/api/private-shares").header("Authorization",owner.token())).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
  mvc.perform(delete(path).header("Authorization",owner.token())).andExpect(status().isNoContent());
  mvc.perform(get(path)).andExpect(status().isUnauthorized());
 }
 @Test void sharedTreeMessagingUsesAudienceChecksWithoutRevealingContactDetails()throws Exception{
  var owner=account();var viewer=account();var target=account();var hidden=account();var stranger=account();relation(owner,viewer,"Wife","RELATIVES");relation(owner,target,"Brother","PUBLIC");long hiddenRow=relation(owner,hidden,"Sister","FRIENDS");db.update("UPDATE relationships SET visibility_scope='PRIVATE' WHERE id=?",hiddenRow);String root="/api/network/shared-trees/"+owner.id();
  mvc.perform(get(root+"/message-target/"+target.id()).header("Authorization",stranger.token())).andExpect(status().isNotFound());
  mvc.perform(get(root+"/message-target/"+target.id()).header("Authorization",viewer.token())).andExpect(status().isOk()).andExpect(jsonPath("$.phoneNumber").doesNotExist()).andExpect(jsonPath("$.email").doesNotExist());
  mvc.perform(multipart("/api/network/messages/with/"+target.id()).header("Authorization",viewer.token()).param("message","Hello")).andExpect(status().isForbidden());
  mvc.perform(multipart("/api/network/messages/with/"+hidden.id()).header("Authorization",viewer.token()).param("message","Hidden").param("sharedTreeOwnerId",Long.toString(owner.id()))).andExpect(status().isForbidden());
  mvc.perform(multipart("/api/network/messages/with/"+target.id()).header("Authorization",stranger.token()).param("message","No audience").param("sharedTreeOwnerId",Long.toString(owner.id()))).andExpect(status().isForbidden());
  mvc.perform(multipart("/api/network/messages/with/"+target.id()).header("Authorization",viewer.token()).param("message","Hello through shared tree").param("sharedTreeOwnerId",Long.toString(owner.id()))).andExpect(status().isOk());
  assertThat(db.queryForObject("SELECT count(*) FROM relationships WHERE owner_user_id=?",Integer.class,viewer.id())).isZero();
  block(viewer,target);mvc.perform(multipart("/api/network/messages/with/"+target.id()).header("Authorization",viewer.token()).param("message","Blocked").param("sharedTreeOwnerId",Long.toString(owner.id()))).andExpect(status().isForbidden());
 }
 @Test void sharedPersonDetailsExposeOnlyPublicBasicsAndNeverPrivateBirthDatesOrContactNotes()throws Exception{
  var owner=account();var viewer=account();
  mvc.perform(put("/api/profile/me").header("Authorization",owner.token()).contentType(MediaType.APPLICATION_JSON).content("{\"firstName\":\"Owner\",\"dateOfBirth\":\"1980-01-01\",\"bio\":\"Public about me\",\"jobTitle\":\"Engineer\",\"location\":\"Hyderabad\",\"photos\":[]}")).andExpect(status().isOk());
  mvc.perform(get("/api/people/"+owner.id()+"/shared-details").header("Authorization",viewer.token())).andExpect(status().isOk()).andExpect(jsonPath("$.about").value("Public about me")).andExpect(jsonPath("$.profession").value("Engineer")).andExpect(jsonPath("$.phoneNumber").doesNotExist()).andExpect(jsonPath("$.email").doesNotExist()).andExpect(jsonPath("$.dateOfBirth").doesNotExist()).andExpect(jsonPath("$.privateRecord").doesNotExist());
  mvc.perform(get("/api/people/"+owner.id()+"/profile").header("Authorization",viewer.token())).andExpect(status().isOk()).andExpect(jsonPath("$.dateOfBirth").isEmpty());
  block(owner,viewer);mvc.perform(get("/api/people/"+owner.id()+"/shared-details").header("Authorization",viewer.token())).andExpect(status().isNotFound());
 }

}
