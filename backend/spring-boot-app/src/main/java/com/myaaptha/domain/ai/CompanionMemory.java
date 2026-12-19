package com.myaaptha.domain.ai;

import com.myaaptha.platform.security.FieldEncryption;
import java.util.UUID;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CompanionMemory {
  public record Note(String text,String revision) {}
  public record Save(String text,String revision,boolean consent) {}
  private final JdbcTemplate db;
  private final FieldEncryption encryption;

  public CompanionMemory(JdbcTemplate db,FieldEncryption encryption){
    this.db=db;
    this.encryption=encryption;
  }

  public Note read(long user){
    if(!encryption.isEnabled())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
    return db.query("""
        SELECT companion_note,companion_revision FROM ai_user_preferences
        WHERE user_id=? AND ai_enabled AND allow_sensitive_data AND allow_personalization
        """,(rs,i)->new Note(encryption.decrypt(rs.getString(1)),rs.getString(2)),user)
        .stream().findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.FORBIDDEN));
  }

  public Note save(long user,Save request){
    if(!request.consent())throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    if(request.text()==null||request.text().isBlank()||request.text().length()>800)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    if(!encryption.isEnabled())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
    String revision=UUID.randomUUID().toString();
    String text=request.text().strip();
    int changed=db.update("""
        UPDATE ai_user_preferences SET companion_note=?,companion_revision=?
        WHERE user_id=? AND ai_enabled AND allow_sensitive_data AND allow_personalization
        AND COALESCE(companion_revision,'')=?
        """,encryption.encrypt(text),revision,user,request.revision()==null?"":request.revision());
    if(changed!=1)throw new ResponseStatusException(HttpStatus.CONFLICT);
    return new Note(text,revision);
  }

  public String context(long user,String revision){
    Note note=read(user);
    if(note.text()==null||!revision.equals(note.revision()))
      throw new ResponseStatusException(HttpStatus.CONFLICT);
    return note.text();
  }

  public void forget(long user){
    db.update("UPDATE ai_user_preferences SET companion_note=NULL,companion_revision=NULL WHERE user_id=?",user);
  }
}
