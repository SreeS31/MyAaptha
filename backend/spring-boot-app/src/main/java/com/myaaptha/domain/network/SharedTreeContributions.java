package com.myaaptha.domain.network;

import com.myaaptha.domain.network.dto.AddPersonRequest;
import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.domain.privacy.UserBlockRepository;
import com.myaaptha.domain.person.FamilySearchMetadata;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Shared actions never grant access to the owner's private contact record. */
@RestController @RequestMapping("/api/network/shared-trees")
public class SharedTreeContributions {
  private final SharedRelationshipTrees trees;private final NetworkService network;
  private final UserRepository users;private final RelationshipRepository relationships;
  private final UserBlockRepository blocks;private final JdbcTemplate jdbc;
  private final FamilySearchMetadata search;
  public SharedTreeContributions(SharedRelationshipTrees trees,NetworkService network,UserRepository users,RelationshipRepository relationships,UserBlockRepository blocks,JdbcTemplate jdbc,FamilySearchMetadata search){this.search=search;this.trees=trees;this.network=network;this.users=users;this.relationships=relationships;this.blocks=blocks;this.jdbc=jdbc;}

  @org.springframework.beans.factory.annotation.Autowired
  private com.myaaptha.platform.security.EncryptedTextConverter encryption;

  public record PrivateContact(String phone, String email) {}

  @GetMapping("/{ownerId}/contacts/{relationshipId}") @Transactional(readOnly=true)
  public ResponseEntity<PrivateContact> contact(Principal principal, @PathVariable Long ownerId, @PathVariable Long relationshipId) {
    var tree = trees.tree(principal, ownerId, false).getBody();
    if (!tree.canAddRelationships() || tree.nodes().stream().noneMatch(node -> relationshipId.equals(node.relationshipId()))) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
    var contacts = jdbc.query("SELECT private_phone, private_email FROM shared_tree_contributions WHERE tree_owner_user_id=? AND relationship_id=? AND author_user_id=?",
        (row, index) -> new PrivateContact(encryption.convertToEntityAttribute(row.getString(1)),
            encryption.convertToEntityAttribute(row.getString(2))), ownerId, relationshipId, Long.valueOf(principal.getName()));
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(contacts.isEmpty() ? new PrivateContact(null, null) : contacts.get(0));
  }

  public record Dates(String birth,String anniversary,String remembrance){}
  public record Revision(Dates previous,Dates dates){}

  private SharedRelationshipTrees.Tree memberTree(Principal principal,Long ownerId){
    long actor=Long.parseLong(principal.getName());
    var tree=trees.tree(principal,ownerId,false).getBody();
    if(!tree.canAddRelationships()||users.findById(actor).filter(u->"ACTIVE".equals(u.getAccountStatus())).isEmpty())
      throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Tree membership required");
    return tree;
  }

  private com.myaaptha.domain.relationship.model.RelationshipEntity editable(Principal principal,Long ownerId,Long relationshipId,boolean lock){
    if(lock)users.lockForTreeEdit(ownerId);
    var node=memberTree(principal,ownerId).nodes().stream().filter(n->n.relationshipId()==relationshipId)
      .findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Person unavailable"));
    var row=lock?relationships.findLockedByIdAndOwnerUserId(relationshipId,ownerId):relationships.findById(relationshipId);
    return row.filter(r->ownerId.equals(r.getOwnerUserId())&&Objects.equals(r.getRelatedUserId(),node.person().id()))
      .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Person unavailable"));
  }

