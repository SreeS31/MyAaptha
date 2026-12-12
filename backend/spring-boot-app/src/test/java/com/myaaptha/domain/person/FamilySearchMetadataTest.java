package com.myaaptha.domain.person;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.*;
import com.myaaptha.domain.profile.UserProfileRepository;
import com.myaaptha.domain.profile.model.UserProfileEntity;
import com.myaaptha.domain.privacy.UserBlockRepository;
import com.myaaptha.domain.privacy.UserBlockEntity;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
@SpringBootTest @AutoConfigureMockMvc class FamilySearchMetadataTest {
 @Autowired MockMvc mvc;@Autowired ObjectMapper json;@Autowired JdbcTemplate db;@Autowired UserProfileRepository profiles;@Autowired UserBlockRepository blocks;
 record Account(long id,String token){}
 Account account()throws Exception{String name="search-"+UUID.randomUUID();mvc.perform(post("/api/users").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("username",name,"password","SearchSecret12345","phoneNumber","+1774"+String.format("%010d",Math.abs(UUID.randomUUID().getLeastSignificantBits()%10000000000L)))))).andExpect(status().isOk());long id=db.queryForObject("SELECT id FROM users WHERE username=?",Long.class,name);var result=mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("identifier",name,"password","SearchSecret12345")))).andExpect(status().isOk()).andReturn();return new Account(id,"Bearer "+json.readTree(result.getResponse().getContentAsString()).path("accessToken").asText());}
 JsonNode metadata(Account a)throws Exception{return json.readTree(mvc.perform(get("/api/network/relationships/search-metadata").header("Authorization",a.token())).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store")).andReturn().getResponse().getContentAsString());}
 JsonNode person(JsonNode rows,long id){for(var row:rows)if(row.path("id").asLong()==id)return row;throw new AssertionError("Missing person");}
 long relate(Account owner,Account target)throws Exception{return json.readTree(mvc.perform(post("/api/network/relationships").header("Authorization",owner.token()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("relatedUserId",target.id(),"type","Brother","visibilityScope","RELATIVES")))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("id").asLong();}
 @Test void metadataUsesOnlyTheCallersSavedDetailsAndOwnedProfiles()throws Exception{var alice=account();var bob=account();var outsider=account();relate(alice,bob);relate(bob,alice);var profile=new UserProfileEntity();profile.setUserId(bob.id());profile.setJobTitle("Hidden profession");profile.setDateOfBirth("1970-01-01");profiles.saveAndFlush(profile);var before=person(metadata(alice),bob.id());assertThat(before.path("occupation").isNull()).isTrue();assertThat(before.path("dateOfBirth").isNull()).isTrue();
  mvc.perform(put("/api/people/"+bob.id()+"/record").header("Authorization",alice.token()).contentType(MediaType.APPLICATION_JSON).content("{\"occupation\":\"Civil engineer\",\"city\":\"Hyderabad\",\"dateOfBirth\":\"1990-06-20\"}")).andExpect(status().isOk());
  mvc.perform(put("/api/people/"+alice.id()+"/record").header("Authorization",bob.token()).contentType(MediaType.APPLICATION_JSON).content("{\"occupation\":\"Private to Bob\",\"city\":\"Delhi\"}")).andExpect(status().isOk());var actual=metadata(alice);assertThat(actual.toString()).doesNotContain("Private to Bob","Hidden profession");assertThat(person(actual,bob.id()).path("occupation").asText()).isEqualTo("Civil engineer");assertThat(person(actual,bob.id()).path("dateOfBirth").asText()).isEqualTo("1990-06-20");assertThat(metadata(outsider).size()).isEqualTo(1);
  mvc.perform(get("/api/network/relationships/search-metadata")).andExpect(status().isUnauthorized());
 }
 @Test void blockedPeopleAreExcludedAndAnExplicitlyClearedBirthDateIsNotRestored()throws Exception{var alice=account();var bob=account();long relation=relate(alice,bob);mvc.perform(put("/api/people/"+bob.id()+"/record").header("Authorization",alice.token()).contentType(MediaType.APPLICATION_JSON).content("{\"dateOfBirth\":\"1990-01-01\"}")).andExpect(status().isOk());mvc.perform(put("/api/network/relationships/"+relation).header("Authorization",alice.token()).contentType(MediaType.APPLICATION_JSON).content("{\"contactName\":\"Friend\",\"type\":\"Brother\",\"visibilityScope\":\"RELATIVES\",\"dateOfBirth\":\"\"}")).andExpect(status().isOk());assertThat(person(metadata(alice),bob.id()).path("dateOfBirth").asText()).isEmpty();var block=new UserBlockEntity();block.setBlockerUserId(bob.id());block.setBlockedUserId(alice.id());blocks.saveAndFlush(block);assertThat(metadata(alice).size()).isEqualTo(1);}
}
