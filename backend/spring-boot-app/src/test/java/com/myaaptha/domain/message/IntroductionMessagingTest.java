package com.myaaptha.domain.message;

import com.myaaptha.domain.privacy.UserBlockRepository;
import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.relationship.model.RelationshipEntity;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.domain.user.model.UserEntity;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class IntroductionMessagingTest {
  @Test void acceptanceWorksBothWaysButNeitherSelfAddedLinksNorAcceptanceOverrideBlocks(){
    var users=mock(UserRepository.class);
    var person=mock(UserEntity.class);
    when(person.getAccountStatus()).thenReturn("ACTIVE");
    when(person.getIdentityType()).thenReturn("ACCOUNT");
    when(users.findById(anyLong())).thenReturn(Optional.of(person));
    var links=mock(RelationshipRepository.class);
    when(links.findByOwnerUserIdAndRelatedUserId(1L,2L)).thenReturn(Optional.of(new RelationshipEntity()));
    var messages=mock(DirectMessageRepository.class);
    var blocks=mock(UserBlockRepository.class);
    var service=new DirectMessageService(messages,users,links,null,null,null,blocks,null,null);
    when(messages.requiresIntroduction(2L)).thenReturn(true);
    assertThrows(ResponseStatusException.class,()->service.validateRecipient(1L,2L));
    when(messages.introductionStatus(1L,2L)).thenReturn("PENDING","DECLINED","ACCEPTED");
    assertThrows(ResponseStatusException.class,()->service.validateRecipient(1L,2L));
    assertThrows(ResponseStatusException.class,()->service.validateRecipient(1L,2L));
    service.validateRecipient(1L,2L);
    service.validateRecipient(2L,1L);
    when(blocks.blockedEitherWay(1L,2L)).thenReturn(true);
    assertThrows(ResponseStatusException.class,()->service.validateRecipient(1L,2L));
  }
}
