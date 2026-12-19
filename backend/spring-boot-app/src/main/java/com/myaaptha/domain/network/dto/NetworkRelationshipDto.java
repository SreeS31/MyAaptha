package com.myaaptha.domain.network.dto;

public record NetworkRelationshipDto(Long id, String type, String visibilityScope, String contactPhone, String contactEmail,
    String visibilityCompany, Long relativeToUserId, String milestoneDate, String dateOfBirth, String dateOfDeath,
    NetworkPersonDto person, Long coParentUserId, Boolean deceased,String notes,Boolean canEditManagedProfile,Long displayCoParentUserId) {
  public NetworkRelationshipDto(Long id,String type,String visibilityScope,String contactPhone,String contactEmail,
      String visibilityCompany,Long relativeToUserId,String milestoneDate,String dateOfBirth,String dateOfDeath,
      NetworkPersonDto person,Long coParentUserId,Boolean deceased,String notes,Boolean canEditManagedProfile) {
    this(id,type,visibilityScope,contactPhone,contactEmail,visibilityCompany,relativeToUserId,milestoneDate,
        dateOfBirth,dateOfDeath,person,coParentUserId,deceased,notes,canEditManagedProfile,null);
  }
  public NetworkRelationshipDto(Long id,String type,String visibilityScope,String contactPhone,String contactEmail,String visibilityCompany,Long relativeToUserId,String milestoneDate,String dateOfBirth,String dateOfDeath,NetworkPersonDto person,Long coParentUserId){this(id,type,visibilityScope,contactPhone,contactEmail,visibilityCompany,relativeToUserId,milestoneDate,dateOfBirth,dateOfDeath,person,coParentUserId,null,null,false);}
  public NetworkRelationshipDto(Long id,String type,String visibilityScope,String contactPhone,String contactEmail,String visibilityCompany,Long relativeToUserId,String milestoneDate,String dateOfBirth,String dateOfDeath,NetworkPersonDto person){this(id,type,visibilityScope,contactPhone,contactEmail,visibilityCompany,relativeToUserId,milestoneDate,dateOfBirth,dateOfDeath,person,null);}
}
