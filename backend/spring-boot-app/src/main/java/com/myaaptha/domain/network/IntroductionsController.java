package com.myaaptha.domain.network;

import com.myaaptha.domain.settings.AppSettingsService;
import com.myaaptha.platform.state.EphemeralState;
import java.security.Principal;
import java.time.Duration;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/introductions")
@Transactional
public class IntroductionsController {
  private final JdbcTemplate db;
  private final AppSettingsService settings;
  private final EphemeralState counters;
  public IntroductionsController(JdbcTemplate db,AppSettingsService settings,EphemeralState counters){
    this.db=db;this.settings=settings;this.counters=counters;
  }
  public record Member(long id,String name){}
  public record Path(long cursor,Member via,Member person){}
  public record Page(List<Path> paths,Long next){}
  public record Invitation(String id,Member person,String via,String purpose,boolean incoming,boolean accepted){}
  private record InboxRow(long sender,long recipient,long via,Invitation invite){}
  public record Home(boolean enabled,boolean ready,List<Invitation> invitations){}
  public record Preference(Boolean enabled){}
  public record Request(long viaId,long personId,String purpose){}
  public record Decision(Boolean accept){}
  private static final Set<String> PURPOSES=Set.of("Work question","Career guidance","Shared interest","Reconnect");
  private static String safe(String first,String last){
    String name=(Objects.toString(first,"")+" "+Objects.toString(last,"")).strip();
    return name.isBlank()||name.contains("@")||name.replaceAll("[^0-9]","").length()>=7?"MyAaptha member":name;
  }
  private static long user(Principal p){return Long.parseLong(p.getName());}
  private static ResponseStatusException unavailable(){return new ResponseStatusException(HttpStatus.NOT_FOUND,"Introduction unavailable");}
  private static <T> ResponseEntity<T> response(T value){
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value);
  }
  private static boolean shares(AppSettingsService.Settings s){
    return s!=null&&Boolean.TRUE.equals(s.discoverable())&&Boolean.TRUE.equals(s.shareConnections());
  }
  private boolean opted(long id){
    return Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS(SELECT 1 FROM app_settings WHERE user_id=? AND introductions_enabled)",Boolean.class,id));
  }
  private static String unblocked(String a,String b){
    return " AND NOT EXISTS(SELECT 1 FROM user_blocks ub WHERE (ub.blocker_user_id="+a+
        " AND ub.blocked_user_id="+b+") OR (ub.blocker_user_id="+b+" AND ub.blocked_user_id="+a+")) ";
  }
  // SQL fragments below are constants. Member IDs are always bound parameters.
  private static final String PATHS="""
      SELECT f.id,v.id,v.first_name,v.surname,t.id,t.first_name,t.surname
      FROM relationships a
      JOIN users s ON s.id=a.owner_user_id
      JOIN users v ON v.id=a.related_user_id
      JOIN relationships r ON r.owner_user_id=v.id AND r.related_user_id=s.id
      JOIN relationships f ON f.owner_user_id=v.id
      JOIN users t ON t.id=f.related_user_id
      JOIN app_settings sa ON sa.user_id=s.id AND sa.introductions_enabled AND sa.discoverable
      JOIN app_settings va ON va.user_id=v.id AND va.introductions_enabled AND va.discoverable
      JOIN app_settings ta ON ta.user_id=t.id AND ta.introductions_enabled AND ta.discoverable
      WHERE s.id=? AND s.id<>v.id AND s.id<>t.id AND v.id<>t.id
      AND s.account_status='ACTIVE' AND v.account_status='ACTIVE' AND t.account_status='ACTIVE'
      AND s.identity_type='ACCOUNT' AND v.identity_type='ACCOUNT' AND t.identity_type='ACCOUNT'
      AND a.type IN ('Friend','Colleague') AND r.type IN ('Friend','Colleague')
      AND a.visibility_scope IN ('PUBLIC','FRIENDS','FRIENDS_RELATIVES','COLLEAGUES')
      AND r.visibility_scope IN ('PUBLIC','FRIENDS','FRIENDS_RELATIVES','COLLEAGUES')
      AND (a.relative_to_user_id IS NULL OR a.relative_to_user_id=s.id)
      AND (r.relative_to_user_id IS NULL OR r.relative_to_user_id=v.id)
      AND (f.relative_to_user_id IS NULL OR f.relative_to_user_id=v.id)
      AND f.type='Friend' AND f.visibility_scope='PUBLIC'
      AND NOT EXISTS(SELECT 1 FROM relationships x WHERE x.owner_user_id=s.id AND x.related_user_id=t.id)
      """+unblocked("s.id","v.id")+unblocked("s.id","t.id")+unblocked("v.id","t.id");
  private List<Path> paths(long viewer,String clause,Object... args){
    var params=new ArrayList<Object>();params.add(viewer);params.addAll(Arrays.asList(args));
    return db.query(PATHS+clause,(rs,i)->new Path(rs.getLong(1),
        new Member(rs.getLong(2),safe(rs.getString(3),rs.getString(4))),
        new Member(rs.getLong(5),safe(rs.getString(6),rs.getString(7)))),params.toArray());
  }
  private boolean permitted(long viewer,long via,long target){
    if(paths(viewer," AND v.id=? AND t.id=? LIMIT 1",via,target).isEmpty())return false;
    var ids=List.of(viewer,via,target);
    var prefs=settings.getAll(ids);
    return ids.stream().allMatch(id->shares(prefs.get(id)));
  }
  @GetMapping("/people")
  public ResponseEntity<Page> people(Principal p,@RequestParam(defaultValue="0") long after){
    long viewer=user(p);
    var rows=paths(viewer,"""
         AND f.id>? AND NOT EXISTS(SELECT 1 FROM member_introductions i
         WHERE i.low_id=LEAST(s.id,t.id) AND i.high_id=GREATEST(s.id,t.id))
         ORDER BY f.id LIMIT 41
        """,after);
    var ids=new HashSet<Long>();ids.add(viewer);
    rows.forEach(row->{ids.add(row.via.id);ids.add(row.person.id);});
    var prefs=settings.getAll(ids);
    var visible=rows.stream().limit(40).filter(row->shares(prefs.get(viewer))&&shares(prefs.get(row.via.id))
        &&shares(prefs.get(row.person.id))).toList();
    return response(new Page(visible,rows.size()>40?rows.get(39).cursor:null));
  }

  @PutMapping("/preference")
  public ResponseEntity<Void> preference(Principal p,@RequestBody Preference input){
    long me=user(p);
    if(input.enabled==null||input.enabled&&!shares(settings.get(me)))throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    int count=db.update("UPDATE app_settings SET introductions_enabled=? WHERE user_id=?",input.enabled,me);
    if(input.enabled&&count!=1)throw unavailable();
    if(!input.enabled)db.update("DELETE FROM member_introductions WHERE status='PENDING' AND (sender_id=? OR recipient_id=? OR via_id=?)",me,me,me);
    return ResponseEntity.noContent().build();
  }

  @PostMapping
  public ResponseEntity<Void> request(Principal p,@RequestBody Request input){
    long me=user(p),target=input.personId;
    if(input.purpose==null||!PURPOSES.contains(input.purpose))throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    if(counters.increment("introductions:"+me,Duration.ofDays(1))>10)throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
    if(!permitted(me,input.viaId,target))throw unavailable();
    try{
      db.update("INSERT INTO member_introductions(id,sender_id,recipient_id,via_id,low_id,high_id,purpose,status) VALUES (?,?,?,?,?,?,?,'PENDING')",
          UUID.randomUUID().toString(),me,target,input.viaId,Math.min(me,target),Math.max(me,target),input.purpose);
    }catch(DuplicateKeyException e){throw unavailable();}
    return ResponseEntity.noContent().build();
  }

  @GetMapping
  public ResponseEntity<Home> home(Principal p){
    long me=user(p);
    boolean enabled=opted(me),ready=shares(settings.get(me));
    // Recheck all pending paths in one query, then batch-load the sharing preferences.
    String pending=PATHS.replace("s.id=?","s.id=i.sender_id AND v.id=i.via_id AND t.id=i.recipient_id");
    var invitations=db.query("""
        SELECT i.id,i.sender_id,i.recipient_id,i.via_id,i.purpose,i.status,
        u.first_name,u.surname,bridge.first_name,bridge.surname
        FROM member_introductions i JOIN users u ON u.id=CASE WHEN i.sender_id=? THEN i.recipient_id ELSE i.sender_id END
        JOIN users bridge ON bridge.id=i.via_id JOIN users self_user ON self_user.id=?
        WHERE (i.sender_id=? OR i.recipient_id=?) AND i.status IN ('PENDING','ACCEPTED')
        AND u.account_status='ACTIVE' AND u.identity_type='ACCOUNT'
        """+unblocked("self_user.id","u.id")+" AND (i.status='ACCEPTED' OR EXISTS ("+pending+")) ORDER BY i.status DESC,i.created_at DESC LIMIT 50",
        (rs,i)->new InboxRow(rs.getLong(2),rs.getLong(3),rs.getLong(4),
          new Invitation(rs.getString(1),new Member(rs.getLong(2)==me?rs.getLong(3):rs.getLong(2),
          safe(rs.getString(7),rs.getString(8))),"ACCEPTED".equals(rs.getString(6))?null:safe(rs.getString(9),rs.getString(10)),
          rs.getString(5),rs.getLong(3)==me,"ACCEPTED".equals(rs.getString(6)))),me,me,me,me);
    var ids=new HashSet<Long>();
    for(var row:invitations)if(!row.invite.accepted){
      ids.add(row.sender);ids.add(row.recipient);ids.add(row.via);
    }
    var prefs=settings.getAll(ids);
    var result=new ArrayList<Invitation>();
    for(var row:invitations){
      if(row.invite.accepted||enabled&&ready&&shares(prefs.get(row.sender))&&shares(prefs.get(row.recipient))
          &&shares(prefs.get(row.via)))result.add(row.invite);
    }
    return response(new Home(enabled,ready,result));
  }

  @PostMapping("/{id}/decision")
  public ResponseEntity<Void> decide(Principal p,@PathVariable String id,@RequestBody Decision decision){
    long me=user(p);
    if(decision.accept==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    var pair=db.query("SELECT sender_id,via_id FROM member_introductions WHERE id=? AND recipient_id=? AND status='PENDING' FOR UPDATE",
        (rs,i)->new long[]{rs.getLong(1),rs.getLong(2)},id,me).stream().findFirst().orElseThrow(IntroductionsController::unavailable);
    if(decision.accept&&!permitted(pair[0],pair[1],me))throw unavailable();
    db.update("UPDATE member_introductions SET status=? WHERE id=?",decision.accept?"ACCEPTED":"DECLINED",id);
    return ResponseEntity.noContent().build();
  }
}
