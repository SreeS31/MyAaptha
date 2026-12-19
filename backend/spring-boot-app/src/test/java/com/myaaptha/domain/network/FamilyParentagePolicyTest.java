package com.myaaptha.domain.network;
import static org.junit.jupiter.api.Assertions.*;
import com.myaaptha.domain.relationship.model.RelationshipEntity;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
class FamilyParentagePolicyTest {
 @Test void childrenAddedBeforeSpousesUseOnlyTheUniquePairForDisplay(){
   var older=row(4,"Son",null,null);
   var unknown=row(5,"Daughter",null,null);
   unknown.setOtherParentUnknown(true);
   var rows=new ArrayList<>(List.of(older,unknown,row(2,"Wife",null,null),
       row(6,"Brother",null,null),row(7,"Husband",6L,null),row(8,"Daughter",6L,null)));
   assertEquals(Map.of(4L,2L,8L,7L),FamilyParentagePolicy.displayParents(1,rows));
   assertNull(older.getCoParentUserId());
   rows.add(row(3,"Wife",null,null));
   assertEquals(Map.of(8L,7L),FamilyParentagePolicy.displayParents(1,rows));
 }
 private RelationshipEntity row(long person,String type,Long anchor,Long co){var r=new RelationshipEntity();r.setOwnerUserId(1L);r.setRelatedUserId(person);r.setType(type);r.setRelativeToUserId(anchor);r.setCoParentUserId(co);return r;}
 @Test void multiplePartnersRequireAnExplicitChoiceAndNeverGuessByGender(){
  var rows=List.of(row(2,"Wife",null,null),row(3,"Wife",null,null));
  assertEquals(Set.of(2L,3L),FamilyParentagePolicy.options(1,1,rows));
  assertThrows(ResponseStatusException.class,()->FamilyParentagePolicy.choose(1,1,4,null,null,rows));
  assertEquals(2L,FamilyParentagePolicy.choose(1,1,4,2L,null,rows));
  assertNull(FamilyParentagePolicy.choose(1,1,4,null,true,rows));
  assertThrows(ResponseStatusException.class,()->FamilyParentagePolicy.choose(1,1,4,9L,null,rows));
 }
 @Test void singlePartnerIsAutomaticAndUnrelatedFamilyDoesNotLeakIntoChoices(){
  var rows=List.of(row(2,"Father",null,null),row(3,"Mother",null,null),row(4,"Wife",2L,null));
  assertEquals(Set.of(3L,4L),FamilyParentagePolicy.options(1,2,rows));
  assertEquals(2L,FamilyParentagePolicy.choose(1,4,5,null,null,rows));
  assertTrue(FamilyParentagePolicy.options(1,1,rows).isEmpty());
 }
 @Test void duplicateParentRolesAreNotArbitrarilyPaired(){
  var rows=List.of(row(2,"Father",null,null),row(3,"Mother",null,null),row(4,"Mother",null,null));
  assertTrue(FamilyParentagePolicy.options(1,2,rows).isEmpty());
 }
 @Test void bothParentDirectionsRejectCyclesAndSelfParentage(){
  var rows=List.of(row(2,"Son",null,null),row(3,"Son",2L,null));
  assertThrows(ResponseStatusException.class,()->FamilyParentagePolicy.validate(1,1,"Son",3L,null,null,rows));
  assertThrows(ResponseStatusException.class,()->FamilyParentagePolicy.validate(1,3,"Father",null,null,null,rows));
  assertThrows(ResponseStatusException.class,()->FamilyParentagePolicy.validate(1,3,"Son",2L,3L,null,rows));
 }
 @Test void deepFiveHundredPersonBranchesAreValidatedWithoutRecursion(){
  var rows=new ArrayList<RelationshipEntity>();for(long id=2;id<=502;id++)rows.add(row(id,"Son",id==2?null:id-1,null));
  assertThrows(ResponseStatusException.class,()->FamilyParentagePolicy.validate(1,1,"Son",502L,null,null,rows));
  assertDoesNotThrow(()->FamilyParentagePolicy.validate(1,503,"Son",502L,null,null,rows));
 }
}
