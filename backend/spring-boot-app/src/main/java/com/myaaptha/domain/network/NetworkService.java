package com.myaaptha.domain.network;

import java.util.List;
import java.util.Set;
import java.util.LinkedHashSet;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.crypto.password.PasswordEncoder;
import java.util.UUID;
import java.util.LinkedHashMap;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;

import com.myaaptha.domain.circle.CircleRepository;
import com.myaaptha.domain.circle.model.CircleEntity;
import com.myaaptha.domain.network.dto.AddRelationshipRequest;
import com.myaaptha.domain.network.dto.AddPersonRequest;
import com.myaaptha.domain.network.dto.CreateNetworkCircleRequest;
import com.myaaptha.domain.network.dto.NetworkCircleDto;
import com.myaaptha.domain.network.dto.NetworkCircleMemberDto;
import com.myaaptha.domain.network.dto.NetworkPersonDto;
import com.myaaptha.domain.network.dto.NetworkRelationshipDto;
import com.myaaptha.domain.network.dto.UpdateRelationshipRequest;
import com.myaaptha.domain.network.dto.UpdateNetworkCircleRequest;
import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.relationship.model.RelationshipEntity;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.domain.user.model.UserEntity;
import com.myaaptha.domain.profile.UserProfileRepository;
import com.myaaptha.domain.profile.model.UserProfileEntity;
import com.myaaptha.domain.notification.NotificationCommand;
import com.myaaptha.domain.notification.TreeInvitations;
import com.myaaptha.domain.notification.NotificationService;
import com.myaaptha.domain.privacy.UserBlockRepository;

@Service
@Transactional
public class NetworkService {
  private static final List<String> PICKER_RELATIONSHIP_TYPES = List.of("Father","Mother","Brother","Sister","Wife","Husband","Son","Daughter");
  // Existing imports and older clients retain their saved relationship vocabulary.
  private static final Set<String> RELATIONSHIP_TYPES = Set.of(
      "Mother", "Father", "Wife", "Husband", "Son", "Daughter", "Brother", "Sister",
      "Grandmother", "Grandfather", "Granddaughter", "Grandson", "Aunt", "Uncle",
      "Niece", "Nephew", "Cousin", "Guardian", "Relative", "Friend", "Colleague", "Other");
  private static final Set<String> VISIBILITY_SCOPES = Set.of("PUBLIC", "FRIENDS", "RELATIVES", "FRIENDS_RELATIVES", "COLLEAGUES", "PRIVATE", "TREE");
  private static final Set<String> RELATIVE_TYPES = Set.of("wife", "husband", "mother", "father",
      "son", "daughter", "sister", "brother", "grandmother", "grandfather", "granddaughter",
      "grandson", "aunt", "uncle", "niece", "nephew", "cousin", "guardian", "relative");

  private final UserRepository userRepository;
  private final RelationshipRepository relationshipRepository;
  private final CircleRepository circleRepository;
  private final PasswordEncoder passwordEncoder;
  private final UserProfileRepository profileRepository;
  private final NotificationService notificationService;
  private final UserBlockRepository blockRepository;

  public NetworkService(UserRepository userRepository, RelationshipRepository relationshipRepository,
      CircleRepository circleRepository, PasswordEncoder passwordEncoder, UserProfileRepository profileRepository,
      NotificationService notificationService, UserBlockRepository blockRepository) {
    this.userRepository = userRepository;
    this.relationshipRepository = relationshipRepository;
    this.circleRepository = circleRepository;
    this.passwordEncoder = passwordEncoder;
    this.profileRepository = profileRepository;
    this.notificationService = notificationService;
    this.blockRepository = blockRepository;
  }

  @Transactional(readOnly = true)
  public List<NetworkPersonDto> search(Long currentUserId, String query) {
    String normalizedQuery = query == null ? "" : query.trim().toLowerCase();
    LinkedHashMap<Long, UserEntity> matches = new LinkedHashMap<>();
    if(!normalizedQuery.isBlank())userRepository.searchPeople(currentUserId, normalizedQuery,org.springframework.data.domain.PageRequest.of(0,200)).forEach(user -> matches.put(user.getId(), user));
    List<RelationshipEntity> ownedRelationships = relationshipRepository.findByOwnerUserId(currentUserId);
    ownedRelationships.stream()
        .map(RelationshipEntity::getRelatedUserId).filter(id -> id != null)
        .map(this::requireUser).filter(user -> matchesSearch(user, normalizedQuery, ownedRelationships))
        .forEach(user -> matches.putIfAbsent(user.getId(), user));
    return matches.values().stream().filter(user -> !blockRepository.blockedEitherWay(currentUserId,user.getId())).filter(user -> isVisibleTo(currentUserId, user.getId())).limit(50)
        .map(user -> toPerson(user, relationshipName(ownedRelationships, user.getId()))).toList();
  }

