package com.myaaptha.domain.network;

import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.relationship.model.RelationshipEntity;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.domain.user.model.UserEntity;
import com.myaaptha.domain.profile.UserProfileRepository;
import com.myaaptha.domain.privacy.UserBlockRepository;
import java.security.Principal;
import java.util.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Read-only audience projection. Never returns an owner's private contact record. */
@RestController @RequestMapping("/api/network/shared-trees") @Transactional(readOnly=true)
public class SharedRelationshipTrees {
  private static final Set<String> FAMILY=Set.of("mother","father","wife","husband","son","daughter","brother","sister","grandmother","grandfather","granddaughter","grandson","aunt","uncle","niece","nephew","cousin","guardian","relative");
  private final RelationshipRepository relationships;private final UserRepository users;
  private final UserProfileRepository profiles;private final UserBlockRepository blocks;
  private final org.springframework.jdbc.core.JdbcTemplate db;
  public SharedRelationshipTrees(RelationshipRepository relationships,UserRepository users,UserProfileRepository profiles,UserBlockRepository blocks,org.springframework.jdbc.core.JdbcTemplate db){this.db=db;this.relationships=relationships;this.users=users;this.profiles=profiles;this.blocks=blocks;}
  public record Person(long id,String displayName,String gender,String accountStatus,String identityType){}
  public record Node(long relationshipId,Person person,String relationship,String visibilityScope,Long anchorId,boolean anchorVisible,Long coParentId){}
  public record Summary(Person owner,String audience,int people){}
  public record Page(List<Summary> items,Long nextCursor){}
  public record Edge(long from,long to,String kind){}
  public record Tree(Person owner,String audience,List<Node> nodes,List<Edge> edges,boolean readOnly,boolean canAddRelationships,Map<Long,List<Long>> parentOptions){}
  private record Audience(boolean relative,boolean friend,boolean colleague,boolean member){}
  public record Occasion(long personId,String name,String birth,String anniversary,String remembrance){}

  /** Re-evaluate membership on every calendar read, without reading private contact records. */
  public List<Occasion> occasions(long viewer){
    var excluded=blocked(viewer);
    var candidates=relationships.findByRelatedUserId(viewer).stream()
        .filter(row->!"PRIVATE".equalsIgnoreCase(row.getVisibilityScope()))
        .map(RelationshipEntity::getOwnerUserId).filter(Objects::nonNull)
        .filter(id->id!=viewer&&!excluded.contains(id)).distinct().sorted().toList();
    List<Occasion> result=new ArrayList<>();
    for(int offset=0;offset<candidates.size();offset+=100){
      var owners=candidates.subList(offset,Math.min(candidates.size(),offset+100));
      var activeOwners=new HashSet<Long>();
      users.findAllById(owners).forEach(u->{if(active(u))activeOwners.add(u.getId());});
      if(activeOwners.isEmpty())continue;
      Map<Long,List<RelationshipEntity>> groups=new LinkedHashMap<>();
      for(var r:relationships.findByOwnerUserIdInOrderByOwnerUserIdAscIdAsc(activeOwners))
        groups.computeIfAbsent(r.getOwnerUserId(),k->new ArrayList<>()).add(r);
      List<RelationshipEntity> eligible=new ArrayList<>();
      for(var group:groups.entrySet()){
        long owner=group.getKey();
        var rows=group.getValue();
        var audience=audience(owner,viewer,rows);
        var visible=rows.stream().filter(r->r.getRelatedUserId()!=null&&!excluded.contains(r.getRelatedUserId())
            &&allowed(viewer,owner,r,audience,false)).toList();
        if(visible.stream().noneMatch(r->Objects.equals(r.getRelatedUserId(),viewer)))continue;
        eligible.addAll(visible);
      }
      var ids=eligible.stream().map(RelationshipEntity::getRelatedUserId).distinct().toList();
      Map<Long,UserEntity> people=new HashMap<>();
      for(int i=0;i<ids.size();i+=500)
        users.findAllById(ids.subList(i,Math.min(i+500,ids.size()))).forEach(p->people.put(p.getId(),p));
      for(var row:eligible){
        var user=people.get(row.getRelatedUserId());
        if(user==null)continue;
        String name=String.join(" ",Objects.toString(user.getFirstName(),""),Objects.toString(user.getSurname(),"")).trim();
        if(name.isBlank())name="Family member";
        String birth=row.getRelatedBirthDate(),death=row.getRelatedDeathDate();
        if(Objects.equals(user.getGuardianUserId(),row.getOwnerUserId())){
          if(birth==null)birth=user.getManagedDateOfBirth();
          if(death==null)death=user.getManagedDateOfDeath();
        }
        boolean memorial=Boolean.TRUE.equals(row.getRelatedDeceased())||death!=null&&!death.isBlank();
        result.add(new Occasion(user.getId(),name,memorial?null:birth,memorial?null:row.getMilestoneDate(),death));
      }
    }
    return result;
  }
  public record Membership(String kind,long id,String label,String owner,String addedBy){}
  private record Source(String kind,long id,String label,long owner,Long actor){}
  private String safeName(UserEntity user){
    var name=String.join(" ",Objects.toString(user.getFirstName(),""),Objects.toString(user.getSurname(),"")).trim();
    return name.isBlank()||name.contains("@")||name.matches("[+0-9 ()-]+")?"MyAaptha member":name;
  }

