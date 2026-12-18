package com.myaaptha.domain.network;

import com.myaaptha.domain.network.dto.AddPersonRequest;
import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.domain.privacy.UserBlockRepository;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Add-only collaboration. Existing rows and private owner contact records are never returned. */
@RestController @RequestMapping("/api/network/shared-trees")
public class SharedTreeContributions {
  private final SharedRelationshipTrees trees;private final NetworkService network;
  private final UserRepository users;private final RelationshipRepository relationships;
  private final UserBlockRepository blocks;private final JdbcTemplate jdbc;
  public SharedTreeContributions(SharedRelationshipTrees trees,NetworkService network,UserRepository users,RelationshipRepository relationships,UserBlockRepository blocks,JdbcTemplate jdbc){this.trees=trees;this.network=network;this.users=users;this.relationships=relationships;this.blocks=blocks;this.jdbc=jdbc;}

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
    if(!Set.of("PUBLIC","RELATIVES","FRIENDS","FRIENDS_RELATIVES").contains(scope))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a shared family view");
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
