package com.myaaptha.domain.network;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class NetworkControllerTest {
  @Autowired MockMvc mockMvc;
  @Autowired ObjectMapper objectMapper;
  @Autowired org.springframework.jdbc.core.JdbcTemplate familyJdbc;

  @Test
  void incomingPollChecksRecipientExpiryAndRevocationOnEveryRequest() throws Exception {
    var caller = createUser("poll-caller", "+15550817101", "Test", "Caller", "Mumbai");
    var receiver = createUser("poll-receiver", "+15550817102", "Test", "Recipient", "Mumbai");
    long id = receiver.get("id").asLong();
    String bearer = "Bearer " + login(receiver.get("phoneNumber").asText());
    String path = "/api/network/calls/incoming";
    mockMvc.perform(get(path).header(auth(), bearer)).andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(0));
    for(int seconds : new int[]{180, 1}) {
      familyJdbc.update("INSERT INTO direct_calls(caller_user_id,recipient_user_id,call_type,status,offer_sdp,created_at) VALUES (?,?,'AUDIO','RINGING','{}',?)",
          caller.get("id").asLong(), id, java.sql.Timestamp.from(java.time.Instant.now().minusSeconds(seconds)));
      mockMvc.perform(get(path).header(auth(), bearer)).andExpect(status().isOk())
          .andExpect(jsonPath("$.length()").value(seconds==180 ? 0 : 1));
    }
    familyJdbc.update("DELETE FROM auth_tokens WHERE user_id=?", id);
    mockMvc.perform(get(path).header(auth(), bearer)).andExpect(status().isUnauthorized());
  }

  @Test
  void shouldSearchConnectAndAddExistingUserToCircle() throws Exception {
    JsonNode owner = createUser("network-owner", "+15550110001", "Asha", "Rao", "Bengaluru");
    JsonNode friend = createUser("network-friend", "+15550110002", "Meera", "Shah", "Mumbai");
    String token = login(owner.get("phoneNumber").asText());

    mockMvc.perform(get("/api/network/search").param("q", "Mumbai").header(auth(), "Bearer " + token))
        .andExpect(status().isOk()).andExpect(jsonPath("$[0]").doesNotExist());

    mockMvc.perform(post("/api/network/relationships/add-person").header(auth(), "Bearer " + token)
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"fullName\":\"Meera Shah\",\"phoneNumber\":\"+15550110002\",\"type\":\"Friend\",\"visibilityScope\":\"PUBLIC\"}"))
        .andExpect(status().isOk()).andExpect(jsonPath("$.type").value("Friend"))
        .andExpect(jsonPath("$.visibilityScope").value("PUBLIC"))
        .andExpect(jsonPath("$.contactPhone").value("+15550110002"))
        .andExpect(jsonPath("$.person.phoneNumber").doesNotExist());

    mockMvc.perform(get("/api/network/search").param("q", "Mumbai").header(auth(), "Bearer " + token))
        .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(friend.get("id").asLong()));

    MvcResult circleResult = mockMvc.perform(post("/api/network/circles").header(auth(), "Bearer " + token)
        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Close friends\",\"description\":\"Trusted people\"}"))
        .andExpect(status().isOk()).andReturn();
    long circleId = objectMapper.readTree(circleResult.getResponse().getContentAsString()).get("id").asLong();

    mockMvc.perform(post("/api/network/circles/" + circleId + "/members").header(auth(), "Bearer " + token)
        .contentType(MediaType.APPLICATION_JSON).content("{\"userId\":" + friend.get("id").asLong() + "}"))
        .andExpect(status().isOk()).andExpect(jsonPath("$.members[?(@.person.id == " + friend.get("id").asLong() + ")]").exists());

    mockMvc.perform(post("/api/network/circles/" + circleId + "/admins/" + friend.get("id").asLong())
        .header(auth(), "Bearer " + token)).andExpect(status().isOk())
        .andExpect(jsonPath("$.members[?(@.person.id == " + friend.get("id").asLong() + " && @.admin == true)]").exists());

    String friendToken = login(friend.get("phoneNumber").asText());
    mockMvc.perform(get("/api/network/shared-trees/memberships").header(auth(),"Bearer "+friendToken))
        .andExpect(status().isOk()).andExpect(jsonPath("$[0].kind").value("TREE"))
        .andExpect(jsonPath("$[0].addedBy").value("Asha Rao"))
        .andExpect(jsonPath("$[1].kind").value("CIRCLE"))
        .andExpect(jsonPath("$[1].label").value("Close friends"))
        .andExpect(jsonPath("$[1].addedBy").value("Asha Rao"))
        .andExpect(jsonPath("$[1].phoneNumber").doesNotExist());
    mockMvc.perform(get("/api/network/shared-trees/memberships").header(auth(),"Bearer "+token))
        .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
    mockMvc.perform(post("/api/network/presence/heartbeat").header(auth(), "Bearer " + friendToken)).andExpect(status().isOk());
    mockMvc.perform(post("/api/network/presence/direct/" + owner.get("id").asLong() + "/typing")
        .header(auth(), "Bearer " + friendToken).contentType(MediaType.APPLICATION_JSON).content("{\"typing\":true}"))
        .andExpect(status().isOk());
    mockMvc.perform(get("/api/network/presence/direct/" + friend.get("id").asLong()).header(auth(), "Bearer " + token))
        .andExpect(status().isOk()).andExpect(jsonPath("$.online").value(true))
        .andExpect(jsonPath("$.typingUsers[0].userId").value(friend.get("id").asLong()));
    mockMvc.perform(post("/api/network/presence/circles/" + circleId + "/typing")
        .header(auth(), "Bearer " + friendToken).contentType(MediaType.APPLICATION_JSON).content("{\"typing\":true}"))
        .andExpect(status().isOk());
    mockMvc.perform(get("/api/network/presence/circles/" + circleId).header(auth(), "Bearer " + token))
        .andExpect(status().isOk()).andExpect(jsonPath("$.typingUsers[0].userId").value(friend.get("id").asLong()));
    mockMvc.perform(put("/api/network/circles/" + circleId).header(auth(), "Bearer " + friendToken)
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"name\":\"Close friends updated\",\"description\":\"Updated by a circle admin\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.name").value("Close friends updated"))
        .andExpect(jsonPath("$.description").value("Updated by a circle admin"));

    mockMvc.perform(get("/api/network/circles").header(auth(), "Bearer " + friendToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].id").value(circleId))
        .andExpect(jsonPath("$[0].name").value("Close friends updated"))
        .andExpect(jsonPath("$[0].ownerName").value("Asha Rao"))
        .andExpect(jsonPath("$[0].ownedByCurrentUser").value(false));

    MvcResult circlePost=mockMvc.perform(multipart("/api/network/circles/"+circleId+"/posts").param("message","Original circle update").header(auth(),"Bearer "+friendToken)).andExpect(status().isOk()).andReturn();
    long circlePostId=objectMapper.readTree(circlePost.getResponse().getContentAsString()).get("id").asLong();
    mockMvc.perform(get("/api/network/circles/unread-counts").header(auth(),"Bearer "+token)).andExpect(status().isOk()).andExpect(jsonPath("$['"+circleId+"']").value(1));
    mockMvc.perform(get("/api/network/circles/"+circleId+"/posts").header(auth(),"Bearer "+token)).andExpect(status().isOk()).andExpect(jsonPath("$[0].readCount").value(1));
    mockMvc.perform(get("/api/network/circles/unread-counts").header(auth(),"Bearer "+token)).andExpect(status().isOk()).andExpect(jsonPath("$['"+circleId+"']").value(0));
    mockMvc.perform(post("/api/network/circles/"+circleId+"/posts/"+circlePostId+"/reaction").header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content("{\"emoji\":\"👍\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.reactions['👍']").value(1)).andExpect(jsonPath("$.myReaction").value("👍"));
    mockMvc.perform(get("/api/network/circles/"+circleId+"/posts/search").param("q","original").header(auth(),"Bearer "+friendToken)).andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(circlePostId));
    mockMvc.perform(put("/api/network/circles/"+circleId+"/posts/"+circlePostId).header(auth(),"Bearer "+friendToken).contentType(MediaType.APPLICATION_JSON).content("{\"message\":\"Edited circle update\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.message").value("Edited circle update")).andExpect(jsonPath("$.editedAt").exists());
    mockMvc.perform(put("/api/network/circles/"+circleId+"/posts/"+circlePostId).header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content("{\"message\":\"Not mine\"}")).andExpect(status().isForbidden());
    mockMvc.perform(delete("/api/network/circles/"+circleId+"/posts/"+circlePostId).header(auth(),"Bearer "+friendToken)).andExpect(status().isConflict());
    familyJdbc.update("update relationships set visibility_scope='PRIVATE' where owner_user_id=? and related_user_id=?",owner.get("id").asLong(),friend.get("id").asLong());
    familyJdbc.update("delete from circle_members where circle_id=? and user_id=?",circleId,friend.get("id").asLong());
    mockMvc.perform(get("/api/network/shared-trees/memberships").header(auth(),"Bearer "+friendToken))
        .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
    mockMvc.perform(post("/api/network/chats/groups").header(auth(),"Bearer "+token)
        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Weekend group\",\"memberIds\":["+friend.get("id").asLong()+"]}"))
        .andExpect(status().isOk());
    mockMvc.perform(get("/api/network/shared-trees/memberships").header(auth(),"Bearer "+friendToken))
        .andExpect(status().isOk()).andExpect(jsonPath("$[0].kind").value("GROUP"))
        .andExpect(jsonPath("$[0].addedBy").value("Asha Rao"));
  }

  @Test
  void shouldCreateManagedChildAndNonClaimableMemorialWithoutContactDetails() throws Exception {
    JsonNode owner = createUser("managed-owner", "+15550110021", "Managed", "Owner", "Pune");
    String token = login(owner.get("phoneNumber").asText());

    mockMvc.perform(post("/api/network/relationships/add-person").header(auth(), "Bearer " + token)
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"fullName\":\"Little Tara\",\"type\":\"Daughter\",\"visibilityScope\":\"RELATIVES\",\"managedCategory\":\"CHILD\",\"dateOfBirth\":\"2020-03-14\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.contactPhone").doesNotExist())
        .andExpect(jsonPath("$.person.accountStatus").value("MANAGED"))
        .andExpect(jsonPath("$.person.identityType").value("MANAGED"))
        .andExpect(jsonPath("$.person.managedCategory").value("CHILD"))
        .andExpect(jsonPath("$.person.claimStatus").value("GUARDIAN_APPROVAL_REQUIRED"));

    mockMvc.perform(post("/api/network/relationships/add-person").header(auth(), "Bearer " + token)
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"fullName\":\"Family Elder\",\"type\":\"Relative\",\"visibilityScope\":\"RELATIVES\",\"identityType\":\"MANAGED\",\"managedCategory\":\"MEMORIAL\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.person.managedCategory").value("MEMORIAL"))
        .andExpect(jsonPath("$.person.claimStatus").value("NOT_CLAIMABLE"));
  }

  @Test
  void shouldRejectDuplicateMobileWithRelationshipGuidance() throws Exception {
    createUser("unique-mobile-one", "+15550110003", "Ravi", "Kumar", "Delhi");
    mockMvc.perform(post("/api/users").contentType(MediaType.APPLICATION_JSON)
        .content(userJson("unique-mobile-two", "+15550110003", "Other", "Person", "Delhi")))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.message").value("This mobile number already belongs to an existing user. Search for them and add only the relationship."));
  }

  @Test
  void shouldPersistAndSearchInvitedRelationship() throws Exception {
    JsonNode owner = createUser("invite-owner", "+15550110004", "Invite", "Owner", "Hyderabad");
    String token = login(owner.get("phoneNumber").asText());

    MvcResult relationshipResult = mockMvc.perform(post("/api/network/relationships/add-person").header(auth(), "Bearer " + token)
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"fullName\":\"Rambabu Test\",\"phoneNumber\":\"+15550110005\",\"email\":\"rambabu@test.example\",\"type\":\"Friend\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.person.displayName").value("Rambabu Test"))
        .andExpect(jsonPath("$.contactPhone").value("+15550110005"))
        .andExpect(jsonPath("$.contactEmail").value("rambabu@test.example"))
        .andExpect(jsonPath("$.person.username").doesNotExist())
        .andExpect(jsonPath("$.person.accountStatus").value("INVITED")).andReturn();
    long relationshipId = objectMapper.readTree(relationshipResult.getResponse().getContentAsString()).get("id").asLong();
    long pendingId = objectMapper.readTree(relationshipResult.getResponse().getContentAsString()).at("/person/id").asLong();
    var created = mockMvc.perform(post("/api/network/circles").header(auth(), "Bearer " + token)
        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Private group\",\"description\":\"Friends\"}"))
        .andExpect(status().isOk()).andReturn();
    long group = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();
    for (int i=0; i<2; i++) {
      mockMvc.perform(post("/api/network/circles/"+group+"/members").header(auth(), "Bearer "+token)
          .contentType(MediaType.APPLICATION_JSON).content("{\"userId\":"+pendingId+"}")).andExpect(status().isOk());
    }
    org.assertj.core.api.Assertions.assertThat(familyJdbc.queryForList(
        "select concat(n.entity_type, ':', d.channel) from notifications n join notification_deliveries d on d.notification_id=n.id where n.user_id=? and n.type='INVITATION' and n.action_url='/auth'",
        String.class,pendingId)).containsExactlyInAnyOrder("RELATIONSHIP:EMAIL","RELATIONSHIP:SMS","CIRCLE:EMAIL","CIRCLE:SMS");

    mockMvc.perform(put("/api/network/relationships/" + relationshipId).header(auth(), "Bearer " + token)
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"contactName\":\"Rambabu Updated\",\"contactPhone\":\"+15550110006\",\"contactEmail\":\"private-contact@test.example\",\"type\":\"Relative\",\"visibilityScope\":\"RELATIVES\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.person.displayName").value("Rambabu Updated"))
        .andExpect(jsonPath("$.contactPhone").value("+15550110006"))
        .andExpect(jsonPath("$.contactEmail").value("private-contact@test.example"))
        .andExpect(jsonPath("$.type").value("Relative"))
        .andExpect(jsonPath("$.visibilityScope").value("RELATIVES"));

    mockMvc.perform(get("/api/network/search").param("q", "Updated").header(auth(), "Bearer " + token))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].displayName").value("Rambabu Updated"));

    mockMvc.perform(get("/api/network/relationships").header(auth(), "Bearer " + token))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].person.phoneNumber").doesNotExist())
        .andExpect(jsonPath("$[0].contactPhone").value("+15550110006"))
        .andExpect(jsonPath("$[0].contactEmail").value("private-contact@test.example"))
        .andExpect(jsonPath("$[0].visibilityScope").value("RELATIVES"));
  }

  @Test
  void relationshipGenderAndBirthDatePersistWithoutChangingAnotherProfile() throws Exception {
    createUser("personal-fields-owner", "+15550118001", "Owner", "Fields", "City");
    JsonNode other=createUser("personal-fields-person", "+15550118002", "Person", "Fields", "City");
    String token=login("+15550118001");
    String payload="{\"fullName\":\"Father Fields\",\"phoneNumber\":\"+15550118002\",\"type\":\"Father\",\"visibilityScope\":\"RELATIVES\",\"gender\":\"MALE\",\"dateOfBirth\":\"1960-02-04\"}";
    mockMvc.perform(post("/api/network/relationships/add-person").header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content(payload))
      .andExpect(status().isOk()).andExpect(jsonPath("$.person.gender").value("MALE")).andExpect(jsonPath("$.dateOfBirth").value("1960-02-04"));
    mockMvc.perform(get("/api/network/relationships").header(auth(),"Bearer "+token))
      .andExpect(status().isOk()).andExpect(jsonPath("$[0].person.gender").value("MALE")).andExpect(jsonPath("$[0].dateOfBirth").value("1960-02-04"));
    String otherToken=login("+15550118002");
    mockMvc.perform(get("/api/profile/me").header(auth(),"Bearer "+otherToken))
      .andExpect(status().isOk()).andExpect(jsonPath("$.gender").doesNotExist()).andExpect(jsonPath("$.dateOfBirth").doesNotExist());
    mockMvc.perform(post("/api/network/relationships").header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON)
      .content("{\"relatedUserId\":"+other.get("id").asLong()+",\"type\":\"Father\",\"visibilityScope\":\"RELATIVES\",\"gender\":\"INVALID\"}"))
      .andExpect(status().isBadRequest());
  }

  @Test
  void multipleSpouseChildrenKeepTheirChosenParentAndAmbiguousRequestsCreateNothing() throws Exception {
    createUser("parentage-owner","+15550119001","Owner","Parentage","City");
    var first=createUser("parentage-first","+15550119002","First","Partner","City");
    var second=createUser("parentage-second","+15550119003","Second","Partner","City");
    var foreign=createUser("parentage-foreign","+15550119004","Foreign","Person","City");
    String token=login("+15550119001");
    for(String phone:java.util.List.of("+15550119002","+15550119003"))mockMvc.perform(post("/api/network/relationships/add-person").header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content("{\"fullName\":\"Partner\",\"phoneNumber\":\""+phone+"\",\"type\":\"Wife\",\"visibilityScope\":\"RELATIVES\"}")).andExpect(status().isOk());
    mockMvc.perform(get("/api/network/relationships/parent-options").header(auth(),"Bearer "+token)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
    mockMvc.perform(get("/api/network/relationships/parent-options").param("parentUserId",foreign.get("id").asText()).header(auth(),"Bearer "+token)).andExpect(status().isNotFound());
    String child="{\"fullName\":\"Parentage child\",\"type\":\"Son\",\"identityType\":\"MANAGED\",\"managedCategory\":\"OTHER\",\"visibilityScope\":\"RELATIVES\"";
    long usersBefore=familyJdbc.queryForObject("SELECT COUNT(*) FROM users",Long.class);
    mockMvc.perform(post("/api/network/relationships/add-person").header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content(child+"}")).andExpect(status().isBadRequest());
    mockMvc.perform(post("/api/network/relationships/add-person").header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content(child+",\"coParentUserId\":"+foreign.get("id").asLong()+"}")).andExpect(status().isBadRequest());
    org.junit.jupiter.api.Assertions.assertEquals(usersBefore,familyJdbc.queryForObject("SELECT COUNT(*) FROM users",Long.class));
    for(var parent:java.util.List.of(first,second))mockMvc.perform(post("/api/network/relationships/add-person").header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content(child+",\"coParentUserId\":"+parent.get("id").asLong()+"}")).andExpect(status().isOk()).andExpect(jsonPath("$.coParentUserId").value(parent.get("id").asLong()));
    mockMvc.perform(post("/api/network/relationships/add-person").header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content(child+",\"otherParentUnknown\":true}")).andExpect(status().isOk()).andExpect(jsonPath("$.coParentUserId").doesNotExist());
  }

  @Test
  void completeEditorPersistsAndClearsFieldsWithoutLeakingPrivateNotes() throws Exception {
    JsonNode owner=createUser("edit-all-owner","+15550111101","Owner","Edit","Hyderabad");
    JsonNode other=createUser("edit-all-other","+15550111102","Other","Edit","Hyderabad");
    String token=login(owner.get("phoneNumber").asText()),otherToken=login(other.get("phoneNumber").asText());
    JsonNode anchor=objectMapper.readTree(mockMvc.perform(post("/api/network/relationships/add-person").header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content("{\"fullName\":\"Anchor\",\"identityType\":\"MANAGED\",\"managedCategory\":\"OTHER\",\"type\":\"Father\",\"visibilityScope\":\"RELATIVES\"}")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    JsonNode row=objectMapper.readTree(mockMvc.perform(post("/api/network/relationships/add-person").header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content("{\"fullName\":\"Memorial\",\"identityType\":\"MANAGED\",\"managedCategory\":\"MEMORIAL\",\"type\":\"Mother\",\"visibilityScope\":\"RELATIVES\",\"dateOfBirth\":\"1940-01-02\",\"dateOfDeath\":\"2020-01-02\",\"notes\":\"Original guardian notes\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.deceased").value(true)).andExpect(jsonPath("$.canEditManagedProfile").value(true)).andReturn().getResponse().getContentAsString());
    long id=row.get("id").asLong(),person=row.get("person").get("id").asLong(),parent=anchor.get("person").get("id").asLong();
    String all="{\"contactName\":\"Edited person\",\"contactPhone\":\"+15550111103\",\"contactEmail\":\"private@example.test\",\"type\":\"Mother\",\"visibilityScope\":\"FRIENDS_RELATIVES\",\"gender\":\"FEMALE\",\"dateOfBirth\":\"1941-02-03\",\"dateOfDeath\":\"2021-04-05\",\"milestoneDate\":\"1961-06-07\",\"deceased\":true,\"managedCategory\":\"MEMORIAL\",\"notes\":\"Private edited notes\",\"changeRelativeTo\":true,\"relativeToUserId\":"+parent+",\"otherParentUnknown\":true}";
    mockMvc.perform(put("/api/network/relationships/"+id).header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content(all)).andExpect(status().isOk()).andExpect(jsonPath("$.relativeToUserId").value(parent)).andExpect(jsonPath("$.person.gender").value("FEMALE")).andExpect(jsonPath("$.person.displayName").value("Edited person")).andExpect(jsonPath("$.notes").value("Private edited notes")).andExpect(jsonPath("$.dateOfBirth").value("1941-02-03")).andExpect(jsonPath("$.dateOfDeath").value("2021-04-05")).andExpect(jsonPath("$.milestoneDate").value("1961-06-07"));
    mockMvc.perform(put("/api/network/relationships/"+id).header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content(all.replace("2021-04-05","1930-01-01"))).andExpect(status().isBadRequest());
    mockMvc.perform(put("/api/network/relationships/"+id).header(auth(),"Bearer "+otherToken).contentType(MediaType.APPLICATION_JSON).content(all)).andExpect(status().isForbidden());
    JsonNode privateOther=objectMapper.readTree(mockMvc.perform(post("/api/network/relationships").header(auth(),"Bearer "+otherToken).contentType(MediaType.APPLICATION_JSON).content("{\"relatedUserId\":"+person+",\"type\":\"Relative\",\"visibilityScope\":\"FRIENDS\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.notes").isEmpty()).andExpect(jsonPath("$.canEditManagedProfile").value(false)).andReturn().getResponse().getContentAsString());
    mockMvc.perform(put("/api/network/relationships/"+privateOther.get("id").asLong()).header(auth(),"Bearer "+otherToken).contentType(MediaType.APPLICATION_JSON).content("{\"contactName\":\"Private name\",\"type\":\"Relative\",\"visibilityScope\":\"FRIENDS\",\"managedCategory\":\"OTHER\"}")).andExpect(status().isForbidden());
    mockMvc.perform(put("/api/network/relationships/"+id).header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content("{\"contactName\":\"Edited person\",\"type\":\"Mother\",\"visibilityScope\":\"RELATIVES\",\"deceased\":false,\"managedCategory\":\"OTHER\",\"dateOfBirth\":\"\",\"dateOfDeath\":\"\",\"milestoneDate\":\"\",\"gender\":\"UNSPECIFIED\",\"notes\":\"\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.deceased").value(false)).andExpect(jsonPath("$.dateOfBirth").value("")).andExpect(jsonPath("$.dateOfDeath").value("")).andExpect(jsonPath("$.notes").value("")).andExpect(jsonPath("$.person.managedCategory").value("OTHER")).andExpect(jsonPath("$.relativeToUserId").value(parent));
    JsonNode persisted=objectMapper.readTree(mockMvc.perform(get("/api/network/relationships").header(auth(),"Bearer "+token)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    for(JsonNode saved:persisted)if(saved.get("id").asLong()==id){org.junit.jupiter.api.Assertions.assertEquals("",saved.get("dateOfBirth").asText());org.junit.jupiter.api.Assertions.assertEquals("",saved.get("dateOfDeath").asText());org.junit.jupiter.api.Assertions.assertFalse(saved.get("deceased").asBoolean());org.junit.jupiter.api.Assertions.assertEquals("",saved.get("notes").asText());}
    mockMvc.perform(put("/api/network/relationships/"+id).header(auth(),"Bearer "+token).contentType(MediaType.APPLICATION_JSON).content("{\"contactName\":\"Edited person\",\"type\":\"Mother\",\"visibilityScope\":\"RELATIVES\",\"changeRelativeTo\":true,\"relativeToUserId\":"+person+"}")).andExpect(status().isBadRequest());
  }

  private JsonNode createUser(String username, String phone, String firstName, String surname, String location) throws Exception {
    MvcResult result = mockMvc.perform(post("/api/users").contentType(MediaType.APPLICATION_JSON)
        .content(userJson(username, phone, firstName, surname, location)))
        .andExpect(status().isOk()).andReturn();
    return objectMapper.readTree(result.getResponse().getContentAsString());
  }

  private String login(String phone) throws Exception {
    MvcResult result = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
        .content("{\"identifier\":\"" + phone + "\",\"password\":\"secret123\"}"))
        .andExpect(status().isOk()).andReturn();
    return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
  }

  private String userJson(String username, String phone, String firstName, String surname, String location) throws Exception {
    return objectMapper.writeValueAsString(new UserPayload(username, phone, "secret123", firstName, surname, location));
  }
  private String auth() { return HttpHeaders.AUTHORIZATION; }
  private record UserPayload(String username, String phoneNumber, String password, String firstName, String surname, String location) {}
}
