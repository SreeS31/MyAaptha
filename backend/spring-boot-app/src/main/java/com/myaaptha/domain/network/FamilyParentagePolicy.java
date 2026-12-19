package com.myaaptha.domain.network;

import com.myaaptha.domain.relationship.model.RelationshipEntity;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Parent choices belong to one owner's tree, never to a name or gender guess. */
public final class FamilyParentagePolicy {
  private FamilyParentagePolicy() {}
  public static boolean child(String type){return Set.of("son","daughter","child").contains(type.toLowerCase(Locale.ROOT));}
  public static boolean parent(String type){return Set.of("father","mother","parent").contains(type.toLowerCase(Locale.ROOT));}
  public static long anchor(long owner,RelationshipEntity row){return row.getRelativeToUserId()==null?owner:row.getRelativeToUserId();}
  private static void pair(Map<Long,Set<Long>> map,long a,long b){if(a!=b){map.computeIfAbsent(a,k->new LinkedHashSet<>()).add(b);map.computeIfAbsent(b,k->new LinkedHashSet<>()).add(a);}}
  public static Set<Long> options(long owner,long primary,List<RelationshipEntity> rows){
    return new LinkedHashSet<>(allOptions(owner,rows).getOrDefault(primary,Set.of()));
  }
  public static Map<Long,Set<Long>> allOptions(long owner,List<RelationshipEntity> rows){
    Map<Long,Set<Long>> partners=new HashMap<>();Map<Long,List<RelationshipEntity>> parents=new HashMap<>();Set<Long> known=new HashSet<>();known.add(owner);
    for(var row:rows){long a=anchor(owner,row),b=row.getRelatedUserId();known.add(b);
      if(Set.of("wife","husband","spouse").contains(row.getType().toLowerCase(Locale.ROOT)))pair(partners,a,b);
      if(parent(row.getType()))parents.computeIfAbsent(a,k->new ArrayList<>()).add(row);
      if(row.getCoParentUserId()!=null&&(child(row.getType())||parent(row.getType())))pair(partners,child(row.getType())?a:b,row.getCoParentUserId());
    }
    // A recorded father and mother of the same person are a known parent pair.
    // More than one candidate of either kind is deliberately not paired.
    for(var group:parents.values())if(group.size()==2){var father=group.stream().filter(r->r.getType().equalsIgnoreCase("Father")).toList();var mother=group.stream().filter(r->r.getType().equalsIgnoreCase("Mother")).toList();if(father.size()==1&&mother.size()==1)pair(partners,father.getFirst().getRelatedUserId(),mother.getFirst().getRelatedUserId());}
    for(var entry:partners.entrySet()){entry.getValue().retainAll(known);entry.getValue().remove(entry.getKey());}return partners;
  }
  public static Map<Long,Long> displayParents(long owner,List<RelationshipEntity> rows) {
    var candidates = allOptions(owner,rows);
    Map<Long,Long> spouses = new HashMap<>();
    Set<Long> hasParentRecord = new HashSet<>();
    for (var row : rows) {
      long primary = anchor(owner,row);
      if (parent(row.getType())) hasParentRecord.add(primary);
      if (Set.of("wife","husband","spouse").contains(row.getType().toLowerCase(Locale.ROOT))) {
        spouses.put(primary,row.getRelatedUserId());
        spouses.put(row.getRelatedUserId(),primary);
      }
    }
    Map<Long,Long> result = new HashMap<>();
    for (var row : rows) {
      if (!child(row.getType()) || row.getCoParentUserId()!=null || row.isOtherParentUnknown()
          || hasParentRecord.contains(row.getRelatedUserId())) continue;
      long primary = anchor(owner,row);
      Long spouse = spouses.get(primary);
      if (spouse!=null && !spouse.equals(row.getRelatedUserId())
          && candidates.getOrDefault(primary,Set.of()).size()==1) {
        result.put(row.getRelatedUserId(),spouse);
      }
    }
    return result;
  }

  public static Long choose(long owner,long primary,long child,Long requested,Boolean unknown,List<RelationshipEntity> rows){
    var candidates=options(owner,primary,rows);candidates.remove(child);
    if(Boolean.TRUE.equals(unknown)){if(requested!=null)throw bad("Choose an other parent or mark the parent as unspecified, not both.");return null;}
    if(requested!=null){if(requested==primary||requested==child||!candidates.contains(requested))throw bad("Choose an other parent from this person's recorded partners in your tree.");return requested;}
    if(candidates.size()>1)throw bad("This person has more than one partner. Choose the child's other parent, or select Parent not specified.");
    return candidates.stream().findFirst().orElse(null);
  }
  public static void validate(long owner,long related,String type,Long relativeTo,Long coParent,Long replacing,List<RelationshipEntity> rows){
    if(!child(type)&&!parent(type)){if(coParent!=null)throw bad("Other parent applies only to a parent or child relationship.");return;}
    long a=relativeTo==null?owner:relativeTo,primary=child(type)?a:related,target=child(type)?related:a;
    Map<Long,Set<Long>> children=new HashMap<>();
    for(var row:rows){if(replacing!=null&&Objects.equals(replacing,row.getId()))continue;long x=anchor(owner,row),y=row.getRelatedUserId();if(parent(row.getType())){long swap=x;x=y;y=swap;}else if(!child(row.getType()))continue;children.computeIfAbsent(x,k->new HashSet<>()).add(y);if(row.getCoParentUserId()!=null)children.computeIfAbsent(row.getCoParentUserId(),k->new HashSet<>()).add(y);}
    for(long candidate:coParent==null?new long[]{primary}:new long[]{primary,coParent}){
      if(candidate==target)throw bad("A person cannot be their own parent.");
      Set<Long> seen=new HashSet<>();ArrayDeque<Long> pending=new ArrayDeque<>();pending.add(target);
      while(!pending.isEmpty()){long id=pending.removeFirst();if(!seen.add(id))continue;if(id==candidate)throw bad("This relationship would create a parent-child cycle. Review the existing parent links.");pending.addAll(children.getOrDefault(id,Set.of()));}
    }
  }
  private static ResponseStatusException bad(String message){return new ResponseStatusException(HttpStatus.BAD_REQUEST,message);}
}
