package com.myaaptha.domain.finance;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.*;
import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.relationship.model.RelationshipEntity;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties={"security.fields.enabled=true","security.fields.allow-legacy-reads=true","security.fields.keys=primary=AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE="}) @AutoConfigureMockMvc
class HouseholdPlanTest {
 @Autowired MockMvc mvc;@Autowired ObjectMapper json;@Autowired JdbcTemplate db;@Autowired RelationshipRepository relationships;
 String member()throws Exception{String name="plan-"+UUID.randomUUID();mvc.perform(post("/api/users").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("username",name,"password","HouseholdSecret123","phoneNumber","+1775"+String.format("%010d",Math.abs(UUID.randomUUID().getLeastSignificantBits()%10000000000L)))))).andExpect(status().isOk());var response=mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("identifier",name,"password","HouseholdSecret123")))).andExpect(status().isOk()).andReturn();return "Bearer "+json.readTree(response.getResponse().getContentAsString()).get("accessToken").asText();}
 com.fasterxml.jackson.databind.node.ObjectNode data(){return json.valueToTree(HouseholdProjectionTest.plan(List.of(HouseholdProjectionTest.item("Salary","INCOME","1000","MONTHLY","2027-01-01",null,"0")),List.of()));}
 String body(JsonNode data,long version)throws Exception{return json.writeValueAsString(Map.of("data",data,"version",version));}
 long user(String token)throws Exception{return json.readTree(mvc.perform(get("/api/auth/me").header("Authorization",token)).andReturn().getResponse().getContentAsString()).get("id").asLong();}
 @Test void automaticCreationRetriesAreOwnerScopedAndDoNotDuplicateOrOverwritePlans()throws Exception{
  String owner=member(),other=member();String key=UUID.randomUUID().toString();var plan=data();
  var input=json.createObjectNode().put("version",0).put("clientRequestId",key).set("data",plan);
  var first=json.readTree(mvc.perform(post("/api/finance/plans").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(input))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  plan.put("name","Edited while first response was lost");
  var retry=json.readTree(mvc.perform(post("/api/finance/plans").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(input))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  assertThat(retry.get("id")).isEqualTo(first.get("id"));assertThat(retry.get("version")).isEqualTo(first.get("version"));assertThat(retry.get("data").get("name")).isEqualTo(first.get("data").get("name"));
  assertThat(db.queryForObject("SELECT count(*) FROM household_financial_plans WHERE user_id=?",Integer.class,user(owner))).isEqualTo(1);
  mvc.perform(put("/api/finance/plans/"+first.get("id").asLong()).header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(body(plan,first.get("version").asLong()))).andExpect(status().isOk()).andExpect(jsonPath("$.data.name").value("Edited while first response was lost"));
  var second=json.readTree(mvc.perform(post("/api/finance/plans").header("Authorization",other).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(input))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());assertThat(second.get("id")).isNotEqualTo(first.get("id"));
  mvc.perform(post("/api/finance/plans").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content("{\"version\":0,\"clientRequestId\":\"invalid\",\"data\":"+json.writeValueAsString(plan)+"}")).andExpect(status().isBadRequest());
 }
 @Test void plansAreEncryptedPrivateVersionedAndDoNotCreateActualTransactions()throws Exception{
  String owner=member(),other=member();var data=data();var response=mvc.perform(post("/api/finance/plans").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(body(data,0))).andExpect(status().isOk()).andReturn();var saved=json.readTree(response.getResponse().getContentAsString());long id=saved.get("id").asLong(),version=saved.get("version").asLong();
  assertThat(db.queryForObject("SELECT payload FROM household_financial_plans WHERE id=?",String.class,id)).startsWith("enc:v1:").doesNotContain("Salary");
  mvc.perform(get("/api/finance/plans/"+id).header("Authorization",other)).andExpect(status().isNotFound());mvc.perform(get("/api/finance/plans").header("Authorization",other)).andExpect(jsonPath("$").isEmpty());
  mvc.perform(put("/api/finance/plans/"+id).header("Authorization",other).contentType(MediaType.APPLICATION_JSON).content(body(data,version))).andExpect(status().isNotFound());
  data.put("name","Revised household");mvc.perform(put("/api/finance/plans/"+id).header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(body(data,version))).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(version+1));
  mvc.perform(put("/api/finance/plans/"+id).header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(body(data,version))).andExpect(status().isConflict());
  mvc.perform(delete("/api/finance/plans/"+id).param("version",""+version).header("Authorization",owner)).andExpect(status().isConflict());mvc.perform(delete("/api/finance/plans/"+id).param("version",""+(version+1)).header("Authorization",other)).andExpect(status().isNotFound());
  mvc.perform(post("/api/finance/plans/preview").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(data))).andExpect(status().isOk()).andExpect(jsonPath("$.months.length()").value(360));
  mvc.perform(get("/api/finance/summary").header("Authorization",owner)).andExpect(jsonPath("$.transactions").isEmpty());
  mvc.perform(delete("/api/finance/plans/"+id).param("version",""+(version+1)).header("Authorization",owner)).andExpect(status().isNoContent());mvc.perform(get("/api/finance/plans/"+id).header("Authorization",owner)).andExpect(status().isNotFound());
 }
 @Test void relationshipSuggestionsAreOwnedReviewedAndCrossAccountReferencesAreDenied()throws Exception{
  String owner=member(),other=member();var row=new RelationshipEntity();row.setOwnerUserId(user(owner));row.setType("Son");row.setContactName("Synthetic child");row.setRelatedBirthDate("2015-02-28");row=relationships.saveAndFlush(row);
  mvc.perform(get("/api/finance/plans/people").header("Authorization",owner)).andExpect(status().isOk()).andExpect(jsonPath("$[0].suggestedSupportUntilAge").value(21));mvc.perform(get("/api/finance/plans/people").header("Authorization",other)).andExpect(jsonPath("$").isEmpty());
  var plan=data();var dep=json.createObjectNode().put("name","Child").put("relationshipId",row.getId()).put("birthDate","2015-02-28").put("supportUntilAge",21).put("collegeStartAge",18).put("schoolMonthly",100).put("collegeMonthly",500).put("medicalMonthly",50).put("medicalAnnualGrowthPct",0).put("medicalStepAge",60).put("medicalStepMultiplier",1);((com.fasterxml.jackson.databind.node.ArrayNode)plan.get("dependants")).add(dep);
  mvc.perform(post("/api/finance/plans/preview").header("Authorization",other).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(plan))).andExpect(status().isBadRequest());
  mvc.perform(post("/api/finance/plans/preview").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(plan))).andExpect(status().isOk());assertThat(relationships.findById(row.getId()).orElseThrow().getType()).isEqualTo("Son");
  row.setRelativeToUserId(user(other));relationships.saveAndFlush(row);
  mvc.perform(get("/api/finance/plans/people").header("Authorization",owner)).andExpect(status().isOk()).andExpect(jsonPath("$[0].suggestedSupportUntilAge").value(120)).andExpect(jsonPath("$[0].relationship").value("Tree connection"));
 }
 @Test void invalidInputsExportsAndUnsupportedHorizonsHaveSafeContracts()throws Exception{
  String owner=member();var plan=data();((com.fasterxml.jackson.databind.node.ObjectNode)plan.get("items").get(0)).put("amount",-1);
  mvc.perform(post("/api/finance/plans").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(body(plan,0))).andExpect(status().isBadRequest());
  mvc.perform(post("/api/finance/plans/preview").param("years","31").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(data()))).andExpect(status().isBadRequest());
  String csv=mvc.perform(post("/api/finance/plans/export").param("period","QUARTER").param("years","5").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(data()))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();assertThat(csv).contains("2027 Q1,INR,3000.00").doesNotContain("Household");
  mvc.perform(get("/api/finance/plans")).andExpect(status().isUnauthorized());
  var nullItem=data();((com.fasterxml.jackson.databind.node.ArrayNode)nullItem.get("items")).addNull();
  mvc.perform(post("/api/finance/plans/preview").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(nullItem))).andExpect(status().isBadRequest());
 }
}
