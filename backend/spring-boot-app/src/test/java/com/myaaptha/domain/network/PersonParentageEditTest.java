package com.myaaptha.domain.network;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest @AutoConfigureMockMvc
class PersonParentageEditTest {
 @Autowired MockMvc mvc;@Autowired ObjectMapper json;
 String member()throws Exception{
  String name="parents-"+UUID.randomUUID(),phone="+1775"+String.format("%010d",Math.abs(UUID.randomUUID().getLeastSignificantBits()%10000000000L));
  mvc.perform(post("/api/users").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("username",name,"phoneNumber",phone,"password","TreeParentSecret123")))).andExpect(status().isOk());
  return "Bearer "+json.readTree(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("identifier",name,"password","TreeParentSecret123")))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("accessToken").asText();
 }
 JsonNode person(String token,String name,String type,Long anchor,Long co)throws Exception{
  var body=json.createObjectNode().put("fullName",name).put("type",type).put("visibilityScope","RELATIVES").put("identityType","MANAGED").put("managedCategory","OTHER");
  if(anchor!=null)body.put("relativeToUserId",anchor);if(co!=null)body.put("coParentUserId",co);else if(Set.of("Father","Mother","Son","Daughter").contains(type))body.put("otherParentUnknown",true);
  return json.readTree(mvc.perform(post("/api/network/relationships/add-person").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(body.toString())).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
 }
 long id(JsonNode row){return row.get("person").get("id").asLong();}
 record Family(String token,JsonNode father,JsonNode grandfather,JsonNode firstWife,JsonNode secondWife,JsonNode uncle){}
 Family family()throws Exception{
  String token=member();var father=person(token,"Father child","Father",null,null);var grandfather=person(token,"Grandfather","Father",id(father),null);
  var first=person(token,"First wife","Wife",id(grandfather),null);var second=person(token,"Second wife","Wife",id(grandfather),null);var uncle=person(token,"Other child","Son",id(grandfather),id(first));
  return new Family(token,father,grandfather,first,second,uncle);
 }
 ObjectNode edit(Family f,JsonNode edge,Long mother,Long expected){
  var body=json.createObjectNode().put("contactName","Father edited").put("type","Father").put("visibilityScope","RELATIVES");
  var parent=body.putObject("parentage").put("relationshipId",edge.get("id").asLong()).put("otherParentUnknown",mother==null);
  if(mother!=null)parent.put("coParentUserId",mother);if(expected==null)parent.putNull("expectedCoParentUserId");else parent.put("expectedCoParentUserId",expected);return body;
 }
 JsonNode rows(String token)throws Exception{return json.readTree(mvc.perform(get("/api/network/relationships").header("Authorization",token)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());}
 JsonNode row(String token,JsonNode original)throws Exception{for(var r:rows(token))if(r.get("id").equals(original.get("id")))return r;throw new AssertionError("Missing relationship");}
 void save(Family f,ObjectNode body,int code)throws Exception{mvc.perform(put("/api/network/relationships/"+f.father().get("id").asLong()).header("Authorization",f.token()).contentType(MediaType.APPLICATION_JSON).content(body.toString())).andExpect(status().is(code));}
 @Test void editingFatherCanSelectHisMotherWithoutChangingHisOwnChildrenOrHalfSiblings()throws Exception{
  var f=family();save(f,edit(f,f.grandfather(),id(f.secondWife()),null),200);
  assertThat(row(f.token(),f.grandfather()).get("coParentUserId").asLong()).isEqualTo(id(f.secondWife()));
  assertThat(row(f.token(),f.uncle()).get("coParentUserId").asLong()).isEqualTo(id(f.firstWife()));
  assertThat(row(f.token(),f.father()).get("coParentUserId").isNull()).isTrue();
  save(f,edit(f,f.grandfather(),null,id(f.secondWife())),200);assertThat(row(f.token(),f.grandfather()).get("coParentUserId").isNull()).isTrue();
 }
 @Test void staleParentEditsRollbackContactAndManagedProfileChanges()throws Exception{
  var f=family();save(f,edit(f,f.grandfather(),id(f.firstWife()),null),200);
  var stale=edit(f,f.grandfather(),id(f.secondWife()),null).put("contactName","Must not replace the saved name");save(f,stale,409);
  assertThat(row(f.token(),f.father()).get("person").get("displayName").asText()).isEqualTo("Father edited");
  assertThat(row(f.token(),f.grandfather()).get("coParentUserId").asLong()).isEqualTo(id(f.firstWife()));
 }
 @Test void unrelatedAndCrossAccountParentEdgesCannotBeReassigned()throws Exception{
  Family f=family(),other=family();save(f,edit(f,other.grandfather(),id(f.secondWife()),null),404);save(f,edit(f,f.uncle(),id(f.secondWife()),id(f.firstWife())),400);
  assertThat(row(f.token(),f.father()).get("person").get("displayName").asText()).isEqualTo("Father child");
 }
 @Test void replacingASeparateRecordedMotherRequiresReviewInsteadOfSilentlyRemovingHer()throws Exception{
  var f=family();person(f.token(),"Separately recorded mother","Mother",id(f.father()),null);
  save(f,edit(f,f.grandfather(),id(f.secondWife()),null),409);assertThat(row(f.token(),f.grandfather()).get("coParentUserId").isNull()).isTrue();
 }
 @Test void reciprocalRecordsOfTheSameChildKeepOneConsistentParentPair()throws Exception{
  var f=family();
  var grand=json.createObjectNode().put("contactName","Grandfather").put("type","Father").put("visibilityScope","RELATIVES").put("coParentUserId",id(f.firstWife()));
  mvc.perform(put("/api/network/relationships/"+f.grandfather().get("id").asLong()).header("Authorization",f.token()).contentType(MediaType.APPLICATION_JSON).content(grand.toString())).andExpect(status().isOk());
  var child=json.createObjectNode().put("contactName","Father child").put("type","Son").put("visibilityScope","RELATIVES").put("changeRelativeTo",true).put("relativeToUserId",id(f.grandfather())).put("coParentUserId",id(f.firstWife()));save(f,child,200);
  var change=edit(f,f.grandfather(),id(f.secondWife()),id(f.firstWife())).put("type","Son");save(f,change,200);
  assertThat(row(f.token(),f.father()).get("coParentUserId").asLong()).isEqualTo(id(f.secondWife()));
  assertThat(row(f.token(),f.grandfather()).get("coParentUserId").asLong()).isEqualTo(id(f.secondWife()));
  assertThat(row(f.token(),f.uncle()).get("coParentUserId").asLong()).isEqualTo(id(f.firstWife()));
 }
}