  // Intersect the viewer's own searchable fields with the authorized tree.
  // Only dates already editable by this member come from the tree owner.
  @GetMapping("/{ownerId}/search-metadata")
  @Transactional(readOnly=true)
  public ResponseEntity<List<FamilySearchMetadata.Detail>> searchMetadata(
      Principal principal, @PathVariable Long ownerId) {
    var tree = memberTree(principal, ownerId);
    var personal = new HashMap<Long, FamilySearchMetadata.Detail>();
    for (var item : Objects.requireNonNull(search.get(principal).getBody())) {
      personal.put(item.id(), item);
    }
    var visible = new HashMap<Long, Long>();
    for (var node : tree.nodes()) visible.put(node.relationshipId(), node.person().id());
    var result = new ArrayList<FamilySearchMetadata.Detail>();
    if (personal.containsKey(ownerId)) result.add(personal.get(ownerId));
    var ids = new ArrayList<>(visible.keySet());
    for (int start = 0; start < ids.size(); start += 500) {
      for (var row : relationships.findAllById(ids.subList(start, Math.min(start+500, ids.size())))) {
        var id = row.getRelatedUserId();
        if (!ownerId.equals(row.getOwnerUserId()) || !Objects.equals(visible.get(row.getId()), id)) continue;
        var own = personal.get(id);
        result.add(new FamilySearchMetadata.Detail(id, own == null ? null : own.occupation(),
            own == null ? null : own.location(), row.getRelatedBirthDate()));
      }
    }
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
  }

  private Dates dates(com.myaaptha.domain.relationship.model.RelationshipEntity row){
    return new Dates(row.getRelatedBirthDate(),row.getMilestoneDate(),row.getRelatedDeathDate());
  }
  @GetMapping("/{ownerId}/relationships/{relationshipId}/dates") @Transactional(readOnly=true)
  public ResponseEntity<Dates> getDates(Principal principal,@PathVariable Long ownerId,@PathVariable Long relationshipId){
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(dates(editable(principal,ownerId,relationshipId,false)));
  }

  private String iso(String value){
    if(value==null||value.isBlank())return "";
    try{
      var date=java.time.LocalDate.parse(value);
      if(date.getYear()>0&&date.getYear()<=9999)return date.toString();
    }catch(java.time.DateTimeException ignored){}
    throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a valid date");
  }

