package com.myaaptha.domain.calendar;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.myaaptha.domain.circle.CircleRepository;
import com.myaaptha.domain.message.*;
import com.myaaptha.domain.notification.*;
import com.myaaptha.domain.relationship.RelationshipRepository;
import com.myaaptha.domain.user.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController @RequestMapping("/api/calendar") @Transactional
public class CalendarController {
 private static final DateTimeFormatter INVITATION_DATE = DateTimeFormatter.ofPattern("dd-MM-uuuu", Locale.ROOT);
 private static final DateTimeFormatter INVITATION_TIME = DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT);
 public record Data(@NotBlank @Size(max=200) String title,@NotNull @Pattern(regexp="BIRTHDAY|ANNIVERSARY|REMEMBRANCE|MEETING|OTHER") String kind,
   @NotNull LocalDate date,LocalTime time,@Min(15) @Max(1440) int durationMinutes,@NotBlank @Size(max=80) String zone,
   boolean yearly,@Size(max=2000) String details,@Size(max=300) String location,@Positive Long personId,@Positive Long circleId,@Size(max=100) String sourceKey){}
 public record Input(@Min(0) long version,@NotNull @Valid Data data){}
 public record View(String id,long version,long ownerId,boolean canEdit,String response,Data data,List<String> dates,Map<String,Long> responses){}
 public record Person(long userId,String name){}
 public record Circle(long id,String name,int members){}
 public record Options(List<Person> people,List<Circle> circles){}
 public record Suggestion(String key,String kind,String name,String date,Long personId,String message,String recurrenceDate){}
 public record Response(@Pattern(regexp="GOING|MAYBE|DECLINED") @NotNull String response){}
 public record Greeting(@NotBlank @Size(max=100) String key,@NotNull LocalDate date,@Positive long recipientId,@NotBlank @Size(max=4000) String message){}
 private final CalendarEventRepository events;private final RelationshipRepository relationships;private final UserRepository users;private final CircleRepository circles;private final ObjectMapper json;private final JdbcTemplate db;private final NotificationService notifications;private final DirectMessageService direct;private final CommunicationCallService calls;private final com.myaaptha.domain.person.PersonRecordRepository records;private final com.myaaptha.domain.privacy.UserBlockRepository blocks;
 public CalendarController(CalendarEventRepository events,RelationshipRepository relationships,UserRepository users,CircleRepository circles,ObjectMapper json,JdbcTemplate db,NotificationService notifications,DirectMessageService direct,CommunicationCallService calls,com.myaaptha.domain.person.PersonRecordRepository records,com.myaaptha.domain.privacy.UserBlockRepository blocks,com.myaaptha.domain.network.SharedRelationshipTrees sharedTrees){this.sharedTrees=sharedTrees;this.events=events;this.relationships=relationships;this.users=users;this.circles=circles;this.json=json;this.db=db;this.notifications=notifications;this.direct=direct;this.calls=calls;this.records=records;this.blocks=blocks;}
 private long owner(Principal p){return Long.parseLong(p.getName());}
 private final com.myaaptha.domain.network.SharedRelationshipTrees sharedTrees;
 private ResponseStatusException error(HttpStatus code,String text){return new ResponseStatusException(code,text);}
 private void bad(String text){throw error(HttpStatus.BAD_REQUEST,text);}
 private Data data(CalendarEventEntity event){try{return json.readValue(event.payload,Data.class);}catch(Exception e){throw new IllegalStateException("Calendar data could not be read",e);}}
 private void store(CalendarEventEntity event,Data input){try{event.payload=json.writeValueAsString(input);event.updatedAt=Instant.now();}catch(Exception e){throw new IllegalStateException(e);}}
 private Set<Long> targets(long owner,Data data){
  if(data.circleId()!=null){var circle=circles.findById(data.circleId()).orElseThrow(()->error(HttpStatus.NOT_FOUND,"Circle not found"));if(!circle.getMemberUserIds().contains(owner))throw error(HttpStatus.FORBIDDEN,"Only current circle members can share this event");return new HashSet<>(circle.getMemberUserIds());}
  return data.personId()==null?new HashSet<>():new HashSet<>(List.of(data.personId()));
 }
 private void validate(long owner,Data data){
  if(data.date().getYear()<1800||data.date().getYear()>2200)bad("Choose a date between 1800 and 2200");
  ZoneId zone;try{zone=ZoneId.of(data.zone());}catch(Exception e){bad("Choose a valid time zone");return;}
  if(data.time()!=null&&zone.getRules().getValidOffsets(LocalDateTime.of(data.date(),data.time())).isEmpty())bad("This time does not exist because the clocks change; choose another time");
  if(data.yearly()&&data.time()!=null)bad("Yearly occasions are all-day; remove the start time");
  if(data.kind().equals("MEETING")&&(data.time()==null||data.yearly()))bad("Meetings need a start time and do not repeat yearly");
  if(data.circleId()!=null&&data.personId()!=null)bad("Choose a person or a circle");
  if(data.sourceKey()!=null&&!data.sourceKey().matches("[A-Za-z0-9_-]{1,100}"))bad("Choose a valid suggestion key");
  if(data.personId()!=null&&!optionsFor(owner).people().stream().anyMatch(p->p.userId()==data.personId()))bad("Choose a registered person from your relationships");
  targets(owner,data);
 }
 private CalendarEventEntity accessible(long user,String id){var event=events.findById(id).orElseThrow(()->error(HttpStatus.NOT_FOUND,"Event not found"));if(event.ownerUserId==user)return event;
  if(db.queryForObject("SELECT COUNT(*) FROM calendar_invitations WHERE event_id=? AND user_id=?",Integer.class,id,user)==0)throw error(HttpStatus.NOT_FOUND,"Event not found");
  try{if(blocks.blockedEitherWay(user,event.ownerUserId)||!targets(event.ownerUserId,data(event)).contains(user))throw error(HttpStatus.NOT_FOUND,"Event not found");}catch(ResponseStatusException e){throw error(HttpStatus.NOT_FOUND,"Event not found");}return event;
 }
 private View view(long user,CalendarEventEntity event,LocalDate from,LocalDate to){var data=data(event);Map<String,Long> responses=new LinkedHashMap<>();db.query("SELECT response,COUNT(*) FROM calendar_invitations WHERE event_id=? GROUP BY response",rs->{responses.put(rs.getString(1),rs.getLong(2));},event.id);
  String response=event.ownerUserId==user?"OWNER":db.queryForObject("SELECT response FROM calendar_invitations WHERE event_id=? AND user_id=?",String.class,event.id,user);
  return new View(event.id,event.version,event.ownerUserId,event.ownerUserId==user,response,data,CalendarDates.occurrences(data.date(),data.yearly(),from,to).stream().map(LocalDate::toString).toList(),responses);
 }
 private void range(LocalDate from,LocalDate to){try{CalendarDates.occurrences(from,false,from,to);}catch(IllegalArgumentException e){bad(e.getMessage());}}
 @GetMapping("/events") public List<View> list(Principal p,@RequestParam LocalDate from,@RequestParam LocalDate to){range(from,to);List<View> result=new ArrayList<>();for(var e:events.visible(owner(p))){try{accessible(owner(p),e.id);var v=view(owner(p),e,from,to);if(!v.dates().isEmpty())result.add(v);}catch(ResponseStatusException ignored){/* Invitations never override revoked circle membership. */}}result.sort(Comparator.comparing(v->v.dates().getFirst()));return result;}
 @GetMapping("/events/{eventKey}") public View get(Principal p,@PathVariable("eventKey") String id){var event=accessible(owner(p),id);var d=data(event);return view(owner(p),event,d.date(),d.date());}
 private void checkSuggestionSource(long owner,String sourceKey,String eventId){
  if(sourceKey==null)return;
  // Serialize saves of the same suggestion across devices before writing any event.
  db.queryForObject("SELECT id FROM users WHERE id=? FOR UPDATE",Long.class,owner);
  boolean exists=events.visible(owner).stream().anyMatch(event->event.ownerUserId==owner
    &&!event.id.equals(eventId)&&sourceKey.equals(data(event).sourceKey()));
  if(exists)throw error(HttpStatus.CONFLICT,"This suggested occasion already has a saved event. Refresh the calendar to find it.");
 }
 @PostMapping("/events") @Transactional public View create(Principal p,@Valid @RequestBody Input input){validate(owner(p),input.data());checkSuggestionSource(owner(p),input.data().sourceKey(),null);var event=new CalendarEventEntity();event.id=UUID.randomUUID().toString();event.ownerUserId=owner(p);store(event,input.data());events.saveAndFlush(event);return view(owner(p),event,input.data().date(),input.data().date());}
 private CalendarEventEntity locked(long user,String id,long version){var event=events.lockOwned(id,user).orElseThrow(()->error(HttpStatus.NOT_FOUND,"Event not found"));if(event.version!=version)throw error(HttpStatus.CONFLICT,"Event changed on another device. Reload it before saving; your draft has been kept.");return event;}
 @PutMapping("/events/{eventKey}") @Transactional public View update(Principal p,@PathVariable("eventKey") String id,@Valid @RequestBody Input input){var event=locked(owner(p),id,input.version());validate(owner(p),input.data());if(!Objects.equals(data(event).sourceKey(),input.data().sourceKey()))checkSuggestionSource(owner(p),input.data().sourceKey(),id);var targets=targets(owner(p),input.data());for(Long user:db.queryForList("SELECT user_id FROM calendar_invitations WHERE event_id=?",Long.class,id))if(!targets.contains(user))db.update("DELETE FROM calendar_invitations WHERE event_id=? AND user_id=?",id,user);store(event,input.data());events.saveAndFlush(event);return view(owner(p),event,input.data().date(),input.data().date());}
 @DeleteMapping("/events/{eventKey}") @Transactional public ResponseEntity<Void> delete(Principal p,@PathVariable("eventKey") String id,@RequestParam long version){events.delete(locked(owner(p),id,version));events.flush();return ResponseEntity.noContent().build();}
 @GetMapping("/options") public Options options(Principal p){return optionsFor(owner(p));}
 private Options optionsFor(long owner){Set<Long> ids=new LinkedHashSet<>();relationships.findByOwnerUserId(owner).stream().filter(r->!Boolean.TRUE.equals(r.getRelatedDeceased())&&(r.getRelatedDeathDate()==null||r.getRelatedDeathDate().isBlank())).map(r->r.getRelatedUserId()).filter(Objects::nonNull).filter(id->id!=owner).forEach(ids::add);
  List<Person> people=new ArrayList<>();users.findAllById(ids).forEach(u->{if("ACTIVE".equals(u.getAccountStatus()))people.add(new Person(u.getId(),u.getFirstName()==null?u.getUsername():u.getFirstName()));});people.sort(Comparator.comparing(Person::name,String.CASE_INSENSITIVE_ORDER));
  // Directory query uses membership indexes and never scans all circles.
  var ownCircles=db.query("SELECT c.id,c.name,COUNT(all_members.user_id) FROM circles c JOIN circle_members mine ON mine.circle_id=c.id AND mine.user_id=? JOIN circle_members all_members ON all_members.circle_id=c.id GROUP BY c.id,c.name ORDER BY c.name",(rs,n)->new Circle(rs.getLong(1),rs.getString(2),rs.getInt(3)),owner);
  return new Options(people,ownCircles);
 }
 @PostMapping("/events/{eventKey}/invite") @Transactional public Map<String,Integer> invite(Principal p,@PathVariable("eventKey") String id,@RequestParam long version){var event=locked(owner(p),id,version);var d=data(event);int sent=0;for(long user:targets(owner(p),d)){if(user==owner(p)||blocks.blockedEitherWay(user,owner(p)))continue;db.update("INSERT INTO calendar_invitations(event_id,user_id) VALUES (?,?) ON CONFLICT DO NOTHING",id,user);
   if(db.update("UPDATE calendar_invitations SET notified_version=? WHERE event_id=? AND user_id=? AND notified_version<?",event.version,id,user,event.version)>0){notifications.notify(new NotificationCommand(user,"INVITATION",d.title(),"You are invited: "+nextDate(d).format(INVITATION_DATE)+" "+(d.time()==null?"All day":d.time().format(INVITATION_TIME))+" ("+d.zone()+")","/calendar?event="+id,"CALENDAR",null));sent++;}}
  return Map.of("sent",sent);
 }
 @PostMapping("/events/{eventKey}/response") @Transactional public View respond(Principal p,@PathVariable("eventKey") String id,@Valid @RequestBody Response input){var event=accessible(owner(p),id);if(event.ownerUserId==owner(p))bad("The organizer does not need to RSVP");db.update("UPDATE calendar_invitations SET response=? WHERE event_id=? AND user_id=?",input.response(),id,owner(p));var d=data(event);return view(owner(p),event,d.date(),d.date());}
 public record CallTarget(String scope,long targetId){}
 @GetMapping("/events/{eventKey}/call-options") public CallTarget callOptions(Principal p,@PathVariable("eventKey") String id){var event=accessible(owner(p),id);var d=data(event);if(!d.kind().equals("MEETING"))bad("Calling is available for meetings");if(event.ownerUserId!=owner(p)&&"DECLINED".equals(db.queryForObject("SELECT response FROM calendar_invitations WHERE event_id=? AND user_id=?",String.class,id,owner(p))))throw error(HttpStatus.FORBIDDEN,"Change your RSVP before joining");
  if(d.circleId()!=null)return new CallTarget("CIRCLE",d.circleId());
  if(d.personId()!=null)return new CallTarget("DIRECT",event.ownerUserId==owner(p)?d.personId():event.ownerUserId);
  bad("Select a registered person or circle before starting a meeting");return null;
 }
 @GetMapping("/suggestions") public List<Suggestion> suggestions(Principal p,@RequestParam LocalDate from,@RequestParam LocalDate to){range(from,to);return suggestionsFor(owner(p),from,to);}
 private List<Suggestion> suggestionsFor(long owner,LocalDate from,LocalDate to){
  List<Suggestion> result=new ArrayList<>();Set<String> seen=new HashSet<>();var rows=relationships.findByOwnerUserId(owner);var ownedRecords=records.findByOwnerUserId(owner);var ownedEvents=events.visible(owner).stream().filter(e->e.ownerUserId==owner).toList();
  // An explicit saved customization overrides its derived source without editing the relationship.
  for(var event:ownedEvents){var d=data(event);if(d.sourceKey()!=null)seen.add(d.sourceKey());}
  Map<Long,String> names=new HashMap<>();Map<Long,com.myaaptha.domain.user.model.UserEntity> relatedUsers=new HashMap<>();
  Set<Long> ids=new HashSet<>();rows.stream().map(r->r.getRelatedUserId()).filter(Objects::nonNull).forEach(ids::add);ownedRecords.forEach(r->ids.add(r.getPersonUserId()));
  users.findAllById(ids).forEach(u->{relatedUsers.put(u.getId(),u);names.put(u.getId(),u.getFirstName()==null?u.getUsername():u.getFirstName());});
  Set<Long> deceased=new HashSet<>();rows.stream().filter(r->Boolean.TRUE.equals(r.getRelatedDeceased())||(r.getRelatedDeathDate()!=null&&!r.getRelatedDeathDate().isBlank())).map(r->r.getRelatedUserId()).filter(Objects::nonNull).forEach(deceased::add);
  ownedRecords.stream().filter(r->r.getDateOfDeath()!=null&&!r.getDateOfDeath().isBlank()).forEach(r->deceased.add(r.getPersonUserId()));
  relatedUsers.values().stream().filter(u->Objects.equals(u.getGuardianUserId(),owner)&&u.getManagedDateOfDeath()!=null&&!u.getManagedDateOfDeath().isBlank()).forEach(u->deceased.add(u.getId()));
  for(var record:ownedRecords){String person="u"+record.getPersonUserId();String name=record.getNickname();if(name==null||name.isBlank())name=names.getOrDefault(record.getPersonUserId(),"Relationship person");if(!deceased.contains(record.getPersonUserId())){addSuggestion(result,seen,person+"-birth","BIRTHDAY",name,record.getDateOfBirth(),record.getPersonUserId(),from,to);addSuggestion(result,seen,person+"-marriage","ANNIVERSARY",name,record.getMarriageDate(),record.getPersonUserId(),from,to);}addSuggestion(result,seen,person+"-death","REMEMBRANCE",name,record.getDateOfDeath(),null,from,to);}
  for(var r:rows){String name=r.getContactName();if(name==null||name.isBlank())name=names.getOrDefault(r.getRelatedUserId(),"Relationship person");boolean memorial=Boolean.TRUE.equals(r.getRelatedDeceased())||deceased.contains(r.getRelatedUserId())||(r.getRelatedDeathDate()!=null&&!r.getRelatedDeathDate().isBlank());String person=r.getRelatedUserId()==null?"r"+r.getId():"u"+r.getRelatedUserId();
   String birth=r.getRelatedBirthDate(),death=r.getRelatedDeathDate();var related=relatedUsers.get(r.getRelatedUserId());if(related!=null&&Objects.equals(related.getGuardianUserId(),owner)){if(birth==null||birth.isBlank())birth=related.getManagedDateOfBirth();if(death==null||death.isBlank())death=related.getManagedDateOfDeath();}
   if(!memorial){addSuggestion(result,seen,person+"-birth","BIRTHDAY",name,birth,r.getRelatedUserId(),from,to);addSuggestion(result,seen,person+"-marriage","ANNIVERSARY",name,r.getMilestoneDate(),r.getRelatedUserId(),from,to);}
   addSuggestion(result,seen,person+"-death","REMEMBRANCE",name,death,null,from,to);
  }
  for(var event:ownedEvents){var d=data(event);if(!d.kind().equals("MEETING")){String key=d.sourceKey()==null?"event-"+event.id:d.sourceKey();seen.remove(key);addSuggestion(result,seen,key,d.kind(),d.title(),d.date().toString(),d.personId(),from,to,d.yearly());}}
  for(var item:sharedTrees.occasions(owner)){
    String key="u"+item.personId();
    if(!deceased.contains(item.personId())){
      addSuggestion(result,seen,key+"-birth","BIRTHDAY",item.name(),item.birth(),item.personId(),from,to);
      addSuggestion(result,seen,key+"-marriage","ANNIVERSARY",item.name(),item.anniversary(),item.personId(),from,to);
    }
    addSuggestion(result,seen,key+"-death","REMEMBRANCE",item.name(),item.remembrance(),null,from,to);
  }
  result.sort(Comparator.comparing(Suggestion::date).thenComparing(Suggestion::name));return result;
 }
 private void addSuggestion(List<Suggestion> result,Set<String> seen,String key,String kind,String name,String original,Long recipient,LocalDate from,LocalDate to){addSuggestion(result,seen,key,kind,name,original,recipient,from,to,true);}
 private void addSuggestion(List<Suggestion> result,Set<String> seen,String key,String kind,String name,String original,Long recipient,LocalDate from,LocalDate to,boolean yearly){if(original==null||original.isBlank())return;try{var parsed=LocalDate.parse(original);if(!seen.add(key))return;for(var date:CalendarDates.occurrences(parsed,yearly,from,to))result.add(new Suggestion(key,kind,name,date.toString(),recipient,CalendarDates.greeting(kind,name),parsed.getDayOfMonth()!=date.getDayOfMonth()?parsed.toString():null));}catch(java.time.format.DateTimeParseException ignored){/* A malformed legacy date is not a new event. */}}
 @PostMapping("/greetings") @Transactional public Map<String,Boolean> greeting(Principal p,@Valid @RequestBody Greeting input){long user=owner(p);db.queryForObject("SELECT id FROM users WHERE id=? FOR UPDATE",Long.class,user);var suggestion=suggestionsFor(user,input.date(),input.date()).stream().filter(s->s.key().equals(input.key())).findFirst().orElseThrow(()->error(HttpStatus.NOT_FOUND,"Suggested occasion not found"));
  if(!optionsFor(user).people().stream().anyMatch(person->person.userId()==input.recipientId()))bad("Choose a registered person from your relationships");
  if(db.queryForObject("SELECT COUNT(*) FROM calendar_greetings WHERE user_id=? AND source_key=? AND occurrence_date=? AND recipient_id=?",Integer.class,user,suggestion.key(),input.date(),input.recipientId())>0)return Map.of("sent",false,"alreadySent",true);
  direct.send(user,input.recipientId(),input.message(),null);db.update("INSERT INTO calendar_greetings(user_id,source_key,occurrence_date,recipient_id) VALUES (?,?,?,?)",user,suggestion.key(),input.date(),input.recipientId());return Map.of("sent",true,"alreadySent",false);
 }
 @GetMapping(value="/events/{eventKey}/export",produces="text/calendar") public ResponseEntity<String> export(Principal p,@PathVariable("eventKey") String id){var e=accessible(owner(p),id);var d=data(e);StringBuilder out=new StringBuilder("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//MyAaptha//Calendar//EN\r\nBEGIN:VEVENT\r\nUID:"+e.id+"@myaaptha\r\nDTSTAMP:"+utc(Instant.now())+"\r\n");
  if(d.time()==null)out.append("DTSTART;VALUE=DATE:").append(d.date().format(java.time.format.DateTimeFormatter.BASIC_ISO_DATE)).append("\r\nDTEND;VALUE=DATE:").append(d.date().plusDays(1).format(java.time.format.DateTimeFormatter.BASIC_ISO_DATE)).append("\r\n");else{var start=ZonedDateTime.of(d.date(),d.time(),ZoneId.of(d.zone())).toInstant();out.append("DTSTART:").append(utc(start)).append("\r\nDTEND:").append(utc(start.plusSeconds(d.durationMinutes()*60L))).append("\r\n");}
  if(d.yearly())out.append(d.date().getMonthValue()==2&&d.date().getDayOfMonth()==29?"RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1\r\n":"RRULE:FREQ=YEARLY\r\n");out.append("SEQUENCE:").append(e.version).append("\r\n");out.append("SUMMARY:").append(escape(d.title())).append("\r\nDESCRIPTION:").append(escape(d.details())).append("\r\nLOCATION:").append(escape(d.location())).append("\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n");return ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL,"no-store").header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=myaaptha-event.ics").body(CalendarDates.foldCalendar(out.toString()));
 }
 private LocalDate nextDate(Data data){var today=LocalDate.now(ZoneId.of(data.zone()));return !data.yearly()||data.date().isAfter(today)?data.date():CalendarDates.occurrences(data.date(),true,today,today.plusDays(366)).getFirst();}
 private String utc(Instant date){return java.time.format.DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC).format(date);}
 private String escape(String value){return value==null?"":value.replace("\\","\\\\").replace("\r","").replace("\n","\\n").replace(";","\\;").replace(",","\\,");}
}
