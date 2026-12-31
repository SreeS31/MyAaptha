package com.myaaptha.domain.circle;

import com.myaaptha.domain.circle.model.CircleEntity;
import com.myaaptha.domain.circle.model.CirclePostEntity;
import com.myaaptha.domain.network.dto.CirclePostDto;
import com.myaaptha.domain.profile.UserProfileRepository;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.domain.user.model.UserEntity;
import com.myaaptha.domain.notification.NotificationCommand;
import com.myaaptha.domain.notification.NotificationService;
import java.util.*;
import java.time.Instant;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service @Transactional
public class CircleConversationService {
  @org.springframework.beans.factory.annotation.Autowired private com.myaaptha.domain.message.ChatRetentionService chatRetention;
  @org.springframework.beans.factory.annotation.Autowired private CircleReadWriter readWriter;
  private final CircleRepository circles; private final CirclePostRepository posts; private final UserRepository users;
  private final UserProfileRepository profiles; private final CircleMediaStorage storage; private final NotificationService notificationService; private final CirclePostReactionRepository reactions; private final CirclePostReadRepository reads;
  private static final Set<String> ALLOWED_REACTIONS=Set.of("\uD83D\uDC4D","\u2764\uFE0F","\uD83D\uDE02","\uD83D\uDE2E","\uD83D\uDE22","\uD83D\uDE4F");
  public CircleConversationService(CircleRepository circles,CirclePostRepository posts,UserRepository users,UserProfileRepository profiles,CircleMediaStorage storage,NotificationService notificationService,CirclePostReactionRepository reactions,CirclePostReadRepository reads){this.circles=circles;this.posts=posts;this.users=users;this.profiles=profiles;this.storage=storage;this.notificationService=notificationService;this.reactions=reactions;this.reads=reads;}

