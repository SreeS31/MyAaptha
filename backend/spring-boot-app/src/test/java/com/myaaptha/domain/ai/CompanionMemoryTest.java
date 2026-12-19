package com.myaaptha.domain.ai;

import com.myaaptha.platform.security.FieldEncryption;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.*;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

class CompanionMemoryTest {
  @Test void encryptedOwnerOnlyVersionedMemoryCanBeForgottenAfterRevocation(){
    var database=new EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2).build();
    try{
      var db=new JdbcTemplate(database);
      db.execute("CREATE TABLE ai_user_preferences(user_id bigint primary key,ai_enabled boolean,allow_sensitive_data boolean,allow_personalization boolean)");
      new org.springframework.jdbc.datasource.init.ResourceDatabasePopulator(
          new org.springframework.core.io.ClassPathResource("db/migration/common/V99__companion_memory.sql")).execute(database);
      db.update("INSERT INTO ai_user_preferences VALUES (1,true,true,true,null,null),(2,true,true,true,null,null)");
      var env=new MockEnvironment().withProperty("security.fields.enabled","true")
          .withProperty("security.fields.keys","primary="+Base64.getEncoder().encodeToString(new byte[32]));
      var memory=new CompanionMemory(db,new FieldEncryption(env));
      assertThrows(ResponseStatusException.class,()->memory.save(1,new CompanionMemory.Save("goal",null,false)));
      var first=memory.save(1,new CompanionMemory.Save("goal",null,true));
      assertNotEquals("goal",db.queryForObject("select companion_note from ai_user_preferences where user_id=1",String.class));
      assertEquals("goal",memory.context(1,first.revision()));
      assertThrows(ResponseStatusException.class,()->memory.context(2,first.revision()));
      var second=memory.save(1,new CompanionMemory.Save("updated",first.revision(),true));
      assertThrows(ResponseStatusException.class,()->memory.context(1,first.revision()));
      assertThrows(ResponseStatusException.class,()->memory.save(1,new CompanionMemory.Save("stale",first.revision(),true)));
      db.update("update ai_user_preferences set allow_personalization=false where user_id=1");
      assertThrows(ResponseStatusException.class,()->memory.context(1,second.revision()));
      memory.forget(1);
      assertNull(db.queryForObject("select companion_note from ai_user_preferences where user_id=1",String.class));
    }finally{database.shutdown();}
  }
}