  @Transactional(readOnly = true)
  public List<NetworkRelationshipDto> relationships(Long currentUserId) {
    var owned = relationshipRepository.findByOwnerUserId(currentUserId);
    if (owned.isEmpty()) return List.of();
    var ids = owned.stream().map(RelationshipEntity::getRelatedUserId).filter(java.util.Objects::nonNull).distinct().toList();
    var people = new LinkedHashMap<Long, UserEntity>();
    var profiles = new LinkedHashMap<Long, UserProfileEntity>();
    // Bound IN-list sizes and avoid per-person queries for large networks.
    for (int offset = 0; offset < ids.size(); offset += 500) {
      var batch = ids.subList(offset, Math.min(ids.size(), offset + 500));
      userRepository.findAllById(batch).forEach(person -> people.put(person.getId(), person));
      profileRepository.findAllById(batch).forEach(profile -> profiles.put(profile.getUserId(), profile));
    }
    var displayParents = FamilyParentagePolicy.displayParents(currentUserId,owned);
    return owned.stream().map(entity -> {
      var person = people.get(entity.getRelatedUserId());
      if (person == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Related person is unavailable");
      return relationshipDto(entity, person, profiles.get(person.getId()), displayParents.get(person.getId()));
    }).toList();
  }

  @Transactional(readOnly = true)
  public List<String> relationshipTypes() {
    return PICKER_RELATIONSHIP_TYPES;
  }

  public NetworkRelationshipDto addRelationship(Long currentUserId, AddRelationshipRequest request) {
    userRepository.lockForTreeEdit(currentUserId);
    if (request.relatedUserId() == null || currentUserId.equals(request.relatedUserId())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose another user");
    }
    UserEntity related = requireUser(request.relatedUserId());
    if(blockRepository.blockedEitherWay(currentUserId,related.getId()))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Person is unavailable");
    String type = normalizeRelationshipType(request.type());
    RelationshipEntity relationship = relationshipRepository
        .findByOwnerUserIdAndRelatedUserId(currentUserId, related.getId())
        .orElseGet(RelationshipEntity::new);
    relationship.setOwnerUserId(currentUserId);
    if(relationship.getId()==null)relationship.setAddedByUserId(currentUserId);
    relationship.setRelatedUserId(related.getId());
    if(relationship.getId()!=null && (!java.util.Objects.equals(relationship.getRelativeToUserId(),null) || !relationship.getType().equalsIgnoreCase(type)))throw new ResponseStatusException(HttpStatus.CONFLICT,"This person already has a relationship in your tree. Use Quick edit to review changes instead of replacing it.");
    Long chosenParent=resolveOtherParent(currentUserId,related.getId(),type,null,request.coParentUserId(),request.otherParentUnknown(),relationship);
    relationship.setCoParentUserId(chosenParent);
    relationship.setType(type);
    relationship.setMilestoneDate(cleanDate(request.milestoneDate(), "Relationship date"));
    relationship.setRelatedBirthDate(cleanDate(request.dateOfBirth(), "Date of birth"));
    if(request.gender()!=null)relationship.setRelatedGender(cleanGender(request.gender()));
    relationship.setRelatedDeathDate(cleanDate(request.dateOfDeath(), "Date of death"));
    relationship.setContactName(profileDisplayName(related));
    // Linking a public profile does not grant access to private login identifiers.
    applyVisibility(currentUserId, relationship, request.visibilityScope(), request.visibilityCompany());
    relationship = relationshipRepository.save(relationship);
    UserEntity owner=requireUser(currentUserId);
    notificationService.notify(new NotificationCommand(related.getId(),"RELATIONSHIP","New relationship",profileDisplayName(owner)+" added you as "+type,"/dashboard","RELATIONSHIP",relationship.getId()));
    return relationshipDto(relationship, related);
  }

  public NetworkRelationshipDto addPerson(Long currentUserId, AddPersonRequest request) {
    return addPerson(currentUserId,currentUserId,request);
  }

  // Called only after the shared-tree contribution policy has authorised the actor.
  NetworkRelationshipDto addPersonToSharedTree(Long treeOwner,Long actor,AddPersonRequest request){
    return addPerson(treeOwner,actor,request);
  }

  private NetworkRelationshipDto addPerson(Long currentUserId,Long actor,AddPersonRequest request) {
    return addReviewedContactInternal(currentUserId,actor,request,null);
  }

  public NetworkRelationshipDto addReviewedContact(Long owner,AddPersonRequest request,Long circleId) {
    return addReviewedContactInternal(owner,owner,request,circleId);
  }

  private NetworkRelationshipDto addReviewedContactInternal(Long currentUserId,Long actor,AddPersonRequest request,Long circleId) {
    userRepository.lockForTreeEdit(currentUserId);
    String fullName = requireText(request.fullName(), "Full name");
    String type = normalizeRelationshipType(request.type());
    String identityType = request.identityType() == null || request.identityType().isBlank()
        ? (request.managedCategory() == null || request.managedCategory().isBlank() ? "ACCOUNT" : "MANAGED")
        : request.identityType().trim().toUpperCase();
    if (!Set.of("ACCOUNT", "MANAGED").contains(identityType)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported person type");
    }

    String phoneNumber = request.phoneNumber() == null || request.phoneNumber().isBlank()
        ? null : normalizePhoneNumber(request.phoneNumber());
    UserEntity person;
    boolean newInvitation=false;
    if ("MANAGED".equals(identityType)) {
      String category = requireText(request.managedCategory(), "Managed person category").toUpperCase();
      if (!Set.of("CHILD", "MEMORIAL", "OTHER").contains(category)) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported managed person category");
      }
      UserEntity managed = new UserEntity();
      managed.setUsername("managed_" + UUID.randomUUID().toString().replace("-", ""));
      managed.setFirstName(fullName);
      managed.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
      managed.setRole("USER");
      managed.setAccountStatus("MANAGED");
      managed.setIdentityType("MANAGED");
      managed.setManagedCategory(category);
      managed.setGuardianUserId(actor);
      managed.setClaimStatus("MEMORIAL".equals(category) ? "NOT_CLAIMABLE" : "GUARDIAN_APPROVAL_REQUIRED");
      managed.setManagedDateOfBirth(cleanDate(request.dateOfBirth(), "Date of birth"));
      managed.setManagedDateOfDeath(cleanDate(request.dateOfDeath(), "Date of death"));
      managed.setManagedNotes(request.notes() == null || request.notes().isBlank() ? null : request.notes().trim());
      person = userRepository.save(managed);
    } else {
      String accountEmail=request.email()==null||request.email().isBlank()?null:request.email().trim().toLowerCase(java.util.Locale.ROOT);
      if(phoneNumber==null&&accountEmail==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Enter a mobile number or email address");
      var byPhone=phoneNumber==null?null:userRepository.findByPhoneNumber(phoneNumber).orElse(null);
      var byEmail=accountEmail==null?null:userRepository.findByEmail(accountEmail).orElse(null);
      if(byPhone!=null&&byEmail!=null&&!byPhone.getId().equals(byEmail.getId()))throw new ResponseStatusException(HttpStatus.CONFLICT,"These contacts belong to different people. Check the details; accounts cannot be merged automatically.");
      var matched=byPhone!=null?byPhone:byEmail;
      newInvitation=matched==null;
      final String accountPhone = phoneNumber;
      person = matched!=null?matched:java.util.Optional.<UserEntity>empty().orElseGet(() -> {
      UserEntity invited = new UserEntity();
      invited.setUsername("invite_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16));
      invited.setFirstName(fullName);
      invited.setPhoneNumber(accountPhone);
      invited.setEmail(request.email() == null || request.email().isBlank() ? null : request.email().trim().toLowerCase());
      invited.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
      invited.setRole("USER");
      invited.setAccountStatus("INVITED");
      invited.setIdentityType("ACCOUNT");
      return userRepository.save(invited);
      });
    }
    if (currentUserId.equals(person.getId())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You cannot add yourself");
    }
    Long relativeToUserId = request.relativeToUserId();
    if(blockRepository.blockedEitherWay(currentUserId,person.getId()))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Person is unavailable");
    if (relativeToUserId != null) {
      if (relativeToUserId.equals(person.getId())) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A person cannot be related to themselves");
      }
      relationshipRepository.findByOwnerUserIdAndRelatedUserId(currentUserId, relativeToUserId)
          .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a person from your relationships"));
    }
    RelationshipEntity relationship = relationshipRepository
        .findByOwnerUserIdAndRelatedUserId(currentUserId, person.getId()).orElseGet(RelationshipEntity::new);
    if(!actor.equals(currentUserId)&&relationship.getId()!=null)throw new ResponseStatusException(HttpStatus.CONFLICT,"This person is already in the tree. Existing relationships were not changed");
    relationship.setOwnerUserId(currentUserId);
    if(relationship.getId()==null)relationship.setAddedByUserId(actor);
    relationship.setRelatedUserId(person.getId());

    if(relationship.getId()!=null && (!java.util.Objects.equals(relationship.getRelativeToUserId(),relativeToUserId) || !relationship.getType().equalsIgnoreCase(type)))throw new ResponseStatusException(HttpStatus.CONFLICT,"This person already has a relationship in your tree. Use Quick edit to review changes instead of replacing it.");
    Long chosenParent=resolveOtherParent(currentUserId,person.getId(),type,relativeToUserId,request.coParentUserId(),request.otherParentUnknown(),relationship);
    relationship.setCoParentUserId(chosenParent);
    relationship.setRelativeToUserId(relativeToUserId);
    relationship.setType(type);
    relationship.setMilestoneDate(cleanDate(request.milestoneDate(), "Relationship date"));
    relationship.setRelatedBirthDate(cleanDate(request.dateOfBirth(), "Date of birth"));
    if(request.gender()!=null)relationship.setRelatedGender(cleanGender(request.gender()));
    relationship.setRelatedDeathDate(cleanDate(request.dateOfDeath(), "Date of death"));
    relationship.setContactName(fullName);
    boolean keepContact = actor.equals(currentUserId) && !Boolean.TRUE.equals(request.invitationOnly());
    relationship.setContactPhone(keepContact ? phoneNumber : null);
    relationship.setContactEmail(keepContact ? cleanEmail(request.email()) : null);
    applyVisibility(currentUserId, relationship, request.visibilityScope(), request.visibilityCompany());
    relationship = relationshipRepository.save(relationship);
    // A combined action should enqueue just one invitation.
    if(circleId!=null){
      addVerifiedMember(actor,administeredCircle(actor,circleId),person.getId());
    }else if("ACCOUNT".equals(identityType)){
      UserEntity owner=requireUser(actor);
      if(newInvitation){
        notificationService.notify(TreeInvitations.invitation(person.getId(),"RELATIONSHIP",relationship.getId(),owner.getFirstName()));
      }else if("ACTIVE".equals(person.getAccountStatus())){
        notificationService.notify(new NotificationCommand(person.getId(),"RELATIONSHIP","New relationship",profileDisplayName(owner)+" added you as "+type,"/dashboard","RELATIONSHIP",relationship.getId()));
      }
    }
    if(!actor.equals(currentUserId))notificationService.notify(new NotificationCommand(currentUserId,"RELATIONSHIP","Relationship added to your tree",profileDisplayName(requireUser(actor))+" added "+fullName,"/relationship-tree","RELATIONSHIP",relationship.getId()));
    return relationshipDto(relationship, person);
  }

  private void updatePersonParentage(Long owner,RelationshipEntity edited,UpdateRelationshipRequest.ParentageEdit input){
    if(input.relationshipId().equals(edited.getId()))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Use this relationship's other-parent field to edit its parent pair");
    var edge=relationshipRepository.findById(input.relationshipId()).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Parent relationship not found"));
    if(!owner.equals(edge.getOwnerUserId()))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Parent relationship not found");
    boolean childEdge=FamilyParentagePolicy.child(edge.getType()),parentEdge=FamilyParentagePolicy.parent(edge.getType());
    long child=childEdge?edge.getRelatedUserId():FamilyParentagePolicy.anchor(owner,edge);
    if((!childEdge&&!parentEdge)||child!=edited.getRelatedUserId())throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a parent relationship of the person being edited");
    if(!java.util.Objects.equals(edge.getCoParentUserId(),input.expectedCoParentUserId()))throw new ResponseStatusException(HttpStatus.CONFLICT,"This person's parent links changed. Reopen the editor to review the latest parents");
    Long chosen=resolveOtherParent(owner,edge.getRelatedUserId(),edge.getType(),edge.getRelativeToUserId(),input.coParentUserId(),input.otherParentUnknown(),edge);
    long primary=childEdge?FamilyParentagePolicy.anchor(owner,edge):edge.getRelatedUserId();
    // A separate recorded parent must not silently survive as a third parent or be deleted by this edit.
    for(var other:relationshipRepository.findByOwnerUserId(owner)){
      if(other.getId().equals(edge.getId()))continue;
      boolean c=FamilyParentagePolicy.child(other.getType()),p=FamilyParentagePolicy.parent(other.getType());if(!c&&!p)continue;
      long otherChild=c?other.getRelatedUserId():FamilyParentagePolicy.anchor(owner,other);if(otherChild!=child)continue;
      long otherPrimary=c?FamilyParentagePolicy.anchor(owner,other):other.getRelatedUserId();
      if(otherPrimary!=primary&&!java.util.Objects.equals(chosen,otherPrimary))throw new ResponseStatusException(HttpStatus.CONFLICT,"This person has another separately recorded parent. Review that parent relationship before replacing it");
      if(otherPrimary==primary){
        if(other.getCoParentUserId()!=null&&!java.util.Objects.equals(other.getCoParentUserId(),input.expectedCoParentUserId())&&!other.getCoParentUserId().equals(chosen))throw new ResponseStatusException(HttpStatus.CONFLICT,"This person's parent pair changed in another relationship. Review those links first");
        other.setOtherParentUnknown(edge.isOtherParentUnknown());
        other.setCoParentUserId(chosen);relationshipRepository.save(other);
      }else if(other.getCoParentUserId()!=null&&!other.getCoParentUserId().equals(primary)&&!other.getCoParentUserId().equals(chosen))throw new ResponseStatusException(HttpStatus.CONFLICT,"This person has a different parent pair in another relationship. Review those links first");
    }
    edge.setCoParentUserId(chosen);relationshipRepository.save(edge);
  }

  public void removeRelationship(Long currentUserId, Long relationshipId) {
    userRepository.lockForTreeEdit(currentUserId);
    RelationshipEntity entity = relationshipRepository.findById(relationshipId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Relationship not found"));
    if (!currentUserId.equals(entity.getOwnerUserId())) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this relationship");
    }
    circleRepository.findByOwnerUserId(currentUserId).forEach(circle -> {
      if (circle.getMemberUserIds().remove(entity.getRelatedUserId())) circleRepository.save(circle);
    });
    relationshipRepository.delete(entity);
  }

  public NetworkRelationshipDto updateRelationship(Long currentUserId, Long relationshipId, UpdateRelationshipRequest request) {
    userRepository.lockForTreeEdit(currentUserId);
    RelationshipEntity relationship = relationshipRepository.findById(relationshipId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Relationship not found"));
    if (!currentUserId.equals(relationship.getOwnerUserId())) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this relationship");
    }
    UserEntity person=requireUser(relationship.getRelatedUserId());
    boolean guardian="MANAGED".equals(person.getIdentityType())&&currentUserId.equals(person.getGuardianUserId());
    if(request.managedCategory()!=null&&!guardian)throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Only the guardian can change this managed profile category");
    Boolean deceased=request.deceased()!=null?request.deceased():(request.managedCategory()!=null?"MEMORIAL".equals(request.managedCategory()):null);
    Long anchor=Boolean.TRUE.equals(request.changeRelativeTo())?request.relativeToUserId():relationship.getRelativeToUserId();
    if(currentUserId.equals(anchor))anchor=null;
    if(anchor!=null){
      if(anchor.equals(person.getId()))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A person cannot be related to themselves");
      if(blockRepository.blockedEitherWay(currentUserId,anchor))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Person is unavailable");
      relationshipRepository.findByOwnerUserIdAndRelatedUserId(currentUserId,anchor).orElseThrow(()->new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a person from your tree"));
    }
    relationship.setContactName(requireText(request.contactName(), "Person name"));
    relationship.setContactPhone(request.contactPhone() == null || request.contactPhone().isBlank()
        ? null : normalizePhoneNumber(request.contactPhone()));
    relationship.setContactEmail(cleanEmail(request.contactEmail()));
    Long chosenParent=resolveOtherParent(currentUserId,relationship.getRelatedUserId(),normalizeRelationshipType(request.type()),anchor,request.coParentUserId(),request.otherParentUnknown(),relationship);
    relationship.setCoParentUserId(chosenParent);
    relationship.setRelativeToUserId(anchor);
    relationship.setType(normalizeRelationshipType(request.type()));
    if(request.milestoneDate()!=null)relationship.setMilestoneDate(cleanDate(request.milestoneDate(), "Relationship date"));
    if(request.dateOfBirth()!=null)relationship.setRelatedBirthDate(request.dateOfBirth().isBlank()?"":cleanDate(request.dateOfBirth(), "Date of birth"));
    if(request.gender()!=null)relationship.setRelatedGender(cleanGender(request.gender()));
    if(request.dateOfDeath()!=null)relationship.setRelatedDeathDate(request.dateOfDeath().isBlank()?"":cleanDate(request.dateOfDeath(), "Date of death"));
    if(request.notes()!=null)relationship.setContactNotes(request.notes().trim());
    if(deceased!=null){relationship.setRelatedDeceased(deceased);if(!deceased)relationship.setRelatedDeathDate("");}
    if(Boolean.FALSE.equals(deceased)&&"MEMORIAL".equals(request.managedCategory()))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A memorial profile must be marked deceased");
    String birth=relationship.getRelatedBirthDate()!=null?relationship.getRelatedBirthDate():person.getManagedDateOfBirth();
    String death=relationship.getRelatedDeathDate()!=null?relationship.getRelatedDeathDate():person.getManagedDateOfDeath();
    if(birth!=null&&!birth.isBlank()&&java.time.LocalDate.parse(birth).isAfter(java.time.LocalDate.now(java.time.ZoneOffset.UTC)))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Date of birth cannot be in the future");
    if(death!=null&&!death.isBlank()&&(java.time.LocalDate.parse(death).isAfter(java.time.LocalDate.now(java.time.ZoneOffset.UTC))||(birth!=null&&!birth.isBlank()&&death.compareTo(birth)<0)))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Date of death must be between birth and today");
    if(guardian){
      person.setFirstName(relationship.getContactName());person.setSurname(null);
      if(request.dateOfBirth()!=null)person.setManagedDateOfBirth(cleanDate(request.dateOfBirth(),"Date of birth"));
      if(request.dateOfDeath()!=null||Boolean.FALSE.equals(deceased))person.setManagedDateOfDeath(relationship.getRelatedDeathDate()==null||relationship.getRelatedDeathDate().isBlank()?null:relationship.getRelatedDeathDate());
      if(request.managedCategory()!=null)person.setManagedCategory(request.managedCategory());
      if(Boolean.TRUE.equals(deceased))person.setManagedCategory("MEMORIAL");
      else if(Boolean.FALSE.equals(deceased)&&"MEMORIAL".equals(person.getManagedCategory()))person.setManagedCategory("OTHER");
      person.setClaimStatus("MEMORIAL".equals(person.getManagedCategory())?"NOT_CLAIMABLE":"GUARDIAN_APPROVAL_REQUIRED");
      userRepository.save(person);
    }
    applyVisibility(currentUserId, relationship, request.visibilityScope(), request.visibilityCompany());
    if(request.parentage()!=null)updatePersonParentage(currentUserId,relationship,request.parentage());
    relationship = relationshipRepository.save(relationship);
    return relationshipDto(relationship, person);
  }

  @Transactional(readOnly = true)
  public List<NetworkCircleDto> circles(Long currentUserId) {
    return toCircles(circleRepository.findVisibleToUser(currentUserId), currentUserId);
  }

  public NetworkCircleDto createCircle(Long currentUserId, CreateNetworkCircleRequest request) {
    String name = requireText(request.name(), "Circle name");
    CircleEntity entity = new CircleEntity();
    entity.setName(name);
    entity.setDescription(request.description() == null || request.description().isBlank() ? "Circle conversation" : request.description().trim());
    entity.setOwnerUserId(currentUserId);
    entity.getMemberUserIds().add(currentUserId);
    entity.getAdminUserIds().add(currentUserId);
    return toCircle(circleRepository.save(entity), currentUserId);
  }

  public NetworkCircleDto updateCircle(Long currentUserId, Long circleId, UpdateNetworkCircleRequest request) {
    CircleEntity circle = administeredCircle(currentUserId, circleId);
    circle.setAutoOrganized(false);
    circle.setName(requireText(request.name(), "Circle name"));
    circle.setDescription(request.description() == null || request.description().isBlank() ? "Circle conversation" : request.description().trim());
    String postingPermission=request.postingPermission()==null?circle.getPostingPermission():request.postingPermission().trim().toUpperCase();
    if (!Set.of("ALL_MEMBERS","ADMINS_ONLY").contains(postingPermission)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose who can post in this circle");
    circle.setPostingPermission(postingPermission);
    return toCircle(circleRepository.save(circle), currentUserId);
  }

  public NetworkCircleDto addCircleMember(Long currentUserId, Long circleId, Long userId) {
    CircleEntity circle = administeredCircle(currentUserId, circleId);
    requireUser(userId);
    if (relationshipRepository.findByOwnerUserIdAndRelatedUserId(currentUserId, userId).isEmpty()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Add this person as a relationship before adding them to a circle");
    }
    return addVerifiedMember(currentUserId,circle,userId);
  }

  void addSharedTreeMember(Long actor,Long circleId,Long userId) {
    addVerifiedMember(actor,administeredCircle(actor,circleId),userId);
  }

  private NetworkCircleDto addVerifiedMember(Long currentUserId,CircleEntity circle,Long userId) {
    if(circle.getMemberUserIds().contains(userId))return toCircle(circle,currentUserId);
    Long circleId=circle.getId();
    circle.getMemberUserIds().add(userId);
    circle=circleRepository.save(circle);
    circleRepository.recordInviter(circleId,userId,currentUserId);
    var member=requireUser(userId);
    if ("INVITED".equals(member.getAccountStatus()) && "ACCOUNT".equals(member.getIdentityType())) {
      notificationService.notify(TreeInvitations.invitation(userId,"CIRCLE",circleId,requireUser(currentUserId).getFirstName()));
    } else if ("ACTIVE".equals(member.getAccountStatus()) && !"MANAGED".equals(member.getIdentityType()))
      notificationService.notify(new NotificationCommand(userId,"INVITATION","Added to "+circle.getName(),profileDisplayName(requireUser(currentUserId))+" added you to this circle","/dashboard?circleId="+circleId,"CIRCLE",circleId));
    return toCircle(circle, currentUserId);
  }

  public NetworkCircleDto removeCircleMember(Long currentUserId, Long circleId, Long userId) {
    CircleEntity circle = administeredCircle(currentUserId, circleId);
    if (userId.equals(circle.getOwnerUserId())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The circle creator cannot be removed");
    }
    circle.getMemberUserIds().remove(userId);
    circle.getAdminUserIds().remove(userId);
    return toCircle(circleRepository.save(circle), currentUserId);
  }

  public NetworkCircleDto promoteCircleAdmin(Long currentUserId, Long circleId, Long userId) {
    CircleEntity circle = administeredCircle(currentUserId, circleId);
    if (!circle.getMemberUserIds().contains(userId)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only circle members can become admins");
    }
    UserEntity member = requireUser(userId);
    if (!"ACTIVE".equals(member.getAccountStatus()) || "MANAGED".equals(member.getIdentityType())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only active MyAaptha accounts with their own login can become admins");
    }
    circle.getAdminUserIds().add(userId);
    return toCircle(circleRepository.save(circle), currentUserId);
  }

  public NetworkCircleDto demoteCircleAdmin(Long currentUserId, Long circleId, Long userId) {
    CircleEntity circle = administeredCircle(currentUserId, circleId);
    if (userId.equals(circle.getOwnerUserId())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The circle creator is a permanent admin");
    }
    circle.getAdminUserIds().remove(userId);
    return toCircle(circleRepository.save(circle), currentUserId);
  }

  private CircleEntity administeredCircle(Long userId, Long circleId) {
    CircleEntity circle = circleRepository.findForUpdate(circleId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Circle not found"));
    if (!circle.getAdminUserIds().contains(userId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only circle admins can manage members");
    }
    return circle;
  }

  private UserEntity requireUser(Long id) {
    return userRepository.findById(id)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
  }

  private NetworkCircleDto toCircle(CircleEntity circle, Long currentUserId) {
    return toCircles(List.of(circle), currentUserId).getFirst();
  }

  private List<NetworkCircleDto> toCircles(List<CircleEntity> circles, Long currentUserId) {
    if (circles.isEmpty()) return List.of();
    var ids = new LinkedHashSet<Long>();
    var ownerIds = new LinkedHashSet<Long>();
    for (var circle : circles) {
      ids.addAll(circle.getMemberUserIds());
      ids.add(circle.getOwnerUserId());
      ownerIds.add(circle.getOwnerUserId());
    }
    var people = new LinkedHashMap<Long, UserEntity>();
    var profiles = new LinkedHashMap<Long, UserProfileEntity>();
    var names = new java.util.HashMap<Long, java.util.Map<Long, String>>();
    var allIds = List.copyOf(ids);
    var owners = List.copyOf(ownerIds);
    for (int offset = 0; offset < allIds.size(); offset += 500) {
      var batch = allIds.subList(offset, Math.min(allIds.size(), offset + 500));
      userRepository.findAllById(batch).forEach(user -> people.put(user.getId(), user));
      profileRepository.findAllById(batch).forEach(profile -> profiles.put(profile.getUserId(), profile));
      for (int start = 0; start < owners.size(); start += 100) {
        var ownerBatch = owners.subList(start, Math.min(owners.size(), start + 100));
        for (var relation : relationshipRepository.findByOwnerUserIdInAndRelatedUserIdIn(ownerBatch, batch)) {
          String name = relation.getContactName();
          if (name != null && !name.isBlank()) names.computeIfAbsent(relation.getOwnerUserId(), key -> new java.util.HashMap<>())
              .putIfAbsent(relation.getRelatedUserId(), name);
        }
      }
    }
    return circles.stream().map(circle -> {
      var owner = people.get(circle.getOwnerUserId());
      if (owner == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Circle owner is unavailable");
      var contactNames = names.getOrDefault(circle.getOwnerUserId(), java.util.Map.of());
      var members = circle.getMemberUserIds().stream().map(id -> {
        var user = people.get(id);
        if (user == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Circle member is unavailable");
        return new NetworkCircleMemberDto(toPerson(user, contactNames.get(id), profiles.get(id)),
            circle.getAdminUserIds().contains(id), circle.getOwnerUserId().equals(id));
      }).toList();
      var profile = profiles.get(circle.getOwnerUserId());
      return new NetworkCircleDto(circle.getId(), circle.getName(), circle.getDescription(), members,
          profileDisplayName(owner), profile == null ? null : profile.getProfilePhoto(),
          currentUserId.equals(circle.getOwnerUserId()), circle.getAdminUserIds().contains(currentUserId),
          circle.getPostingPermission(), "ALL_MEMBERS".equals(circle.getPostingPermission()) || circle.getAdminUserIds().contains(currentUserId));
    }).toList();
  }

  private NetworkPersonDto toPerson(UserEntity user) { return toPerson(user, null); }

  private NetworkPersonDto toPerson(UserEntity user, String contactName) {
    return toPerson(user, contactName, profileRepository.findById(user.getId()).orElse(null));
  }

  private NetworkPersonDto toPerson(UserEntity user, String contactName, UserProfileEntity profile) {
    return toPerson(user,contactName,profile,null);
  }

  private NetworkPersonDto toPerson(UserEntity user, String contactName, UserProfileEntity profile,String savedGender) {
    String displayName = String.join(" ",
        user.getFirstName() == null ? "" : user.getFirstName(),
        user.getSurname() == null ? "" : user.getSurname()).trim();
    if (contactName != null && !contactName.isBlank()) displayName = contactName.trim();
    if (displayName.isBlank()) displayName = profileDisplayName(user);
    String gender = savedGender!=null?savedGender:(profile == null ? null : profile.getGender());
    return new NetworkPersonDto(user.getId(), user.getFirstName(), user.getSurname(),
        displayName, null, user.getLocation(), user.getAccountStatus(),
        profile == null ? null : profile.getProfilePhoto(),
        user.getIdentityType(), user.getManagedCategory(), user.getClaimStatus(), gender);
  }

  private NetworkRelationshipDto relationshipDto(RelationshipEntity relationship, UserEntity person) {
    return relationshipDto(relationship, person, profileRepository.findById(person.getId()).orElse(null));
  }

  private NetworkRelationshipDto relationshipDto(RelationshipEntity relationship, UserEntity person, UserProfileEntity profile) {
    return relationshipDto(relationship,person,profile,null);
  }

  private NetworkRelationshipDto relationshipDto(RelationshipEntity relationship, UserEntity person, UserProfileEntity profile, Long displayParent) {
    String profileBirth=profile == null ? null : profile.getDateOfBirth();
    String birth=relationship.getRelatedBirthDate()!=null?relationship.getRelatedBirthDate():(profileBirth!=null&&!profileBirth.isBlank()?profileBirth:person.getManagedDateOfBirth());
    String death=relationship.getRelatedDeathDate()!=null?relationship.getRelatedDeathDate():person.getManagedDateOfDeath();
    boolean guardian="MANAGED".equals(person.getIdentityType())&&relationship.getOwnerUserId().equals(person.getGuardianUserId());
    boolean deceased=relationship.getRelatedDeceased()!=null?relationship.getRelatedDeceased():((death!=null&&!death.isBlank())||"MEMORIAL".equals(person.getManagedCategory()));
    String notes=relationship.getContactNotes()!=null?relationship.getContactNotes():(guardian?person.getManagedNotes():null);
    return new NetworkRelationshipDto(relationship.getId(), relationship.getType(), relationship.getVisibilityScope(), relationship.getContactPhone(), relationship.getContactEmail(),
        relationship.getVisibilityCompany(), relationship.getRelativeToUserId(), relationship.getMilestoneDate(), birth, death, toPerson(person, relationship.getContactName(), profile,relationship.getRelatedGender()),relationship.getCoParentUserId(),deceased,notes,guardian,displayParent);
  }

  public List<NetworkPersonDto> parentOptions(Long owner,Long parentUserId){
    long primary=parentUserId==null?owner:parentUserId;
    var rows=relationshipRepository.findByOwnerUserId(owner);
    if(primary!=owner&&rows.stream().noneMatch(r->r.getRelatedUserId()==primary))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Choose a person from your tree");
    var options=FamilyParentagePolicy.options(owner,primary,rows);
    return options.stream().filter(id->!blockRepository.blockedEitherWay(owner,id)).map(id->toPerson(requireUser(id),rows.stream().filter(r->r.getRelatedUserId().equals(id)).map(r->r.getContactName()).filter(java.util.Objects::nonNull).findFirst().orElse(null))).toList();
  }
  private Long resolveOtherParent(Long owner,Long related,String type,Long relativeTo,Long requested,Boolean unknown,RelationshipEntity existing){
    var rows=relationshipRepository.findByOwnerUserId(owner);long anchor=relativeTo==null?owner:relativeTo;
    boolean family=FamilyParentagePolicy.child(type)||FamilyParentagePolicy.parent(type);
    Long chosen=null;
    if(!family){if(requested!=null||Boolean.TRUE.equals(unknown))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Other parent applies only to a parent or child relationship.");}
    else if(existing.getId()!=null && requested==null && unknown==null && type.equalsIgnoreCase(existing.getType()) && java.util.Objects.equals(relativeTo,existing.getRelativeToUserId()))chosen=existing.getCoParentUserId();
    else chosen=FamilyParentagePolicy.choose(owner,FamilyParentagePolicy.child(type)?anchor:related,FamilyParentagePolicy.child(type)?related:anchor,requested,unknown,rows);
    if(chosen!=null&&blockRepository.blockedEitherWay(owner,chosen))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Other parent is unavailable");
    FamilyParentagePolicy.validate(owner,related,type,relativeTo,chosen,existing.getId(),rows);
    if (requested!=null || unknown!=null || !type.equalsIgnoreCase(existing.getType())
        || !java.util.Objects.equals(relativeTo,existing.getRelativeToUserId())) {
      existing.setOtherParentUnknown(Boolean.TRUE.equals(unknown));
    }
    return chosen;
  }

  private String cleanGender(String value){
    if(!Set.of("MALE","FEMALE","OTHER","UNSPECIFIED").contains(value))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Unsupported gender");
    return value;
  }

  private String cleanEmail(String email) {
    if (email == null || email.isBlank()) return null;
    String value = email.trim().toLowerCase();
    if (!value.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid email address");
    }
    return value;
  }

  private String cleanDate(String date, String label) {
    if (date == null || date.isBlank()) return null;
    try {
      return LocalDate.parse(date.trim()).toString();
    } catch (DateTimeParseException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " must be a valid date");
    }
  }

  private void applyVisibility(Long ownerUserId, RelationshipEntity relationship, String requestedScope, String requestedCompany) {
    String scope = requestedScope == null || requestedScope.isBlank() ? "FRIENDS" : requestedScope.trim().toUpperCase();
    if (!VISIBILITY_SCOPES.contains(scope)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported view setting");
    }
    relationship.setVisibilityScope(scope);
    if (!"COLLEAGUES".equals(scope)) {
      relationship.setVisibilityCompany(null);
      return;
    }
    String company = requireText(requestedCompany, "Company");
    boolean belongsToOwner = employmentCompanies(ownerUserId).stream().anyMatch(item -> item.equalsIgnoreCase(company));
    if (!belongsToOwner) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a company saved in your employment profile");
    }
    relationship.setVisibilityCompany(company);
  }

  private boolean isVisibleTo(Long viewerId, Long targetId) {
    if (viewerId.equals(targetId) || relationshipRepository.findByOwnerUserIdAndRelatedUserId(viewerId, targetId).isPresent()) return true;
    for (RelationshipEntity share : relationshipRepository.findByRelatedUserId(targetId)) {
      String scope = share.getVisibilityScope() == null ? "FRIENDS" : share.getVisibilityScope();
      if ("PUBLIC".equalsIgnoreCase(scope)) return true;
      if (share.getOwnerUserId() == null) continue;
      RelationshipEntity audience = relationshipRepository.findByOwnerUserIdAndRelatedUserId(share.getOwnerUserId(), viewerId).orElse(null);
      if (audience == null) continue;
      if (("FRIENDS".equalsIgnoreCase(scope)||"FRIENDS_RELATIVES".equalsIgnoreCase(scope)) && "Friend".equalsIgnoreCase(audience.getType())) return true;
      if (("RELATIVES".equalsIgnoreCase(scope)||"FRIENDS_RELATIVES".equalsIgnoreCase(scope)) && audience.getType() != null
          && RELATIVE_TYPES.contains(audience.getType().toLowerCase())) return true;
      if ("COLLEAGUES".equalsIgnoreCase(scope) && share.getVisibilityCompany() != null
          && employmentCompanies(viewerId).stream().anyMatch(company -> company.equalsIgnoreCase(share.getVisibilityCompany()))) return true;
    }
    return false;
  }

  private List<String> employmentCompanies(Long userId) {
    return profileRepository.findById(userId).map(UserProfileEntity::getEmployer).stream()
        .filter(value -> value != null && !value.isBlank())
        .flatMap(value -> java.util.Arrays.stream(value.split("[,;|\\n]")))
        .map(String::trim).filter(value -> !value.isBlank()).distinct().toList();
  }

  private String normalizeRelationshipType(String type) {
    String value = requireText(type, "Relationship type");
    return RELATIONSHIP_TYPES.stream().filter(item -> item.equalsIgnoreCase(value)).findFirst()
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported relationship type"));
  }

  private String requireText(String value, String label) {
    if (value == null || value.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " is required");
    return value.trim();
  }

  private String normalizePhoneNumber(String value) {
    String phone = requireText(value, "Mobile number").replaceAll("[\\s()-]", "");
    if (!phone.matches("\\+?[0-9]{7,15}")) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mobile number must contain 7 to 15 digits");
    }
    return phone;
  }

  private boolean matchesSearch(UserEntity user, String query, List<RelationshipEntity> relationships) {
    if (query.isBlank()) return true;
    return java.util.stream.Stream.of(relationshipName(relationships, user.getId()), user.getFirstName(), user.getSurname(), user.getLocation(), user.getPhoneNumber())
        .filter(value -> value != null).anyMatch(value -> value.toLowerCase().contains(query));
  }

  private String relationshipName(List<RelationshipEntity> relationships, Long userId) {
    return relationships.stream().filter(item -> userId.equals(item.getRelatedUserId()))
        .map(RelationshipEntity::getContactName).filter(name -> name != null && !name.isBlank())
        .findFirst().orElse(null);
  }

  private String profileDisplayName(UserEntity user) {
    String name = String.join(" ", user.getFirstName() == null ? "" : user.getFirstName(),
        user.getSurname() == null ? "" : user.getSurname()).trim();
    if (!name.isBlank()) return name;
    String username = user.getUsername();
    return username == null || username.isBlank() ? "MyAaptha member"
        : username.substring(0, 1).toUpperCase() + username.substring(1);
  }
}
