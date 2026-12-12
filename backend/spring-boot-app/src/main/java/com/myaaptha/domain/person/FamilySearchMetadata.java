package com.myaaptha.domain.person;

import com.myaaptha.domain.person.model.PersonRecordEntity;
import com.myaaptha.domain.profile.UserProfileRepository;
import com.myaaptha.domain.profile.model.UserProfileEntity;
import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.relationship.model.RelationshipEntity;
import com.myaaptha.domain.privacy.UserBlockRepository;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.domain.user.model.UserEntity;
import java.security.Principal;
import java.util.*;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Bulk search fields from the caller's graph and private records, never another owner's notes. */
@RestController
public class FamilySearchMetadata {
 public record Detail(Long id,String occupation,String location,String dateOfBirth){}
 private final RelationshipRepository relationships;private final PersonRecordRepository records;private final UserRepository users;private final UserProfileRepository profiles;private final UserBlockRepository blocks;
 public FamilySearchMetadata(RelationshipRepository r,PersonRecordRepository p,UserRepository u,UserProfileRepository profiles,UserBlockRepository b){relationships=r;records=p;users=u;this.profiles=profiles;blocks=b;}
 private String joined(String... values){return String.join(" ",Arrays.stream(values).filter(Objects::nonNull).map(String::trim).filter(s->!s.isEmpty()).toList());}
 @GetMapping("/api/network/relationships/search-metadata") @Transactional(readOnly=true)
 public ResponseEntity<List<Detail>> get(Principal principal){
  long owner=Long.parseLong(principal.getName());var rows=relationships.findByOwnerUserId(owner);var ids=new LinkedHashSet<Long>();ids.add(owner);rows.forEach(r->ids.add(r.getRelatedUserId()));
  for(var block:blocks.findByBlockerUserIdOrBlockedUserId(owner,owner)){ids.remove(owner==block.getBlockerUserId()?block.getBlockedUserId():block.getBlockerUserId());}
  var contacts=new HashMap<Long,PersonRecordEntity>();records.findByOwnerUserId(owner).forEach(r->{if(ids.contains(r.getPersonUserId()))contacts.put(r.getPersonUserId(),r);});
  var people=new HashMap<Long,UserEntity>();var details=new HashMap<Long,UserProfileEntity>();var list=new ArrayList<>(ids);
  for(int start=0;start<list.size();start+=500){var batch=list.subList(start,Math.min(start+500,list.size()));users.findAllById(batch).forEach(p->people.put(p.getId(),p));profiles.findAllById(batch).forEach(p->details.put(p.getUserId(),p));}
  var relations=new HashMap<Long,RelationshipEntity>();rows.forEach(r->relations.put(r.getRelatedUserId(),r));var result=new ArrayList<Detail>();
  for(long id:ids){var user=people.get(id);if(user==null)continue;boolean ownProfile=id==owner||Objects.equals(user.getGuardianUserId(),owner);var profile=ownProfile?details.get(id):null;var record=contacts.get(id);var relation=relations.get(id);
   String occupation=record!=null&&record.getOccupation()!=null?record.getOccupation():profile==null?null:joined(profile.getJobTitle(),profile.getEmployer(),profile.getInstitution());
   String location=joined(user.getLocation(),record==null?null:record.getCity(),record==null?null:record.getCountry());
   String birth=relation!=null&&relation.getRelatedBirthDate()!=null?relation.getRelatedBirthDate():record!=null&&record.getDateOfBirth()!=null?record.getDateOfBirth():ownProfile&&"MANAGED".equals(user.getIdentityType())?user.getManagedDateOfBirth():profile==null?null:profile.getDateOfBirth();
   result.add(new Detail(id,occupation,location,birth));
  }
  return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
 }
}
