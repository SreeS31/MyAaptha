package com.myaaptha.domain.privacy;

import com.fasterxml.jackson.databind.JsonNode;
import com.myaaptha.domain.finance.*;
import com.myaaptha.domain.health.HealthService;
import com.myaaptha.domain.user.UserRepository;
import java.security.Principal;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Explicit individual read grants. No relationship, circle or admin role grants access. */
@RestController @RequestMapping("/api/private-shares") @Transactional(readOnly=true)
public class IndividualPrivateSharing {
 private final JdbcTemplate db;private final UserRepository users;private final UserBlockRepository blocks;private final HealthService health;private final HouseholdPlanController plans;private final FinancialTransactionRepository transactions;
 public IndividualPrivateSharing(JdbcTemplate d,UserRepository u,UserBlockRepository b,HealthService h,HouseholdPlanController p,FinancialTransactionRepository t){db=d;users=u;blocks=b;health=h;plans=p;transactions=t;}
 public record Resource(String type,long id,String title){}
 public record Grant(UUID id,long ownerId,String ownerName,long recipientId,String recipientName,String type,long resourceId,Instant createdAt){}
 public record Shared(Grant grant,Object data){}
 private long user(Principal p){return Long.parseLong(p.getName());}
 private ResponseStatusException missing(){return new ResponseStatusException(HttpStatus.NOT_FOUND,"Shared record not available");}
 private String name(long id){return users.findById(id).map(u->{String s=String.join(" ",Objects.toString(u.getFirstName(),""),Objects.toString(u.getSurname(),"")).trim();return s.isEmpty()?"MyAaptha member":s;}).orElse("MyAaptha member");}
 private Grant grant(UUID id){return db.query("SELECT * FROM individual_private_shares WHERE id=?",(rs,n)->new Grant(rs.getObject("id",UUID.class),rs.getLong("owner_user_id"),name(rs.getLong("owner_user_id")),rs.getLong("recipient_user_id"),name(rs.getLong("recipient_user_id")),rs.getString("resource_type"),rs.getLong("resource_id"),rs.getTimestamp("created_at").toInstant()),id).stream().findFirst().orElseThrow(this::missing);}
 private Object record(long owner,String kind,long id){return switch(kind){
  case "FINANCE_PLAN"->plans.get(()->Long.toString(owner),id).data();
  case "FINANCE_TRANSACTION"->{var t=transactions.findById(id).filter(v->v.getUserId().equals(owner)).orElseThrow(this::missing);yield new FinanceService.Transaction(t.getId(),t.getAmount(),t.getDirection(),t.getCategory(),t.getMerchant(),t.getDescription(),t.getOccurredAt(),t.getSource());}
  case "HEALTH_REPORT"->{var r=health.dashboard(owner).reports().stream().filter(v->v.id()==id).findFirst().orElseThrow(this::missing);yield Map.of("reportName",r.reportName(),"laboratory",Objects.toString(r.laboratory(),""),"collectedOn",r.collectedOn(),"notes",Objects.toString(r.notes(),""),"measurements",r.measurements());}
  default->throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a health report, financial plan or transaction");
 };}
 private <T> ResponseEntity<T> response(T value){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value);}
 @GetMapping("/options") public ResponseEntity<List<Resource>> options(Principal p,@RequestParam String area){long owner=user(p);List<Resource> result=new ArrayList<>();if(area.equals("HEALTH")){for(var r:health.dashboard(owner).reports())result.add(new Resource("HEALTH_REPORT",r.id(),r.reportName()+" · "+r.collectedOn()));}else if(area.equals("FINANCE")){for(var r:plans.list(p))result.add(new Resource("FINANCE_PLAN",r.id(),r.data().name()));for(var r:transactions.findByUserIdOrderByOccurredAtDesc(owner))result.add(new Resource("FINANCE_TRANSACTION",r.getId(),r.getCategory()+" · "+r.getAmount()+" · "+r.getOccurredAt()));}else throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose HEALTH or FINANCE");return response(result);}
 @GetMapping public ResponseEntity<List<Grant>> list(Principal p,@RequestParam(defaultValue="false") boolean received){long owner=user(p);String column=received?"recipient_user_id":"owner_user_id";var ids=db.query("SELECT id FROM individual_private_shares WHERE "+column+"=? ORDER BY created_at DESC",(rs,n)->rs.getObject(1,UUID.class),owner);return response(ids.stream().map(this::grant).filter(g->!received||!blocks.blockedEitherWay(g.ownerId(),g.recipientId())).filter(g->{try{record(g.ownerId(),g.type(),g.resourceId());return true;}catch(ResponseStatusException e){return false;}}).toList());}
 @PostMapping @Transactional public ResponseEntity<Grant> create(Principal p,@RequestBody JsonNode input){
  long owner=user(p);if(!input.isObject())throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a record and one person");
  input.fieldNames().forEachRemaining(k->{if(!Set.of("type","resourceId","recipientUserId").contains(k))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Only individual read-only sharing is allowed; circles, groups and edit access are not supported");});
  if(!input.path("recipientUserId").isIntegralNumber()||!input.path("resourceId").isIntegralNumber()||!input.path("recipientUserId").canConvertToLong()||!input.path("resourceId").canConvertToLong()||input.path("recipientUserId").asLong()<=0||input.path("resourceId").asLong()<=0)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose one person and one record");
  long recipient=input.path("recipientUserId").asLong(),resource=input.path("resourceId").asLong();String kind=input.path("type").asText();record(owner,kind,resource);
  if(recipient==owner||blocks.blockedEitherWay(owner,recipient)||users.findById(recipient).filter(u->"ACTIVE".equals(u.getAccountStatus())&&!"MANAGED".equals(u.getIdentityType())).isEmpty())throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose an active, unblocked MyAaptha member");
  users.lockForTreeEdit(owner).orElseThrow(this::missing);
  var existing=db.query("SELECT id FROM individual_private_shares WHERE owner_user_id=? AND recipient_user_id=? AND resource_type=? AND resource_id=?",(rs,n)->rs.getObject(1,UUID.class),owner,recipient,kind,resource);
  UUID id=existing.isEmpty()?UUID.randomUUID():existing.get(0);if(existing.isEmpty())db.update("INSERT INTO individual_private_shares(id,owner_user_id,recipient_user_id,resource_type,resource_id) VALUES(?,?,?,?,?)",id,owner,recipient,kind,resource);
  return response(grant(id));
 }
 @GetMapping("/{shareKey}") public ResponseEntity<Shared> read(Principal p,@PathVariable UUID shareKey){var g=grant(shareKey);if(user(p)!=g.ownerId()&&user(p)!=g.recipientId()||blocks.blockedEitherWay(g.ownerId(),g.recipientId()))throw missing();return response(new Shared(g,record(g.ownerId(),g.type(),g.resourceId())));}
 @DeleteMapping("/{shareKey}") @Transactional public ResponseEntity<Void> revoke(Principal p,@PathVariable UUID shareKey){if(db.update("DELETE FROM individual_private_shares WHERE id=? AND owner_user_id=?",shareKey,user(p))==0)throw missing();return ResponseEntity.noContent().build();}
}
