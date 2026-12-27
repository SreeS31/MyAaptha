package com.myaaptha.domain.notification;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.myaaptha.domain.auth.*;
import com.myaaptha.domain.notification.model.*;
import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.relationship.model.RelationshipEntity;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.domain.user.model.UserEntity;
import com.myaaptha.platform.state.EphemeralState;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class TreeInvitationsTest {
  @Test void channelsAreIndependentAndEligibilityIsRechecked(){
    var users=mock(UserRepository.class);
    var relationships=mock(RelationshipRepository.class);
    var email=mock(InvitationEmailSender.class);
    var sms=mock(Msg91Otp.class);
    var circles=mock(com.myaaptha.domain.circle.CircleRepository.class);
    var blocks=mock(com.myaaptha.domain.privacy.UserBlockRepository.class);
    var service=new TreeInvitations(users,relationships,email,sms,mock(EphemeralState.class),circles,blocks,100);
    var n=new NotificationEntity();
    n.setUserId(2L);n.setEntityId(3L);n.setType("INVITATION");n.setEntityType("RELATIONSHIP");n.setActionUrl("/auth");
    assertTrue(TreeInvitations.matches(n));
    var person=mock(UserEntity.class);
    when(users.findById(2L)).thenReturn(Optional.of(person));
    when(person.getIdentityType()).thenReturn("ACCOUNT");
    when(person.getAccountStatus()).thenReturn("INVITED");
    when(person.getEmail()).thenReturn("invite@example.test");
    when(person.getPhoneNumber()).thenReturn("+919999999999");
    var edge=mock(RelationshipEntity.class);
    when(edge.getRelatedUserId()).thenReturn(2L);
    when(relationships.findById(3L)).thenReturn(Optional.of(edge));
    var d=new NotificationDeliveryEntity();
    d.setChannel("SMS");d.setDestination(person.getPhoneNumber());
    assertEquals("Invitation channel not configured",service.send(n,d));
    when(email.configured()).thenReturn(true);
    d.setChannel("EMAIL");d.setDestination(person.getEmail());
    assertNull(service.send(n,d));
    verify(email).sendTreeInvitation(eq(person.getEmail()),any(),any(),anyString());
    d.setChannel("SMS");d.setDestination(person.getPhoneNumber());
    when(sms.invitationConfigured()).thenReturn(true);
    assertNull(service.send(n,d));
    when(person.getIdentityType()).thenReturn("MANAGED");
    assertNotNull(service.send(n,d));
    when(person.getIdentityType()).thenReturn("ACCOUNT");
    when(person.getAccountStatus()).thenReturn("ACTIVE");
    assertNotNull(service.send(n,d));
    when(person.getAccountStatus()).thenReturn("INVITED");
    when(relationships.findById(3L)).thenReturn(Optional.empty());
    assertNotNull(service.send(n,d));
    verify(sms).invite(person.getPhoneNumber());
    n.setEntityType("CIRCLE");
    assertTrue(TreeInvitations.matches(n));
    assertEquals("Circle membership removed",service.send(n,d));
    when(circles.invitationOwner(3L,2L)).thenReturn(Optional.of(4L));
    assertNull(service.send(n,d));
    d.setChannel("EMAIL");d.setDestination(person.getEmail());
    assertNull(service.send(n,d));
    when(blocks.blockedEitherWay(4L,2L)).thenReturn(true);
    assertNotNull(service.send(n,d));
    verify(email,times(2)).sendTreeInvitation(eq(person.getEmail()),any(),any(),anyString());
    verify(sms,times(2)).invite(person.getPhoneNumber());
    n.setActionUrl("/dashboard?circleId=3");
    assertFalse(TreeInvitations.matches(n));
  }
}
