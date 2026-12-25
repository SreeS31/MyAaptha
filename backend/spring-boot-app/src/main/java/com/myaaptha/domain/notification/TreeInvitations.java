package com.myaaptha.domain.notification;

import com.myaaptha.domain.auth.InvitationEmailSender;
import com.myaaptha.domain.auth.Msg91Otp;
import com.myaaptha.domain.notification.model.NotificationDeliveryEntity;
import com.myaaptha.domain.notification.model.NotificationEntity;
import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.platform.state.EphemeralState;
import java.time.Duration;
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

  public TreeInvitations(UserRepository users,RelationshipRepository relationships,InvitationEmailSender email,
      Msg91Otp sms,EphemeralState limits,@Value("${MYAAPTHA_SMS_DAILY_LIMIT:100}") int dailyLimit){
    this.users=users;this.relationships=relationships;this.email=email;this.sms=sms;this.limits=limits;this.dailyLimit=dailyLimit;
  }

  static boolean matches(NotificationEntity n){
    return "INVITATION".equals(n.getType()) && "RELATIONSHIP".equals(n.getEntityType()) && "/auth".equals(n.getActionUrl());
  }

  // A queued invitation may outlive the relationship or the invitee's pending status.
  String send(NotificationEntity n,NotificationDeliveryEntity d){
    var person=users.findById(n.getUserId()).orElse(null);
    if(person==null||!"INVITED".equals(person.getAccountStatus())||!"ACCOUNT".equals(person.getIdentityType()))return "Invitation no longer active";
    var edge=relationships.findById(n.getEntityId()).orElse(null);
    if(edge==null||!n.getUserId().equals(edge.getRelatedUserId()))return "Relationship removed";
    String address=d.getDestination();
    boolean mail="EMAIL".equals(d.getChannel());
    if(address==null||!address.equals(mail?person.getEmail():person.getPhoneNumber()))return "Contact changed";
    if(mail?!email.configured():!"SMS".equals(d.getChannel())||!sms.invitationConfigured())return "Invitation channel not configured";
    if(limits.increment("tree-invites:"+edge.getOwnerUserId()+":"+d.getChannel(),Duration.ofDays(1))>100)return "Tree invitation allowance reached";
    if(mail){
      email.sendTreeInvitation(address,n.getTitle(),n.getBody(),String.valueOf(d.getId()));
    }else{
      if(limits.increment("otp-sms-budget",Duration.ofDays(1))>dailyLimit)return "SMS daily allowance reached";
      sms.invite(address);
    }
    return null;
  }
}