  @PutMapping("/{ownerId}/relationships/{relationshipId}/dates") @Transactional
  public ResponseEntity<Dates> changeDates(Principal principal,@PathVariable Long ownerId,@PathVariable Long relationshipId,@RequestBody Revision request){
    var row=editable(principal,ownerId,relationshipId,true);
    if(!dates(row).equals(request.previous()))throw new ResponseStatusException(HttpStatus.CONFLICT,"Dates changed. Reopen Quick edit.");
    if(request.dates()==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Dates required");
    String birth=iso(request.dates().birth()),anniversary=iso(request.dates().anniversary()),death=iso(request.dates().remembrance());
    if(!death.isEmpty()&&!birth.isEmpty()&&death.compareTo(birth)<0)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Check birth and remembrance dates");
    if(!birth.equals(Objects.toString(row.getRelatedBirthDate(),"")))row.setRelatedBirthDate(birth);
    if(!anniversary.equals(Objects.toString(row.getMilestoneDate(),"")))row.setMilestoneDate(anniversary);
    if(!death.equals(Objects.toString(row.getRelatedDeathDate(),"")))row.setRelatedDeathDate(death);
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(dates(row));
  }

  @PostMapping("/{ownerId}/people/{personId}/circles/{circleId}") @Transactional
  public ResponseEntity<Void> circle(Principal principal,@PathVariable Long ownerId,@PathVariable Long personId,@PathVariable Long circleId){
    var tree=memberTree(principal,ownerId);
    long actor=Long.parseLong(principal.getName());
    if(actor==personId||(!ownerId.equals(personId)&&tree.nodes().stream().noneMatch(n->n.person().id()==personId)))
      throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Person unavailable");
    network.addSharedTreeMember(actor,circleId,personId);
    return ResponseEntity.noContent().build();
  }

  @PostMapping("/{ownerId}/relationships") @Transactional
  public ResponseEntity<SharedRelationshipTrees.Node> add(Principal principal,@PathVariable Long ownerId,@Valid @RequestBody AddPersonRequest input){
    long actor=Long.parseLong(principal.getName());users.lockForTreeEdit(ownerId);
    var tree=trees.tree(principal,ownerId,false).getBody();
    if(!tree.canAddRelationships()||users.findById(actor).filter(u->"ACTIVE".equals(u.getAccountStatus())).isEmpty())throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Only connected members can add to this tree");
    long anchor=input.relativeToUserId()==null?actor:input.relativeToUserId();
    Set<Long> visible=new HashSet<>();visible.add(ownerId);tree.nodes().forEach(n->visible.add(n.person().id()));
    if(!visible.contains(anchor)||input.coParentUserId()!=null&&!visible.contains(input.coParentUserId()))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a person visible in this shared tree");
    if(!Set.of("Father","Mother","Brother","Sister","Wife","Husband","Son","Daughter").stream().anyMatch(t->t.equalsIgnoreCase(input.type())))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a family relationship");
    String scope=input.visibilityScope()==null?"FRIENDS_RELATIVES":input.visibilityScope();
    if(!Set.of("PUBLIC","RELATIVES","FRIENDS","FRIENDS_RELATIVES","TREE").contains(scope))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a shared family view");
    // A guessed login identifier must never turn an add operation into an overwrite.
    var matched=new HashSet<Long>();
    if(input.email()!=null&&!input.email().isBlank())users.findByEmail(input.email().trim().toLowerCase(Locale.ROOT)).ifPresent(u->matched.add(u.getId()));
    if(input.phoneNumber()!=null&&!input.phoneNumber().isBlank()){
      String phone=input.phoneNumber().replaceAll("[ ()-]","");
      users.findByPhoneNumber(phone).ifPresent(u->matched.add(u.getId()));
    }
    for(long person:matched)if(person==ownerId||relationships.findByOwnerUserIdAndRelatedUserId(ownerId,person).isPresent()){
      if(!visible.contains(person))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Person is unavailable");
      throw new ResponseStatusException(HttpStatus.CONFLICT,"This person is already in the tree. Existing relationships were not changed");
    }
    for(long person:matched)if(blocks.blockedEitherWay(actor,person))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Person is unavailable");
    var request=new AddPersonRequest(input.fullName(),input.phoneNumber(),input.email(),input.type(),scope,null,input.identityType(),input.managedCategory(),input.dateOfBirth(),input.dateOfDeath(),input.milestoneDate(),input.notes(),anchor==ownerId?null:anchor,input.gender(),input.coParentUserId(),input.otherParentUnknown());
    var added=network.addPersonToSharedTree(ownerId,actor,request);
    if(added.coParentUserId()!=null&&!visible.contains(added.coParentUserId()))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"The other parent is not visible. Choose an available parent or mark the other parent unknown");
    if(blocks.blockedEitherWay(actor,added.person().id()))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Person is unavailable");
    if(jdbc.queryForObject("SELECT COUNT(*) FROM shared_tree_contributions WHERE relationship_id=?",Integer.class,added.id())!=0)throw new ResponseStatusException(HttpStatus.CONFLICT,"This person is already in the tree");
    jdbc.update("INSERT INTO shared_tree_contributions(relationship_id,tree_owner_user_id,author_user_id) VALUES(?,?,?)",added.id(),ownerId,actor);
    if (!Boolean.TRUE.equals(input.invitationOnly())) {
      jdbc.update("UPDATE shared_tree_contributions SET private_phone=?, private_email=? WHERE relationship_id=? AND author_user_id=?",
          encryption.convertToDatabaseColumn(input.phoneNumber()), encryption.convertToDatabaseColumn(input.email()), added.id(), actor);
    }
    var node=trees.tree(principal,ownerId,false).getBody().nodes().stream().filter(n->n.relationshipId()==added.id()).findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a view shared with your relationship category"));
    return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(node);
  }
}
