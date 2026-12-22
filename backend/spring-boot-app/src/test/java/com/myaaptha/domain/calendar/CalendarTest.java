package com.myaaptha.domain.calendar;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.myaaptha.domain.circle.*;
import com.myaaptha.domain.circle.model.CircleEntity;
import com.myaaptha.domain.message.*;
import com.myaaptha.domain.notification.NotificationService;
import com.myaaptha.domain.relationship.*;
import com.myaaptha.domain.relationship.model.RelationshipEntity;
import com.myaaptha.domain.user.*;
import com.myaaptha.domain.person.*;
import com.myaaptha.domain.person.model.PersonRecordEntity;
import com.myaaptha.domain.privacy.UserBlockRepository;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

class CalendarTest {
 final CalendarEventRepository events=mock(CalendarEventRepository.class);
 final RelationshipRepository relationships=mock(RelationshipRepository.class);
 final UserRepository users=mock(UserRepository.class);
 final CircleRepository circles=mock(CircleRepository.class);
 final JdbcTemplate db=mock(JdbcTemplate.class);
 final PersonRecordRepository records=mock(PersonRecordRepository.class);
 final UserBlockRepository blocks=mock(UserBlockRepository.class);
 final DirectMessageService direct=mock(DirectMessageService.class);
 final NotificationService notifications=mock(NotificationService.class);
 final ObjectMapper json=new ObjectMapper().findAndRegisterModules();
 final CalendarController controller=new CalendarController(events,relationships,users,circles,json,db,notifications,direct,mock(CommunicationCallService.class),records,blocks,mock(com.myaaptha.domain.network.SharedRelationshipTrees.class));
 CalendarController.Data data(String kind,String date,String time,boolean yearly,Long circle){return new CalendarController.Data("Synthetic event",kind,LocalDate.parse(date),time==null?null:LocalTime.parse(time),60,"Asia/Kolkata",yearly,"Private event details","",null,circle,null);}
 CalendarEventEntity event(CalendarController.Data data)throws Exception{var e=new CalendarEventEntity();e.id="test-event";e.ownerUserId=1L;e.version=3;e.payload=json.writeValueAsString(data);e.updatedAt=Instant.now();when(events.findById(e.id)).thenReturn(Optional.of(e));return e;}
 @Test void annualDatesAndLeapDayStayWithinTheRequestedWindow(){
  assertEquals(List.of(LocalDate.parse("2027-02-28")),CalendarDates.occurrences(LocalDate.parse("2000-02-29"),true,LocalDate.parse("2027-02-01"),LocalDate.parse("2027-02-28")));
  assertTrue(CalendarDates.occurrences(LocalDate.parse("2027-06-01"),false,LocalDate.parse("2027-05-01"),LocalDate.parse("2027-05-31")).isEmpty());
  assertThrows(IllegalArgumentException.class,()->CalendarDates.occurrences(LocalDate.now(),true,LocalDate.parse("2026-01-01"),LocalDate.parse("2028-01-01")));
 }
 @Test void exportedLinesFoldAtUtf8BoundariesWithoutLosingNames(){
  String name="కుటుంబం ".repeat(20);String original="SUMMARY:"+name+"\r\n";String folded=CalendarDates.foldCalendar(original);
  for(String line:folded.split("\r\n"))assertTrue(line.getBytes(java.nio.charset.StandardCharsets.UTF_8).length<=75);
  assertEquals(original,folded.replace("\r\n ",""));
 }
 @Test void anInvitationCannotExposeAnEventToAStranger()throws Exception{
  event(data("MEETING","2027-01-01","10:00",false,null));
  when(db.queryForObject(anyString(),eq(Integer.class),any(),any())).thenReturn(0);
  assertEquals(404,assertThrows(ResponseStatusException.class,()->controller.get(()->"2","test-event")).getStatusCode().value());
 }
 @Test void removedCircleMembershipRevokesEvenAnExistingInvitation()throws Exception{
  event(data("MEETING","2027-01-01","10:00",false,8L));var circle=new CircleEntity();circle.getMemberUserIds().add(1L);when(circles.findById(8L)).thenReturn(Optional.of(circle));
  when(db.queryForObject(anyString(),eq(Integer.class),any(),any())).thenReturn(1);
  assertEquals(404,assertThrows(ResponseStatusException.class,()->controller.get(()->"2","test-event")).getStatusCode().value());
 }
 @Test void staleVersionsCannotOverwriteOrDelete()throws Exception{
  var e=event(data("OTHER","2027-01-01",null,true,null));when(events.lockOwned(e.id,1)).thenReturn(Optional.of(e));
  assertEquals(409,assertThrows(ResponseStatusException.class,()->controller.update(()->"1",e.id,new CalendarController.Input(2,data("OTHER","2027-01-01",null,true,null)))).getStatusCode().value());
  assertEquals(409,assertThrows(ResponseStatusException.class,()->controller.delete(()->"1",e.id,2)).getStatusCode().value());verify(events,never()).delete(any());
 }
 @Test void invitationRetriesNotifyOnlyOnceForTheSameVersion()throws Exception{
  var e=event(data("MEETING","2027-01-01","10:00",false,8L));when(events.lockOwned(e.id,1)).thenReturn(Optional.of(e));var circle=new CircleEntity();circle.getMemberUserIds().addAll(List.of(1L,2L));when(circles.findById(8L)).thenReturn(Optional.of(circle));
  when(db.update(eq("UPDATE calendar_invitations SET notified_version=? WHERE event_id=? AND user_id=? AND notified_version<?"),any(),any(),any(),any())).thenReturn(1,0);
  assertEquals(1,controller.invite(()->"1",e.id,3).get("sent"));assertEquals(0,controller.invite(()->"1",e.id,3).get("sent"));var command=org.mockito.ArgumentCaptor.forClass(com.myaaptha.domain.notification.NotificationCommand.class);verify(notifications,times(1)).notify(command.capture());assertEquals("INVITATION",command.getValue().type());
  assertEquals("You are invited: 01-01-2027 10:00 (Asia/Kolkata)",command.getValue().body());
 }
 @Test void explicitGreetingRetriesCannotSendTheMessageTwice()throws Exception{
  var d=new CalendarController.Data("Anand","BIRTHDAY",LocalDate.parse("1990-12-06"),null,60,"UTC",true,"","",2L,null,null);var e=event(d);when(events.visible(1)).thenReturn(List.of(e));
  var r=new RelationshipEntity();r.setRelatedUserId(2L);r.setType("Brother");when(relationships.findByOwnerUserId(1L)).thenReturn(new ArrayList<>(List.of(r)));
  var user=new com.myaaptha.domain.user.model.UserEntity();org.springframework.test.util.ReflectionTestUtils.setField(user,"id",2L);user.setUsername("Anand");user.setAccountStatus("ACTIVE");when(users.findAllById(any())).thenReturn(List.of(user));
  when(db.queryForObject(eq("SELECT COUNT(*) FROM calendar_greetings WHERE user_id=? AND source_key=? AND occurrence_date=? AND recipient_id=?"),eq(Integer.class),any(),any(),any(),any())).thenReturn(0,1);
  var input=new CalendarController.Greeting("event-test-event",LocalDate.parse("2026-12-06"),2,"A personally reviewed greeting");
  assertTrue(controller.greeting(()->"1",input).get("sent"));assertTrue(controller.greeting(()->"1",input).get("alreadySent"));verify(direct,times(1)).send(1L,2L,"A personally reviewed greeting",null);
 }
 @Test void invalidMeetingSchedulesAndDstGapsAreRejected(){
  assertEquals(400,assertThrows(ResponseStatusException.class,()->controller.create(()->"1",new CalendarController.Input(0,data("MEETING","2027-01-01",null,false,null)))).getStatusCode().value());
  var gap=new CalendarController.Data("DST gap","MEETING",LocalDate.parse("2027-03-14"),LocalTime.parse("02:30"),60,"America/New_York",false,"","",null,null,null);
  assertEquals(400,assertThrows(ResponseStatusException.class,()->controller.create(()->"1",new CalendarController.Input(0,gap))).getStatusCode().value());verify(events,never()).saveAndFlush(any());
 }
 @Test void memorialRecordsSuppressBirthdayGreetingsAndKeepPrivateNames(){
  var r=new RelationshipEntity();r.setRelatedUserId(9L);r.setContactName("Private family name");r.setType("Mother");r.setRelatedBirthDate("1960-12-06");when(relationships.findByOwnerUserId(1L)).thenReturn(new ArrayList<>(List.of(r)));
  var record=new PersonRecordEntity();record.setPersonUserId(9L);record.setDateOfDeath("2020-12-06");record.setNickname("Private remembrance name");when(records.findByOwnerUserId(1L)).thenReturn(List.of(record));
  var result=controller.suggestions(()->"1",LocalDate.parse("2026-12-01"),LocalDate.parse("2026-12-31"));
  assertEquals(1,result.size());assertEquals("REMEMBRANCE",result.getFirst().kind());assertEquals("Private remembrance name",result.getFirst().name());assertNull(result.getFirst().personId());verifyNoInteractions(direct);
 }
 @Test void suggestionCustomizationOverridesTheDerivedDateWithoutModifyingRelationships()throws Exception{
  var r=new RelationshipEntity();r.setRelatedUserId(9L);r.setContactName("Private person");r.setType("Brother");r.setRelatedBirthDate("1960-12-06");when(relationships.findByOwnerUserId(1L)).thenReturn(new ArrayList<>(List.of(r)));
  var custom=new CalendarController.Data("Edited occasion","BIRTHDAY",LocalDate.parse("1960-12-07"),null,60,"UTC",true,"","",null,null,"u9-birth");var e=event(custom);when(events.visible(1)).thenReturn(List.of(e));
  var result=controller.suggestions(()->"1",LocalDate.parse("2026-12-01"),LocalDate.parse("2026-12-31"));assertEquals(1,result.size());assertEquals("2026-12-07",result.getFirst().date());verify(relationships,never()).save(any());
 }
 @Test void retryingASuggestionCannotCreateADuplicateCalendarEvent()throws Exception{
  var input=new CalendarController.Data("Birthday","BIRTHDAY",LocalDate.parse("2027-01-01"),null,60,"Asia/Kolkata",true,"","",null,null,"u9-birth");
  var saved=event(input);
  when(events.visible(1L)).thenReturn(List.of(saved));

  var duplicate=assertThrows(ResponseStatusException.class,
    ()->controller.create(()->"1",new CalendarController.Input(0,input)));

  assertEquals(409,duplicate.getStatusCode().value());
  var order=inOrder(db,events);
  order.verify(db).queryForObject("SELECT id FROM users WHERE id=? FOR UPDATE",Long.class,1L);
  order.verify(events).visible(1L);
  verify(events,never()).saveAndFlush(any());
 }
 @Test void leapDaySuggestionKeepsItsRecurrenceDateForCustomization(){
  var relationship=new RelationshipEntity();
  relationship.setRelatedUserId(9L);
  relationship.setType("Brother");
  relationship.setRelatedBirthDate("2000-02-29");
  when(relationships.findByOwnerUserId(1L)).thenReturn(List.of(relationship));

  var observed=controller.suggestions(()->"1",LocalDate.parse("2027-02-01"),LocalDate.parse("2027-02-28")).getFirst();
  assertEquals("2027-02-28",observed.date());
  assertEquals("2000-02-29",observed.recurrenceDate());
  var leapYear=controller.suggestions(()->"1",LocalDate.parse("2028-02-01"),LocalDate.parse("2028-02-29")).getFirst();
  assertEquals("2028-02-29",leapYear.date());
  assertNull(leapYear.recurrenceDate());
 }
 @Test void calendarExportEscapesInjectedLinesAndIsOwnerScoped()throws Exception{
  event(new CalendarController.Data("Family\nBEGIN:VEVENT","OTHER",LocalDate.parse("2027-01-01"),null,60,"UTC",true,"Line one\nLine two","Hyderabad, India",null,null,null));
  var response=controller.export(()->"1","test-event");assertEquals("no-store",response.getHeaders().getCacheControl());assertTrue(response.getBody().contains("SUMMARY:Family\\nBEGIN:VEVENT\r\n"));assertTrue(response.getBody().contains("DTEND;VALUE=DATE:20270102"));assertTrue(response.getBody().contains("Hyderabad\\, India"));
 }
}
