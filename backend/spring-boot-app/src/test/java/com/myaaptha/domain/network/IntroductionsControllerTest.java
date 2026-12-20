package com.myaaptha.domain.network;

import com.myaaptha.domain.settings.AppSettingsService;
import com.myaaptha.domain.settings.AppSettingsService.Settings;
import com.myaaptha.platform.state.EphemeralState;
import java.security.Principal;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.*;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class IntroductionsControllerTest {
  EmbeddedDatabase source;
  JdbcTemplate db;
  IntroductionsController api;
  AppSettingsService settings;
  EphemeralState counters;
  Principal viewer=()->"1",via=()->"2",target=()->"3";
  IntroductionsController.Request request=new IntroductionsController.Request(2,3,"Work question");

  @BeforeEach void init(){
    source=new EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2).build();
    db=new JdbcTemplate(source);
    db.execute("CREATE TABLE users(id bigint primary key,first_name varchar,surname varchar,account_status varchar,identity_type varchar)");
    db.execute("CREATE TABLE app_settings(user_id bigint primary key,discoverable boolean)");
    db.execute("CREATE TABLE relationships(id bigint primary key,owner_user_id bigint,related_user_id bigint,relative_to_user_id bigint,type varchar,visibility_scope varchar)");
    db.execute("CREATE TABLE user_blocks(blocker_user_id bigint,blocked_user_id bigint)");
    new ResourceDatabasePopulator(new ClassPathResource("db/migration/common/V100__member_introductions.sql")).execute(source);
    new ResourceDatabasePopulator(new ClassPathResource("db/migration/common/V101__member_connections.sql")).execute(source);
    for(int i=1;i<=3;i++){
      db.update("INSERT INTO users VALUES (?,?,null,'ACTIVE','ACCOUNT')",i,"Member "+i);
      db.update("INSERT INTO app_settings(user_id,discoverable,introductions_enabled) VALUES (?,true,true)",i);
    }
    db.update("INSERT INTO relationships VALUES (1,1,2,null,'Colleague','FRIENDS'),(2,2,1,null,'Colleague','FRIENDS'),(3,2,3,null,'Friend','PUBLIC')");
    settings=mock(AppSettingsService.class);
    var enabled=new Settings(true,true,false,false,false,false,false,"22:00","07:00","UTC",false);
    when(settings.get(anyLong())).thenReturn(enabled);
    when(settings.getAll(any())).thenReturn(Map.of(1L,enabled,2L,enabled,3L,enabled));
    counters=mock(EphemeralState.class);
    api=new IntroductionsController(db,settings,counters);
  }
  @AfterEach void close(){source.shutdown();}
  @Test void directConnectionUnlocksOnlyPublicFriendsAndConsentingRelatives(){
    db.update("DELETE FROM relationships WHERE id IN (1,2)");
    var direct=new IntroductionsController.Request(0,2,"Reconnect");
    assertThrows(ResponseStatusException.class,()->api.request(viewer,direct));
    api.preference(viewer,new IntroductionsController.Preference(true,true));
    api.preference(via,new IntroductionsController.Preference(true,true));
    assertEquals("Member 2",api.candidate(viewer,2).getBody().name());
    api.request(viewer,direct);
    var incoming=api.home(via).getBody().invitations().getFirst();
    assertNull(incoming.via());
    assertTrue(api.people(viewer,0,2).getBody().paths().isEmpty());
    api.decide(via,incoming.id(),new IntroductionsController.Decision(true));
    assertEquals("Friend",api.people(viewer,0,2).getBody().paths().getFirst().category());
    assertTrue(api.people(viewer,0,3).getBody().paths().isEmpty());
    db.update("UPDATE relationships SET type='Sister' WHERE id=3");
    assertTrue(api.people(viewer,0,2).getBody().paths().isEmpty());
    api.preference(target,new IntroductionsController.Preference(true,true));
    assertEquals("Relative",api.people(viewer,0,2).getBody().paths().getFirst().category());
    api.request(viewer,request);
    var relative=api.home(target).getBody().invitations().getFirst();
    db.update("UPDATE relationships SET visibility_scope='RELATIVES' WHERE id=3");
    assertThrows(ResponseStatusException.class,()->api.decide(target,relative.id(),new IntroductionsController.Decision(true)));
  }
  @Test void directRequestsRespectBlocksOptOutAndRecipientOnlyAcceptance(){
    db.update("UPDATE app_settings SET network_enabled=true");
    db.update("INSERT INTO user_blocks VALUES (3,1)");
    assertThrows(ResponseStatusException.class,()->api.candidate(viewer,3));
    db.update("DELETE FROM user_blocks");
    api.request(viewer,new IntroductionsController.Request(0,3,"Work question"));
    var id=api.home(target).getBody().invitations().getFirst().id();
    var accept=new IntroductionsController.Decision(true);
    assertThrows(ResponseStatusException.class,()->api.decide(via,id,accept));
    db.update("UPDATE app_settings SET network_enabled=false WHERE user_id=1");
    assertThrows(ResponseStatusException.class,()->api.decide(target,id,accept));
  }
  @Test void onlyRecipientCanAcceptOnce(){
    var people=api.people(viewer,0,0);
    assertEquals("no-store",people.getHeaders().getCacheControl());
    assertEquals("Member 3",people.getBody().paths().getFirst().person().name());
    api.request(viewer,request);
    assertTrue(api.people(viewer,0,0).getBody().paths().isEmpty());
    assertThrows(ResponseStatusException.class,()->api.request(viewer,request));
    var invitation=api.home(target).getBody().invitations().getFirst();
    assertTrue(invitation.incoming());
    var yes=new IntroductionsController.Decision(true);
    assertThrows(ResponseStatusException.class,()->api.decide(viewer,invitation.id(),yes));
    api.decide(target,invitation.id(),yes);
    assertTrue(api.home(viewer).getBody().invitations().getFirst().accepted());
    assertThrows(ResponseStatusException.class,()->api.decide(target,invitation.id(),yes));
  }
  @Test void blocksAndPrivateLinksAndOneSidedRelationshipsAreExcluded(){
    for(int a=1;a<=3;a++)for(int b=1;b<=3;b++)if(a!=b){
      db.update("INSERT INTO user_blocks VALUES (?,?)",a,b);
      assertTrue(api.people(viewer,0,0).getBody().paths().isEmpty());
      assertThrows(ResponseStatusException.class,()->api.request(viewer,request));
      db.update("DELETE FROM user_blocks");
    }
    db.update("UPDATE relationships SET visibility_scope='FRIENDS' WHERE id=3");
    assertTrue(api.people(viewer,0,0).getBody().paths().isEmpty());
    db.update("UPDATE relationships SET visibility_scope='PUBLIC' WHERE id=3");
    db.update("DELETE FROM relationships WHERE id=2");
    assertThrows(ResponseStatusException.class,()->api.request(viewer,request));
  }
  @Test void privacyChangesPreventPendingAcceptance(){
    api.request(viewer,request);
    var id=api.home(target).getBody().invitations().getFirst().id();
    db.update("UPDATE users SET identity_type='MANAGED' WHERE id=2");
    assertTrue(api.home(target).getBody().invitations().isEmpty());
    assertThrows(ResponseStatusException.class,()->api.decide(target,id,new IntroductionsController.Decision(true)));
    api.preference(via,new IntroductionsController.Preference(false));
    assertEquals(0,db.queryForObject("SELECT count(*) FROM member_introductions",Integer.class));
  }
  @Test void declineSuppressesRepeatRequestsAndContactLikeNamesAreMasked(){
    db.update("UPDATE users SET first_name='test@example.org' WHERE id=3");
    assertEquals("MyAaptha member",api.people(viewer,0,0).getBody().paths().getFirst().person().name());
    api.request(viewer,request);
    var id=api.home(target).getBody().invitations().getFirst().id();
    api.decide(target,id,new IntroductionsController.Decision(false));
    assertTrue(api.home(viewer).getBody().invitations().isEmpty());
    assertThrows(ResponseStatusException.class,()->api.request(viewer,request));
  }
  @Test void requireAllThreeSettingsAndThrottle(){
    when(settings.getAll(any())).thenReturn(Map.of());
    assertTrue(api.people(viewer,0,0).getBody().paths().isEmpty());
    assertThrows(ResponseStatusException.class,()->api.request(viewer,request));
    when(counters.increment(anyString(),any())).thenReturn(11L);
    assertEquals(429,assertThrows(ResponseStatusException.class,()->api.request(viewer,request)).getStatusCode().value());
  }
}