  public List<CirclePostDto> posts(Long userId,Long circleId){return posts(userId,circleId,Long.MAX_VALUE,50);}
  public List<CirclePostDto> posts(Long userId,Long circleId,Long before,int limit){if(limit<1||limit>100)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Limit must be between 1 and 100");var circle=memberCircle(userId,circleId);var values=new ArrayList<>(posts.visiblePage(circleId,before,org.springframework.data.domain.PageRequest.of(0,limit)));Collections.reverse(values);readWriter.markRead(userId,values.stream().filter(post->!userId.equals(post.getAuthorUserId())&&!post.getHiddenForUsers().contains(userId)).map(CirclePostEntity::getId).toList());return pageDtos(values,userId,circle);}
  @Transactional(readOnly=true) public Map<Long,Long> unreadCounts(Long userId){Map<Long,Long> result=new LinkedHashMap<>();for(var row:posts.unreadCounts(userId))result.put(row.getCircleId(),row.getUnreadCount());return result;}
  public CirclePostDto create(Long userId,Long circleId,Long parentPostId,String message,MultipartFile file){
    CircleEntity circle=memberCircle(userId,circleId); assertCanPost(circle,userId);
    String clean=message==null?"":message.trim(); if(clean.length()>4000)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Message must be 4000 characters or less");
    CirclePostEntity parent=null; if(parentPostId!=null){parent=visiblePost(userId,circleId,parentPostId,false);if(!circleId.equals(parent.getCircleId()))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Reply must belong to this circle");if(parent.getDeletedAt()!=null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Deleted messages cannot receive replies");}
    if(clean.isBlank()&&(file==null||file.isEmpty()))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Write a message or choose a file");
    CirclePostEntity post=new CirclePostEntity();post.setCircleId(circleId);post.setAuthorUserId(userId);post.setParentPostId(parent==null?null:parent.getId());post.setMessage(clean);
    if(file!=null&&!file.isEmpty()){var media=storage.store(userId,file);post.setAttachmentKey(media.key());post.setAttachmentName(media.name());post.setAttachmentType(media.type());post.setAttachmentSize(media.size());}
    post=posts.save(post);chatRetention.register("CIRCLE",userId,circleId,post.getId()); UserEntity author=users.findById(userId).orElseThrow(); String authorName=name(author);
    for(Long memberId:circle.getMemberUserIds()) if(!memberId.equals(userId)&&!chatRetention.muted(memberId,"CIRCLE",circleId)) notificationService.notify(new NotificationCommand(memberId,"CIRCLE_MESSAGE",circle.getName(),authorName+": "+(clean.isBlank()?"Sent an attachment":clean),"/dashboard?circleId="+circleId,"CIRCLE_POST",post.getId()));
    return dto(post,userId);
  }
  public CirclePostDto edit(Long userId,Long circleId,Long postId,String message){memberCircle(userId,circleId);CirclePostEntity post=ownedPost(userId,circleId,postId);if(post.getDeletedAt()!=null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Deleted messages cannot be edited");String clean=message==null?"":message.trim();if(clean.length()>4000)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Message must be 4000 characters or less");if(clean.isBlank()&&post.getAttachmentKey()==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A message cannot be empty");post.setMessage(clean);post.setEditedAt(Instant.now());return dto(posts.save(post),userId);}
  public CirclePostDto delete(Long userId,Long circleId,Long postId){CircleEntity circle=memberCircle(userId,circleId);CirclePostEntity post=visiblePost(userId,circleId,postId,true);if(!circle.getAdminUserIds().contains(userId))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Only circle admins can delete for all");if(post.getDeletedAt()==null){if(!canDeleteForAll(post,userId,circle))throw new ResponseStatusException(HttpStatus.CONFLICT,"Delete for all is available only before all members read it and within 24 hours");if(post.getAttachmentKey()!=null)storage.delete(post.getAttachmentKey());post.setAttachmentKey(null);post.setAttachmentName(null);post.setAttachmentType(null);post.setAttachmentSize(null);post.setMessage("");post.setDeletedAt(Instant.now());}return dto(posts.save(post),userId);}
  public void deleteForMe(Long user,Long circle,Long id){memberCircle(user,circle);var post=visiblePost(user,circle,id,true);post.getHiddenForUsers().add(user);posts.save(post);}
  private CirclePostEntity visiblePost(Long user,Long circle,Long id,boolean lock){var post=(lock?posts.locked(id):posts.findById(id)).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Message not found"));if(!circle.equals(post.getCircleId())||post.getHiddenForUsers().contains(user))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Message not found");return post;}
  private boolean canDeleteForAll(CirclePostEntity post,Long user,CircleEntity circle){return circle.getAdminUserIds().contains(user)&&post.getDeletedAt()==null&&post.getCreatedAt().plus(java.time.Duration.ofHours(24)).isAfter(Instant.now())&&reads.unreadMembers(post.getCircleId(),post.getId(),post.getAuthorUserId())>0;}
  @Transactional(readOnly=true) public List<CirclePostDto> search(Long userId,Long circleId,String query){memberCircle(userId,circleId);String q=query==null?"":query.trim().toLowerCase();if(q.isBlank())return List.of();return posts.search(userId,circleId,q,org.springframework.data.domain.PageRequest.of(0,100)).stream().map(post->dto(post,userId)).toList();}
  public CirclePostDto react(Long userId,Long circleId,Long postId,String emoji){memberCircle(userId,circleId);CirclePostEntity post=visiblePost(userId,circleId,postId,true);if(!circleId.equals(post.getCircleId()))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Message not found");if(post.getDeletedAt()!=null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Deleted messages cannot receive reactions");String clean=emoji==null?"":emoji.trim();if(!clean.isEmpty()&&!ALLOWED_REACTIONS.contains(clean))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a supported reaction");var existing=reactions.findByPostIdAndUserId(postId,userId);if(clean.isEmpty())existing.ifPresent(reactions::delete);else if(existing.isPresent()){existing.get().setEmoji(clean);reactions.save(existing.get());}else{var reaction=new com.myaaptha.domain.circle.model.CirclePostReactionEntity();reaction.setPostId(postId);reaction.setUserId(userId);reaction.setEmoji(clean);reactions.save(reaction);}return dto(post,userId);}
  @Transactional(readOnly=true) public Attachment attachment(Long userId,Long circleId,Long postId){memberCircle(userId,circleId);CirclePostEntity post=visiblePost(userId,circleId,postId,false);if(!circleId.equals(post.getCircleId())||post.getAttachmentKey()==null)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Attachment not found");return new Attachment(storage.load(post.getAttachmentKey()),post.getAttachmentName(),post.getAttachmentType());}
  private CircleEntity memberCircle(Long userId,Long circleId){CircleEntity circle=circles.findById(circleId).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Circle not found"));if(!circle.getMemberUserIds().contains(userId))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Only circle members can view this conversation");return circle;}
  private void assertCanPost(CircleEntity circle,Long userId){if("ADMINS_ONLY".equals(circle.getPostingPermission())&&!circle.getAdminUserIds().contains(userId))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Only circle admins can post messages");}
  private CirclePostEntity ownedPost(Long userId,Long circleId,Long postId){CirclePostEntity post=visiblePost(userId,circleId,postId,true);if(!circleId.equals(post.getCircleId()))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Message not found");if(!userId.equals(post.getAuthorUserId()))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Only the author can change this message");return post;}
  private List<CirclePostDto> pageDtos(List<CirclePostEntity> page, Long currentUserId, CircleEntity circle) {
    if (page.isEmpty()) return List.of();
    var authorIds=page.stream().map(CirclePostEntity::getAuthorUserId).distinct().toList();
    Map<Long,UserEntity> authors=new HashMap<>();
    users.findAllById(authorIds).forEach(author->authors.put(author.getId(),author));
    Map<Long,String> photos=new HashMap<>();
    profiles.findAllById(authorIds).forEach(profile->photos.put(profile.getUserId(),profile.getProfilePhoto()));
    var postIds=page.stream().map(CirclePostEntity::getId).toList();
    Map<Long,List<com.myaaptha.domain.circle.model.CirclePostReactionEntity>> byPost=new HashMap<>();
    reactions.findByPostIdIn(postIds).forEach(reaction->byPost.computeIfAbsent(reaction.getPostId(),ignored->new ArrayList<>()).add(reaction));
    Map<Long,Long> readCounts=new HashMap<>();
    reads.countsForPosts(postIds).forEach(count->readCounts.put(count.getPostId(),count.getReadCount()));
    Set<Long> deletable=Set.of();
    if(circle.getAdminUserIds().contains(currentUserId)){
      Instant cutoff=Instant.now().minus(java.time.Duration.ofHours(24));
      var candidates=page.stream().filter(p->p.getDeletedAt()==null&&p.getCreatedAt().isAfter(cutoff))
          .map(CirclePostEntity::getId).toList();
      if(!candidates.isEmpty())deletable=reads.postsWithUnreadMembers(candidates);
    }
    final Set<Long> allowed=deletable;
    return page.stream().map(post->dto(post,currentUserId,authors.get(post.getAuthorUserId()),photos.get(post.getAuthorUserId()),byPost.getOrDefault(post.getId(),List.of()),readCounts.getOrDefault(post.getId(),0L),allowed.contains(post.getId()))).toList();
  }
  private CirclePostDto dto(CirclePostEntity post,Long currentUserId){
    return dto(post,currentUserId,users.findById(post.getAuthorUserId()).orElseThrow(),profiles.findById(post.getAuthorUserId()).map(p->p.getProfilePhoto()).orElse(null),reactions.findByPostId(post.getId()),reads.countByPostId(post.getId()),canDeleteForAll(post,currentUserId,circles.findById(post.getCircleId()).orElseThrow()));
  }
  private CirclePostDto dto(CirclePostEntity post,Long currentUserId,UserEntity author,String photo,List<com.myaaptha.domain.circle.model.CirclePostReactionEntity> postReactions,long readCount,boolean deletable){
    if(post.getHiddenForUsers().contains(currentUserId))return new CirclePostDto(post.getId(),post.getCircleId(),post.getParentPostId(),post.getAuthorUserId(),"",null,"",null,null,null,null,post.getCreatedAt(),null,null,Map.of(),null,0,currentUserId.equals(post.getAuthorUserId()),false,true,false,false,false);
    String authorName=name(author);
    String url=post.getAttachmentKey()==null?null:"/api/network/circles/"+post.getCircleId()+"/posts/"+post.getId()+"/attachment";
    Map<String,Long> counts=new LinkedHashMap<>();String mine=null;
    for(var reaction:postReactions){counts.merge(reaction.getEmoji(),1L,Long::sum);if(currentUserId.equals(reaction.getUserId()))mine=reaction.getEmoji();}
    return new CirclePostDto(post.getId(),post.getCircleId(),post.getParentPostId(),author.getId(),authorName,photo,post.getDeletedAt()==null?post.getMessage():"",url,post.getAttachmentName(),post.getAttachmentType(),post.getAttachmentSize(),post.getCreatedAt(),post.getEditedAt(),post.getDeletedAt(),counts,mine,readCount,currentUserId.equals(author.getId()),deletable,false,post.getStarredBy().contains(currentUserId),post.getPinnedBy().contains(currentUserId),post.isForwarded());
  }

  public void validateRecipient(Long user,Long circle){assertCanPost(memberCircle(user,circle),user);}
  public CirclePostDto forwardSource(Long user,Long circle,Long id){
    memberCircle(user,circle);var post=visiblePost(user,circle,id,true);
    if(post.getDeletedAt()!=null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Deleted messages cannot be forwarded");
    return dto(post,user);
  }
  public void markForwarded(Long id){posts.findById(id).orElseThrow().setForwarded(true);}
  public CirclePostDto flags(Long user,Long circle,Long id,Boolean starred,Boolean pinned){
    memberCircle(user,circle);var post=visiblePost(user,circle,id,true);
    if(starred==null&&pinned==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose star or pin");
    if(post.getDeletedAt()!=null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Deleted messages cannot be saved");
    if(starred!=null){if(starred)post.getStarredBy().add(user);else post.getStarredBy().remove(user);}
    if(pinned!=null){if(pinned)post.getPinnedBy().add(user);else post.getPinnedBy().remove(user);}
    return dto(posts.save(post),user);
  }
  public record Attachment(Resource resource,String name,String type){}
  private String name(UserEntity user){String value=((user.getFirstName()==null?"":user.getFirstName())+" "+(user.getSurname()==null?"":user.getSurname())).trim();return value.isBlank()?user.getUsername():value;}
}
