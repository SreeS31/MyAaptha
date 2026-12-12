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
class SharedRelationshipTreesTest {
 @Autowired MockMvc mvc; @Autowired ObjectMapper json; @Autowired UserRepository users;
 @Autowired RelationshipRepository relationships; @Autowired PasswordEncoder passwords;
 @Autowired com.myaaptha.domain.privacy.UserBlockRepository blocks;
 UserEntity user(){var u=new UserEntity();u.setUsername("shared_"+UUID.randomUUID());u.setFirstName("Shared person");u.setPasswordHash(passwords.encode("Secret12345"));u.setAccountStatus("ACTIVE");return users.saveAndFlush(u);}
 RelationshipEntity row(UserEntity owner,UserEntity person,String type,String scope,UserEntity anchor){var r=new RelationshipEntity();r.setOwnerUserId(owner.getId());r.setRelatedUserId(person.getId());r.setType(type);r.setVisibilityScope(scope);r.setRelativeToUserId(anchor==null?null:anchor.getId());r.setContactName("Private nickname");r.setContactEmail("private@example.test");r.setContactPhone("+15555551001");r.setContactNotes("Private notes");return relationships.saveAndFlush(r);}
 String token(UserEntity u)throws Exception{return json.readTree(mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("identifier",u.getUsername(),"password","Secret12345")))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("accessToken").asText();}
 String tree(UserEntity viewer,UserEntity owner)throws Exception{return mvc.perform(get("/api/network/shared-trees/"+owner.getId()).header("Authorization","Bearer "+token(viewer))).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store")).andReturn().getResponse().getContentAsString();}
 @Test void wifeSeesSharedNodesWithoutCopyingOwnershipOrExposingContacts()throws Exception{
  var owner=user();var wife=user();var father=user();var friend=user();var hidden=user();
  row(owner,wife,"Wife","FRIENDS",null);row(owner,father,"Father","RELATIVES",null);row(owner,friend,"Friend","FRIENDS",null);row(owner,hidden,"Brother","PRIVATE",null);
  var result=json.readTree(tree(wife,owner));assertThat(result.path("nodes").size()).isEqualTo(2);assertThat(result.path("readOnly").asBoolean()).isTrue();
  assertThat(result.toString()).doesNotContain("Private nickname","private@example.test","Private notes","contactPhone","passwordHash");
  assertThat(relationships.findByOwnerUserId(wife.getId())).isEmpty();
  assertThat(json.readTree(tree(father,owner)).path("nodes").size()).isEqualTo(1);
  mvc.perform(get("/api/network/shared-trees/"+owner.getId()).param("publicOnly","true").header("Authorization","Bearer "+token(wife))).andExpect(status().isNotFound());
  mvc.perform(get("/api/network/shared-trees").param("view","RELATIVES").header("Authorization","Bearer "+token(wife))).andExpect(status().isOk()).andExpect(jsonPath("$.items[?(@.owner.id == "+owner.getId()+")]").isNotEmpty());
 }
 @Test void publicWorksButViewerClaimsAndFriendsRelativesDoNotGrantFamilyAccess()throws Exception{
  var owner=user();var stranger=user();var person=user();var friend=user();var friendsFather=user();
  row(owner,person,"Sister","PUBLIC",null);row(owner,friend,"Friend","FRIENDS",null);row(owner,friendsFather,"Father","RELATIVES",friend);row(stranger,owner,"Husband","PUBLIC",null);
  assertThat(json.readTree(tree(stranger,owner)).path("nodes").size()).isEqualTo(1);
  assertThat(json.readTree(tree(friendsFather,owner)).path("nodes").size()).isEqualTo(1);
  assertThat(json.readTree(tree(friend,owner)).path("nodes").size()).isEqualTo(2);
 }
 @Test void hiddenAnchorsDoNotLeakOrBecomeFalseRootLinks()throws Exception{
  var owner=user();var viewer=user();var hidden=user();var child=user();row(owner,hidden,"Brother","PRIVATE",null);row(owner,child,"Son","PUBLIC",hidden);
  var result=json.readTree(tree(viewer,owner));assertThat(result.path("edges").size()).isZero();assertThat(result.path("nodes").get(0).path("anchorId").isNull()).isTrue();assertThat(result.path("nodes").get(0).path("anchorVisible").asBoolean()).isFalse();
  mvc.perform(get("/api/network/shared-trees")).andExpect(status().isUnauthorized());
 }
 @Test void addingByEmailReusesIdentityWithoutChangingExistingCredentials()throws Exception{
  var owner=user();var person=user();person.setEmail("shared-"+UUID.randomUUID()+"@example.test");users.saveAndFlush(person);String previous=person.getPasswordHash();String auth=token(owner);
  mvc.perform(post("/api/network/relationships/add-person").header("Authorization","Bearer "+auth).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("fullName","Saved name","email",person.getEmail(),"type","Sister","visibilityScope","RELATIVES")))).andExpect(status().isOk()).andExpect(jsonPath("$.person.id").value(person.getId()));
  assertThat(users.findById(person.getId()).orElseThrow().getPasswordHash()).isEqualTo(previous);
 }
 @Test void blocksRemoveNodesAndSharedAccessNeverAllowsOwnerEdits()throws Exception{
  var owner=user();var viewer=user();var visible=user();var blocked=user();var saved=row(owner,visible,"Sister","PUBLIC",null);row(owner,blocked,"Brother","PUBLIC",null);
  var block=new com.myaaptha.domain.privacy.UserBlockEntity();block.setBlockerUserId(blocked.getId());block.setBlockedUserId(viewer.getId());blocks.saveAndFlush(block);
  assertThat(json.readTree(tree(viewer,owner)).path("nodes").size()).isEqualTo(1);
  mvc.perform(delete("/api/network/relationships/"+saved.getId()).header("Authorization","Bearer "+token(viewer))).andExpect(status().is4xxClientError());assertThat(relationships.existsById(saved.getId())).isTrue();
  var ownerBlock=new com.myaaptha.domain.privacy.UserBlockEntity();ownerBlock.setBlockerUserId(owner.getId());ownerBlock.setBlockedUserId(viewer.getId());blocks.saveAndFlush(ownerBlock);
  mvc.perform(get("/api/network/shared-trees/"+owner.getId()).header("Authorization","Bearer "+token(viewer))).andExpect(status().isNotFound());
 }
 @Test void aSubjectsOwnPrivateConnectionStaysPrivate()throws Exception{
  var owner=user();var wife=user();var father=user();row(owner,wife,"Wife","PRIVATE",null);row(owner,father,"Father","PUBLIC",null);
  var result=json.readTree(tree(wife,owner));assertThat(result.path("nodes").size()).isEqualTo(1);assertThat(result.path("nodes").get(0).path("person").path("id").asLong()).isEqualTo(father.getId());
 }
}