  @GetMapping("/memberships")
  public ResponseEntity<List<Membership>> memberships(Principal principal){
    long viewer=Long.parseLong(principal.getName());
    var excluded=blocked(viewer);
    var sources=new ArrayList<Source>();
    for(var link:relationships.findByRelatedUserId(viewer)){
      var owner=link.getOwnerUserId();
      if(owner==null||owner==viewer||excluded.contains(owner)||"PRIVATE".equalsIgnoreCase(link.getVisibilityScope()))continue;
      // Fetch the wider graph only if the direct edge cannot establish visibility.
      if(!allowed(viewer,owner,link,audience(owner,viewer,List.of(link)),false)){
        if(link.getRelativeToUserId()==null||!allowed(viewer,owner,link,audience(owner,viewer,relationships.findByOwnerUserId(owner)),false))continue;
      }
      sources.add(new Source("TREE",owner,"Relationship tree",owner,link.getAddedByUserId()));
    }
    sources.addAll(db.query("""
        select c.id,c.name,c.owner_user_id,m.added_by_user_id,c.description
        from circle_members m join circles c on c.id=m.circle_id
        where m.user_id=? and c.owner_user_id<>? and c.auto_organized=false
        order by c.id desc
        """,(rs,i)->new Source("Circle conversation".equals(rs.getString(5))?"GROUP":"CIRCLE",
        rs.getLong(1),rs.getString(2),rs.getLong(3),rs.getObject(4,Long.class)),viewer,viewer));
    var ids=new LinkedHashSet<Long>();
    for(var s:sources){ids.add(s.owner());if(s.actor()!=null)ids.add(s.actor());}
    ids.removeAll(excluded);
    var list=new ArrayList<>(ids);
    var names=new HashMap<Long,String>();
    for(int i=0;i<list.size();i+=500)
      users.findAllById(list.subList(i,Math.min(i+500,list.size()))).stream().filter(this::active)
        .forEach(user->names.put(user.getId(),safeName(user)));
    return response(sources.stream().filter(s->names.containsKey(s.owner())&&!Objects.equals(s.actor(),viewer))
        .map(s->new Membership(s.kind(),s.id(),s.label(),names.get(s.owner()),names.get(s.actor()))).toList());
  }

