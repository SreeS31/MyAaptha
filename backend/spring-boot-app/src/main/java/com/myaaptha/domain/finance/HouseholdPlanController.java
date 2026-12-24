package com.myaaptha.domain.finance;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.user.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.time.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController @RequestMapping("/api/finance/plans")
public class HouseholdPlanController {
 private final HouseholdPlanRepository plans;private final RelationshipRepository relationships;private final UserRepository users;private final ObjectMapper json;
 public HouseholdPlanController(HouseholdPlanRepository plans,RelationshipRepository relationships,UserRepository users,ObjectMapper json){this.plans=plans;this.relationships=relationships;this.users=users;this.json=json;}
 @jakarta.persistence.PersistenceContext private jakarta.persistence.EntityManager entityManager;
 public record Input(@Min(0) long version,@NotNull @Valid HouseholdProjection.Plan data,UUID clientRequestId) {}
 public record View(Long id,long version,HouseholdProjection.Plan data,Instant updatedAt) {}
 public record Person(Long relationshipId,String name,String relationship,String birthDate,int suggestedSupportUntilAge) {}
 private Long owner(Principal principal){return Long.valueOf(principal.getName());}
 private HouseholdPlanEntity owned(Long user,Long id){return plans.findByIdAndUserId(id,user).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Plan not found"));}
 private View view(HouseholdPlanEntity entity){try{return new View(entity.id,entity.version,json.readValue(entity.payload,HouseholdProjection.Plan.class),entity.updatedAt);}catch(Exception e){throw new IllegalStateException("Plan could not be read",e);}}
 private void validate(Long user,HouseholdProjection.Plan plan){
  try{Currency.getInstance(plan.currency());}catch(Exception e){bad("Choose a supported three-letter currency code");}
  if(plan.startDate().getYear()<1900||plan.startDate().getYear()>2200)bad("Plan start year must be between 1900 and 2200");
  for(var item:plan.items())if(item.endDate()!=null&&item.endDate().isBefore(item.startDate()))bad("An item's end date cannot precede its start date");
  Set<Long> allowed=new HashSet<>();relationships.findByOwnerUserId(user).forEach(r->allowed.add(r.getId()));Set<Long> selected=new HashSet<>();
  for(var dependant:plan.dependants()){
   if(dependant.relationshipId()!=null&&(!allowed.contains(dependant.relationshipId())||!selected.add(dependant.relationshipId())))bad("Select each of your own relationship suggestions at most once");
   if(dependant.birthDate()!=null&&(dependant.birthDate().getYear()<1800||dependant.birthDate().isAfter(plan.startDate().plusYears(30))))bad("Review the dependant birth date");
  }
  if(plan.scenarios().stream().anyMatch(s->s.name().equalsIgnoreCase("Base")))bad("Base is reserved for the unchanged scenario");
 }
 private void store(HouseholdPlanEntity entity,HouseholdProjection.Plan data){try{entity.payload=json.writeValueAsString(data);if(entity.payload.length()>1000000)bad("Plan is too large; split it into separate plans");entity.updatedAt=Instant.now();}catch(com.fasterxml.jackson.core.JsonProcessingException e){throw new IllegalStateException(e);}}
 @GetMapping public List<View> list(Principal p){return plans.findByUserIdOrderByUpdatedAtDesc(owner(p)).stream().map(this::view).toList();}
 @GetMapping("/{id}") public View get(Principal p,@PathVariable Long id){return view(owned(owner(p),id));}
 @PostMapping @Transactional public View create(Principal p,@Valid @RequestBody Input input){
  Long user=owner(p);validate(user,input.data());
  if(input.clientRequestId()!=null){
   // Serialize creation retries for this owner, including concurrent requests arriving before the first commit.
   entityManager.find(com.myaaptha.domain.user.model.UserEntity.class,user,jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
   var prior=plans.findByUserIdAndClientRequestId(user,input.clientRequestId());if(prior.isPresent())return view(prior.get());
  }
  var entity=new HouseholdPlanEntity();entity.userId=user;entity.clientRequestId=input.clientRequestId();store(entity,input.data());return view(plans.saveAndFlush(entity));
 }
 @PutMapping("/{id}") @Transactional public View update(Principal p,@PathVariable Long id,@Valid @RequestBody Input input){
  var entity=plans.lockOwned(id,owner(p)).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Plan not found"));if(entity.version!=input.version())throw new ResponseStatusException(HttpStatus.CONFLICT,"Plan changed on another device. Reload it before saving; your draft has been kept.");
  validate(owner(p),input.data());store(entity,input.data());return view(plans.saveAndFlush(entity));
 }
 @DeleteMapping("/{id}") @Transactional public ResponseEntity<Void> delete(Principal p,@PathVariable Long id,@RequestParam long version){var entity=plans.lockOwned(id,owner(p)).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Plan not found"));if(entity.version!=version)throw new ResponseStatusException(HttpStatus.CONFLICT,"Plan changed. Reload before deleting.");plans.delete(entity);plans.flush();return ResponseEntity.noContent().build();}
 @PostMapping("/year-details")
 public List<HouseholdProjection.Line> details(Principal p,@Valid @RequestBody HouseholdProjection.Plan data,@RequestParam int year,@RequestParam String option){
  validate(owner(p),data);
  try{return HouseholdProjection.details(data,year,option);}
  catch(IllegalArgumentException e){throw new ResponseStatusException(HttpStatus.BAD_REQUEST,e.getMessage());}
 }
 @PostMapping("/preview") public HouseholdProjection.Result preview(Principal p,@Valid @RequestBody HouseholdProjection.Plan data,@RequestParam(defaultValue="30") int years){validate(owner(p),data);try{return HouseholdProjection.calculate(data,years);}catch(IllegalArgumentException e){throw new ResponseStatusException(HttpStatus.BAD_REQUEST,e.getMessage());}}
 @GetMapping("/people") public List<Person> people(Principal p){
  List<Person> result=new ArrayList<>();Set<String> seen=new HashSet<>();var ownedRows=relationships.findByOwnerUserId(owner(p));
  // A "Son" edge under a grandparent is not necessarily the viewer's child.
  ownedRows.sort(Comparator.comparingInt((com.myaaptha.domain.relationship.model.RelationshipEntity r)->r.getRelativeToUserId()==null||owner(p).equals(r.getRelativeToUserId())?0:1).thenComparing(r->r.getId()));
  var userIds=ownedRows.stream().map(r->r.getRelatedUserId()).filter(Objects::nonNull).distinct().toList();
  Map<Long,com.myaaptha.domain.user.model.UserEntity> relatedUsers=new HashMap<>();users.findAllById(userIds).forEach(u->relatedUsers.put(u.getId(),u));
  for(var r:ownedRows){
   if(Boolean.TRUE.equals(r.getRelatedDeceased())||(r.getRelatedDeathDate()!=null&&!r.getRelatedDeathDate().isBlank()))continue;
   String key=r.getRelatedUserId()==null?"r"+r.getId():"u"+r.getRelatedUserId();if(!seen.add(key))continue;
   var related=relatedUsers.get(r.getRelatedUserId());String name=r.getContactName();if((name==null||name.isBlank())&&related!=null)name=related.getFirstName()==null?related.getUsername():related.getFirstName();
   String birth=r.getRelatedBirthDate();if((birth==null||birth.isBlank())&&related!=null&&owner(p).equals(related.getGuardianUserId()))birth=related.getManagedDateOfBirth();try{if(birth!=null)LocalDate.parse(birth);}catch(Exception e){birth=null;}
   boolean direct=r.getRelativeToUserId()==null||owner(p).equals(r.getRelativeToUserId());
   result.add(new Person(r.getId(),name==null?"Relationship person":name,direct?r.getType():"Tree connection",birth,direct&&Set.of("Son","Daughter").contains(r.getType())?21:120));
  }
  return result;
 }
 @PostMapping(value="/export",produces="text/csv") public ResponseEntity<String> export(Principal p,@Valid @RequestBody HouseholdProjection.Plan data,@RequestParam(defaultValue="30") int years,@RequestParam(defaultValue="YEAR") String period){
  var result=preview(p,data,years);var points=switch(period){case "MONTH"->result.months();case "QUARTER"->result.quarters();case "YEAR"->result.years();default->throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose MONTH, QUARTER or YEAR");};
  StringBuilder csv=new StringBuilder("Period,Currency,Income,Spending,Net,Cash balance,Inflation-adjusted balance\r\n");for(var point:points)csv.append(point.period()).append(',').append(data.currency()).append(',').append(point.income()).append(',').append(point.spending()).append(',').append(point.net()).append(',').append(point.balance()).append(',').append(point.realBalance()).append("\r\n");
  return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=household-projection.csv").body(csv.toString());
 }
 private static void bad(String message){throw new ResponseStatusException(HttpStatus.BAD_REQUEST,message);}
}
