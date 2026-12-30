package com.myaaptha.domain.notification;

import com.myaaptha.domain.auth.InvitationEmailSender;
import com.myaaptha.domain.auth.Msg91Otp;
import com.myaaptha.domain.notification.model.NotificationDeliveryEntity;
import com.myaaptha.domain.notification.model.NotificationEntity;
import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.platform.state.EphemeralState;
import java.time.Duration;
import com.myaaptha.domain.circle.CircleRepository;
import com.myaaptha.domain.privacy.UserBlockRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class TreeInvitations {
  private final UserRepository users;
  private final RelationshipRepository relationships;
  private final InvitationEmailSender email;
  private final Msg91Otp sms;
  private final EphemeralState limits;
  private final int dailyLimit;
  private final CircleRepository circles;
  private final UserBlockRepository blocks;

  public TreeInvitations(UserRepository users,RelationshipRepository relationships,InvitationEmailSender email,
      Msg91Otp sms,EphemeralState limits,CircleRepository circles,UserBlockRepository blocks,@Value("${MYAAPTHA_SMS_DAILY_LIMIT:100}") int dailyLimit){
    this.circles=circles;this.blocks=blocks;
    this.users=users;this.relationships=relationships;this.email=email;this.sms=sms;this.limits=limits;this.dailyLimit=dailyLimit;
  }

  private static final String INVITE_PREFIX="MyAaptha invitation from ";
  public static NotificationCommand invitation(Long personId,String entity,Long id,String firstName){
    var inviter=Msg91Otp.invitationName(firstName);
    return new NotificationCommand(personId,"INVITATION",INVITE_PREFIX+inviter,
        inviter+" invited you to MyAaptha. Verify the email address that received this invitation at "
        +Msg91Otp.JOIN_URL+". If unexpected, ignore this invitation. Never share your verification code.",
        "/auth",entity,id);
  }

  static boolean matches(NotificationEntity n){
    return "INVITATION".equals(n.getType()) && ("RELATIONSHIP".equals(n.getEntityType()) || "CIRCLE".equals(n.getEntityType())) && "/auth".equals(n.getActionUrl());
  }

  // A queued invitation may outlive the relationship or the invitee's pending status.
  String send(NotificationEntity n,NotificationDeliveryEntity d){
    var person=users.findById(n.getUserId()).orElse(null);
    if(person==null||!"INVITED".equals(person.getAccountStatus())||!"ACCOUNT".equals(person.getIdentityType()))return "Invitation no longer active";
    Long owner;
    if ("CIRCLE".equals(n.getEntityType())) {
      owner=circles.invitationOwner(n.getEntityId(),n.getUserId()).orElse(null);
      if(owner==null)return "Circle membership removed";
    } else {
      var edge=relationships.findById(n.getEntityId()).orElse(null);
      if(edge==null||!n.getUserId().equals(edge.getRelatedUserId()))return "Relationship removed";
      owner=edge.getOwnerUserId();
    }
    if(blocks.blockedEitherWay(owner,n.getUserId()))return "Invitation no longer active";
    String address=d.getDestination();
    boolean mail="EMAIL".equals(d.getChannel());
    if(address==null||!address.equals(mail?person.getEmail():person.getPhoneNumber()))return "Contact changed";
    if(mail?!email.configured():!"SMS".equals(d.getChannel())||!sms.invitationConfigured())return "Invitation channel not configured";
    if(limits.increment("tree-invites:"+owner+":"+d.getChannel(),Duration.ofDays(1))>100)return "Tree invitation allowance reached";
    if(limits.increment("invite-recipient:"+n.getUserId()+":"+d.getChannel(),Duration.ofDays(1))>5)return "Recipient invitation allowance reached";
    if(mail){
      email.sendTreeInvitation(address,n.getTitle(),n.getBody(),String.valueOf(d.getId()));
    }else{
      if(limits.increment("otp-sms-budget",Duration.ofDays(1))>dailyLimit)return "SMS daily allowance reached";
      // Preserve the original contributor, who may be different from the tree owner.
      var title=n.getTitle();
      sms.invite(address,title!=null&&title.startsWith(INVITE_PREFIX)?title.substring(INVITE_PREFIX.length()):null);
    }
    return null;
  }
}
