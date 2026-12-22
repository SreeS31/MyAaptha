package com.myaaptha.domain.network.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateRelationshipRequest(@NotBlank @Size(max=200) String contactName,
    @Pattern(regexp="^$|\\+?[0-9 ()-]{7,32}",message="must be a valid phone number") String contactPhone,
    @Email @Size(max=254) String contactEmail, @NotBlank @Size(max=80) String type,
    @NotBlank @Pattern(regexp="PUBLIC|FRIENDS|RELATIVES|FRIENDS_RELATIVES|COLLEAGUES|PRIVATE|TREE") String visibilityScope,
    @Size(max=150) String visibilityCompany,
    @Pattern(regexp="^$|\\d{4}-\\d{2}-\\d{2}") String milestoneDate,
    @Pattern(regexp="^$|\\d{4}-\\d{2}-\\d{2}") String dateOfBirth,
    @Pattern(regexp="^$|\\d{4}-\\d{2}-\\d{2}") String dateOfDeath,
    @Pattern(regexp="MALE|FEMALE|OTHER|UNSPECIFIED") String gender, @jakarta.validation.constraints.Positive Long coParentUserId, Boolean otherParentUnknown,
    @jakarta.validation.constraints.Positive Long relativeToUserId, Boolean changeRelativeTo, Boolean deceased,
    @Size(max=4000) String notes, @Pattern(regexp="CHILD|MEMORIAL|OTHER") String managedCategory,
    @jakarta.validation.Valid ParentageEdit parentage) {
  public record ParentageEdit(@jakarta.validation.constraints.NotNull @jakarta.validation.constraints.Positive Long relationshipId,
      @jakarta.validation.constraints.Positive Long coParentUserId, @jakarta.validation.constraints.NotNull Boolean otherParentUnknown,
      @jakarta.validation.constraints.Positive Long expectedCoParentUserId) {}
  public UpdateRelationshipRequest(String contactName,String contactPhone,String contactEmail,String type,String visibilityScope,String visibilityCompany,String milestoneDate,String dateOfBirth,String dateOfDeath,String gender,Long coParentUserId,Boolean otherParentUnknown,Long relativeToUserId,Boolean changeRelativeTo,Boolean deceased,String notes,String managedCategory){this(contactName,contactPhone,contactEmail,type,visibilityScope,visibilityCompany,milestoneDate,dateOfBirth,dateOfDeath,gender,coParentUserId,otherParentUnknown,relativeToUserId,changeRelativeTo,deceased,notes,managedCategory,null);}
  public UpdateRelationshipRequest(String contactName,String contactPhone,String contactEmail,String type,String visibilityScope,String visibilityCompany,String milestoneDate,String dateOfBirth,String dateOfDeath,String gender,Long coParentUserId,Boolean otherParentUnknown){this(contactName,contactPhone,contactEmail,type,visibilityScope,visibilityCompany,milestoneDate,dateOfBirth,dateOfDeath,gender,coParentUserId,otherParentUnknown,null,null,null,null,null);}
  public UpdateRelationshipRequest(String contactName, String contactPhone, String contactEmail, String type, String visibilityScope, String visibilityCompany, String milestoneDate, String dateOfBirth, String dateOfDeath) {
    this(contactName, contactPhone, contactEmail, type, visibilityScope, visibilityCompany, milestoneDate, dateOfBirth, dateOfDeath, null, null, null);
  }
  public UpdateRelationshipRequest(String contactName, String contactPhone, String contactEmail, String type, String visibilityScope, String visibilityCompany, String milestoneDate, String dateOfBirth, String dateOfDeath, String gender) { this(contactName, contactPhone, contactEmail, type, visibilityScope, visibilityCompany, milestoneDate, dateOfBirth, dateOfDeath, gender, null, null); }
}
