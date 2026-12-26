package com.myaaptha.domain.network;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.domain.user.model.UserEntity;
import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.relationship.model.RelationshipEntity;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest @AutoConfigureMockMvc
class SharedTreeContributionsTest {
 @Autowired MockMvc mvc; @Autowired ObjectMapper json; @Autowired UserRepository users;
 @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
 @Autowired RelationshipRepository relationships; @Autowired PasswordEncoder passwords;
 @Autowired com.myaaptha.domain.privacy.UserBlockRepository blocks;
 UserEntity user(){var u=new UserEntity();u.setUsername("shared_"+UUID.randomUUID());u.setFirstName("Shared person");u.setPasswordHash(passwords.encode("Secret12345"));u.setAccountStatus("ACTIVE");return users.saveAndFlush(u);}
 RelationshipEntity row(UserEntity owner,UserEntity person,String type,String scope,UserEntity anchor){var r=new RelationshipEntity();r.setOwnerUserId(owner.getId());r.setRelatedUserId(person.getId());r.setType(type);r.setVisibilityScope(scope);r.setRelativeToUserId(anchor==null?null:anchor.getId());r.setContactName("Private nickname");r.setContactEmail("private@example.test");r.setContactPhone("+15555551001");r.setContactNotes("Private notes");return relationships.saveAndFlush(r);}
 String token(UserEntity u)throws Exception{return json.readTree(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("identifier",u.getUsername(),"password","Secret12345")))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("accessToken").asText();}
 String tree(UserEntity viewer,UserEntity owner)throws Exception{return mvc.perform(get("/api/network/shared-trees/"+owner.getId()).header("Authorization","Bearer "+token(viewer))).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store")).andReturn().getResponse().getContentAsString();}

 org.springframework.test.web.servlet.ResultActions add(UserEntity actor,UserEntity owner,Map<String,Object> body)throws Exception{return mvc.perform(post("/api/network/shared-trees/"+owner.getId()+"/relationships").header("Authorization","Bearer "+token(actor)).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));}
 Map<String,Object> managed(String type,long anchor){var p=new HashMap<String,Object>();p.put("fullName","Added family member");p.put("identityType","MANAGED");p.put("managedCategory","OTHER");p.put("type",type);p.put("relativeToUserId",anchor);p.put("visibilityScope","FRIENDS_RELATIVES");p.put("gender","FEMALE");return p;}
 @Test void wifeAddsToExistingTreeWithAuthorshipAndCorrectGuardian()throws Exception{
  var owner=user();var wife=user();row(owner,wife,"Wife","FRIENDS",null);
  assertThat(json.readTree(tree(wife,owner)).path("canAddRelationships").asBoolean()).isTrue();
  var p=managed("Mother",wife.getId());p.put("dateOfBirth","1960-05-02");
  var result=json.readTree(add(wife,owner,p).andExpect(status().isCreated()).andExpect(header().string("Cache-Control","no-store")).andReturn().getResponse().getContentAsString());
  long person=result.path("person").path("id").asLong(),id=result.path("relationshipId").asLong();
  assertThat(result.path("anchorId").asLong()).isEqualTo(wife.getId());
  assertThat(users.findById(person).orElseThrow().getGuardianUserId()).isEqualTo(wife.getId());
  assertThat(relationships.findById(id).orElseThrow().getOwnerUserId()).isEqualTo(owner.getId());
  assertThat(jdbc.queryForObject("SELECT author_user_id FROM shared_tree_contributions WHERE relationship_id=?",Long.class,id)).isEqualTo(wife.getId());
  assertThat(json.readTree(tree(wife,owner)).path("nodes").size()).isEqualTo(2);
  assertThat(relationships.findByOwnerUserId(wife.getId())).isEmpty();
  assertThat(result.toString()).doesNotContain("contactPhone","contactEmail","notes","dateOfBirth");
 }
 @Test void publicViewersPrivateConnectionsAndBlockedMembersCannotContribute()throws Exception{
  var owner=user();var viewer=user();var wife=user();row(owner,wife,"Wife","PUBLIC",null);
  assertThat(json.readTree(tree(viewer,owner)).path("canAddRelationships").asBoolean()).isFalse();
  add(viewer,owner,managed("Son",wife.getId())).andExpect(status().isForbidden());
  var own=relationships.findByOwnerUserIdAndRelatedUserId(owner.getId(),wife.getId()).orElseThrow();own.setVisibilityScope("PRIVATE");relationships.saveAndFlush(own);
  row(owner,user(),"Father","PUBLIC",null);
  add(wife,owner,managed("Son",wife.getId())).andExpect(status().isForbidden());
  own.setVisibilityScope("RELATIVES");relationships.saveAndFlush(own);
  var block=new com.myaaptha.domain.privacy.UserBlockEntity();block.setBlockerUserId(owner.getId());block.setBlockedUserId(wife.getId());blocks.saveAndFlush(block);
  add(wife,owner,managed("Son",wife.getId())).andExpect(status().isNotFound());
 }
 @Test void contributorCannotReferenceHiddenNodesOrReplaceExistingRelationships()throws Exception{
  var owner=user();var wife=user();var hidden=user();row(owner,wife,"Wife","RELATIVES",null);row(owner,hidden,"Brother","PRIVATE",null);
  add(wife,owner,managed("Son",hidden.getId())).andExpect(status().isBadRequest());
  String email="existing_"+UUID.randomUUID()+"@example.test";hidden.setEmail(email);users.saveAndFlush(hidden);
  var p=managed("Father",wife.getId());p.put("identityType","ACCOUNT");p.remove("managedCategory");p.put("email",email);
  add(wife,owner,p).andExpect(status().isNotFound());
  var existing=relationships.findByOwnerUserIdAndRelatedUserId(owner.getId(),hidden.getId()).orElseThrow();existing.setVisibilityScope("RELATIVES");relationships.saveAndFlush(existing);
  add(wife,owner,p).andExpect(status().isConflict());
  assertThat(relationships.findByOwnerUserIdAndRelatedUserId(owner.getId(),hidden.getId()).orElseThrow().getType()).isEqualTo("Brother");
  mvc.perform(delete("/api/network/relationships/"+relationships.findByOwnerUserIdAndRelatedUserId(owner.getId(),hidden.getId()).orElseThrow().getId()).header("Authorization","Bearer "+token(wife))).andExpect(status().isForbidden());
 }
 @Test void multipleSpousesRequireExplicitParentAndKeepExistingBranches()throws Exception{
  var owner=user();var wife=user();var other=user();row(owner,wife,"Wife","RELATIVES",null);row(owner,other,"Wife","RELATIVES",null);
  var p=managed("Son",owner.getId());
  long count=users.count();add(wife,owner,p).andExpect(status().isBadRequest());assertThat(users.count()).isEqualTo(count);
  p.put("coParentUserId",wife.getId());
  var added=json.readTree(add(wife,owner,p).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
  assertThat(added.path("coParentId").asLong()).isEqualTo(wife.getId());
  assertThat(relationships.findByOwnerUserIdAndRelatedUserId(owner.getId(),other.getId()).orElseThrow().getType()).isEqualTo("Wife");
 }
 @Test void existingAccountIsLinkedAndBlockedRecipientDoesNotCreateAnyRow()throws Exception{
  var owner=user();var wife=user();var other=user();row(owner,wife,"Wife","RELATIVES",null);
  String email="contribution_"+UUID.randomUUID()+"@example.test";other.setEmail(email);users.saveAndFlush(other);
  var input=managed("Brother",wife.getId());input.put("identityType","ACCOUNT");input.remove("managedCategory");input.put("email",email);
  var block=new com.myaaptha.domain.privacy.UserBlockEntity();block.setBlockerUserId(wife.getId());block.setBlockedUserId(other.getId());blocks.saveAndFlush(block);
  add(wife,owner,input).andExpect(status().isNotFound());assertThat(relationships.findByOwnerUserIdAndRelatedUserId(owner.getId(),other.getId())).isEmpty();
  blocks.delete(block);blocks.flush();long count=users.count();
  var result=json.readTree(add(wife,owner,input).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
  long relationshipId = result.path("relationshipId").asLong();
  assertThat(jdbc.queryForObject("SELECT contact_email FROM relationships WHERE id=?", String.class, relationshipId)).isNull();
  String path = "/api/network/shared-trees/"+owner.getId()+"/contacts/"+relationshipId;
  mvc.perform(get(path).header("Authorization","Bearer "+token(wife)))
      .andExpect(status().isOk()).andExpect(jsonPath("$.email").value(email));
  mvc.perform(get(path).header("Authorization","Bearer "+token(other)))
      .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString(email))));
  assertThat(result.path("person").path("id").asLong()).isEqualTo(other.getId());assertThat(users.count()).isEqualTo(count);assertThat(result.toString()).doesNotContain(email,"contactEmail","phoneNumber");
 }
 @Test void parentChoicesIncludeRecordedParentPairsAndExcludeHiddenPartners()throws Exception{
  var owner=user();var wife=user();var father=user();var mother=user();var other=user();row(owner,wife,"Wife","RELATIVES",null);row(owner,father,"Father","RELATIVES",null);row(owner,mother,"Mother","RELATIVES",null);var extra=row(owner,other,"Wife","RELATIVES",father);
  var options=json.readTree(tree(wife,owner)).path("parentOptions").path(father.getId().toString());
  var ids=new ArrayList<Long>();options.forEach(n->ids.add(n.asLong()));assertThat(ids).containsExactlyInAnyOrder(mother.getId(),other.getId());
  var input=managed("Daughter",father.getId());add(wife,owner,input).andExpect(status().isBadRequest());
  input.put("coParentUserId",mother.getId());add(wife,owner,input).andExpect(status().isCreated());
  extra.setVisibilityScope("PRIVATE");relationships.saveAndFlush(extra);
  var projected=json.readTree(tree(wife,owner)).path("parentOptions").path(father.getId().toString());
  assertThat(projected.size()).isEqualTo(1);assertThat(projected.get(0).asLong()).isEqualTo(mother.getId());
 }

 @Test void sharedSearchIncludesOnlyVisibleMemberDatesAndNoOwnerContactRecords()throws Exception{
  var owner=user();var member=user();var hidden=user();var outsider=user();
  var visible=row(owner,member,"Wife","PUBLIC",null);
  visible.setRelatedBirthDate("1992-03-04");relationships.saveAndFlush(visible);
  var secret=row(owner,hidden,"Brother","PRIVATE",null);
  secret.setRelatedBirthDate("1980-12-31");relationships.saveAndFlush(secret);
  var path="/api/network/shared-trees/"+owner.getId()+"/search-metadata";
  var data=mvc.perform(get(path).header("Authorization","Bearer "+token(member)))
    .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
    .andReturn().getResponse().getContentAsString();
  assertThat(data).contains("1992-03-04").doesNotContain("1980-12-31","Private notes","private@example.test","+15555551001");
  assertThat(json.readTree(data).size()).isEqualTo(1);
  mvc.perform(get(path).header("Authorization","Bearer "+token(outsider))).andExpect(status().isForbidden());
 }
}