  @GetMapping public ResponseEntity<Page> list(Principal principal,@RequestParam(defaultValue="ALL") String view,@RequestParam(defaultValue="0") long afterId){
    long viewer=Long.parseLong(principal.getName());if(!Set.of("ALL","PUBLIC","RELATIVES","FRIENDS").contains(view))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a valid shared-tree view");
    Set<Long> blocked=blocked(viewer);var candidates=relationships.sharedOwnerCandidates(viewer,Math.max(0,afterId),PageRequest.of(0,21));
    List<Summary> result=new ArrayList<>();int count=Math.min(candidates.size(),20);
    for(int i=0;i<count;i++){
      long owner=candidates.get(i);if(blocked.contains(owner))continue;
      var user=users.findById(owner).filter(this::active).orElse(null);if(user==null)continue;
      var rows=relationships.findByOwnerUserId(owner);var audience=audience(owner,viewer,rows);
      if(view.equals("RELATIVES")&&!audience.relative()||view.equals("FRIENDS")&&!audience.friend())continue;
      long visible=rows.stream().filter(r->allowed(viewer,owner,r,audience,view.equals("PUBLIC"))).filter(r->r.getRelatedUserId()!=null&&!blocked.contains(r.getRelatedUserId())).count();
      if(visible>0)result.add(new Summary(person(user,null),view.equals("PUBLIC")?"PUBLIC":reason(audience),Math.toIntExact(visible)));
    }
    Long next=candidates.size()>20?candidates.get(19):null;
    return response(new Page(result,next));
  }
  @GetMapping("/{ownerId}") public ResponseEntity<Tree> tree(Principal principal,@PathVariable Long ownerId,@RequestParam(defaultValue="false") boolean publicOnly){
    long viewer=Long.parseLong(principal.getName());Set<Long> blocked=blocked(viewer);
    if(blocked.contains(ownerId))throw missing();var owner=users.findById(ownerId).filter(this::active).orElseThrow(this::missing);
    var rows=relationships.findByOwnerUserId(ownerId);var audience=audience(ownerId,viewer,rows);
    var visible=rows.stream().filter(r->r.getRelatedUserId()!=null&&!blocked.contains(r.getRelatedUserId())).filter(r->allowed(viewer,ownerId,r,audience,publicOnly)).toList();
    if(visible.isEmpty())throw missing();
    var ids=visible.stream().map(RelationshipEntity::getRelatedUserId).distinct().toList();Map<Long,UserEntity> people=new HashMap<>();
    Map<Long,String> genders=new HashMap<>();
    for(int offset=0;offset<ids.size();offset+=500){var batch=ids.subList(offset,Math.min(ids.size(),offset+500));users.findAllById(batch).forEach(p->people.put(p.getId(),p));profiles.findAllById(batch).forEach(p->{if(p.getGender()!=null)genders.put(p.getUserId(),p.getGender());});}
    Set<Long> included=new HashSet<>(people.keySet());included.add(ownerId);List<Node> nodes=new ArrayList<>();
    var displayParents = FamilyParentagePolicy.displayParents(ownerId,visible);
    for(var row:visible){var p=people.get(row.getRelatedUserId());if(p==null)continue;
      Long original=row.getRelativeToUserId()==null?ownerId:row.getRelativeToUserId();boolean anchorVisible=included.contains(original);
      Long co=row.getCoParentUserId();
      if(co==null && anchorVisible)co=displayParents.get(row.getRelatedUserId());
      nodes.add(new Node(row.getId(),person(p,row.getRelatedGender()!=null?row.getRelatedGender():genders.get(p.getId())),row.getType(),row.getVisibilityScope(),anchorVisible?original:null,anchorVisible,co!=null&&included.contains(co)?co:null));
    }
    if(nodes.isEmpty())throw missing();
    Set<Edge> edges=new LinkedHashSet<>();
    for(var node:nodes){if(!node.anchorVisible())continue;long anchor=node.anchorId(),id=node.person().id();String type=node.relationship().toLowerCase(Locale.ROOT);
      if(Set.of("father","mother","grandfather","grandmother").contains(type))edges.add(new Edge(id,anchor,"PARENT"));
      else if(Set.of("son","daughter","grandson","granddaughter").contains(type)){edges.add(new Edge(anchor,id,"PARENT"));if(node.coParentId()!=null)edges.add(new Edge(node.coParentId(),id,"PARENT"));}
      else edges.add(new Edge(anchor,id,Set.of("wife","husband").contains(type)?"PARTNER":Set.of("brother","sister").contains(type)?"SIBLING":"CONNECTION"));
    }
    boolean canAdd=!publicOnly&&viewer!=ownerId&&nodes.stream().anyMatch(n->n.person().id()==viewer);
    Map<Long,List<Long>> parentOptions=new LinkedHashMap<>();
    if(canAdd)for(var entry:FamilyParentagePolicy.allOptions(ownerId,rows).entrySet())if(included.contains(entry.getKey()))parentOptions.put(entry.getKey(),entry.getValue().stream().filter(included::contains).toList());
    return response(new Tree(person(owner,profiles.findById(ownerId).map(p->p.getGender()).orElse(null)),publicOnly?"PUBLIC":reason(audience),nodes,List.copyOf(edges),true,canAdd,parentOptions));
  }
  @GetMapping("/{ownerId}/message-target/{personId}") public ResponseEntity<Person> messageTarget(Principal principal,@PathVariable Long ownerId,@PathVariable Long personId){
    long viewer=Long.parseLong(principal.getName());var tree=tree(principal,ownerId,false).getBody();
    if(viewer!=ownerId&&!tree.canAddRelationships())throw missing();
    var target=tree.owner().id()==personId?tree.owner():tree.nodes().stream().map(Node::person).filter(p->p.id()==personId).findFirst().orElseThrow(this::missing);
    if(viewer==personId||blocked(viewer).contains(personId)||!"ACTIVE".equals(target.accountStatus())||"MANAGED".equals(target.identityType()))throw missing();
    return response(target);
  }
  public boolean canMessage(long viewer,long owner,long person){try{messageTarget(()->Long.toString(viewer),owner,person);return true;}catch(ResponseStatusException e){return false;}}
  private Set<Long> blocked(long viewer){Set<Long> result=new HashSet<>();for(var row:blocks.findByBlockerUserIdOrBlockedUserId(viewer,viewer))result.add(Objects.equals(row.getBlockerUserId(),viewer)?row.getBlockedUserId():row.getBlockerUserId());return result;}
  private Audience audience(long owner,long viewer,List<RelationshipEntity> rows){
    Map<Long,Set<Long>> links=new HashMap<>();boolean friend=false,colleague=false;
    for(var row:rows){if(row.getRelatedUserId()==null)continue;long anchor=row.getRelativeToUserId()==null?owner:row.getRelativeToUserId(),person=row.getRelatedUserId();String type=row.getType()==null?"":row.getType().toLowerCase(Locale.ROOT);
      if(anchor==owner&&person==viewer){friend|=type.equals("friend");colleague|=type.equals("colleague");}
      if(FAMILY.contains(type)){links.computeIfAbsent(anchor,k->new HashSet<>()).add(person);links.computeIfAbsent(person,k->new HashSet<>()).add(anchor);}
    }
    Set<Long> seen=new HashSet<>();ArrayDeque<Long> queue=new ArrayDeque<>();queue.add(owner);seen.add(owner);
    while(!queue.isEmpty())for(long next:links.getOrDefault(queue.remove(),Set.of()))if(seen.add(next))queue.add(next);
    return new Audience(viewer!=owner&&seen.contains(viewer),friend,colleague,rows.stream().anyMatch(r->Objects.equals(r.getRelatedUserId(),viewer)&&!"PRIVATE".equalsIgnoreCase(r.getVisibilityScope())));
  }
  private boolean allowed(long viewer,long owner,RelationshipEntity row,Audience audience,boolean publicOnly){
    String scope=row.getVisibilityScope()==null?"FRIENDS":row.getVisibilityScope().toUpperCase(Locale.ROOT);
    if(scope.equals("PUBLIC"))return true;if(publicOnly)return false;if(viewer==owner)return true;
    if(audience.relative()&&Objects.equals(row.getRelatedUserId(),viewer)&&!scope.equals("PRIVATE")&&FAMILY.contains(Objects.toString(row.getType(),"").toLowerCase(Locale.ROOT)))return true;
    return switch(scope){case "TREE"->audience.member();case "COLLEAGUES"->audience.colleague() && Objects.equals(row.getRelatedUserId(),viewer);case "RELATIVES"->audience.relative();case "FRIENDS"->audience.friend();case "FRIENDS_RELATIVES"->audience.relative()||audience.friend();default->false;};
  }
  private String reason(Audience audience){return audience.relative()?"RELATIVES":audience.friend()?"FRIENDS":"PUBLIC";}
  private boolean active(UserEntity user){return "ACTIVE".equals(user.getAccountStatus());}
  private Person person(UserEntity user,String gender){String name=String.join(" ",Objects.toString(user.getFirstName(),""),Objects.toString(user.getSurname(),"")).trim();if(name.isEmpty())name=user.getUsername().startsWith("invite_")?"Not joined yet":Objects.toString(user.getUsername(),"MyAaptha member");return new Person(user.getId(),name,gender,user.getAccountStatus(),user.getIdentityType());}
  private ResponseStatusException missing(){return new ResponseStatusException(HttpStatus.NOT_FOUND,"No shared tree is available");}
  private <T> ResponseEntity<T> response(T body){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);}
}
