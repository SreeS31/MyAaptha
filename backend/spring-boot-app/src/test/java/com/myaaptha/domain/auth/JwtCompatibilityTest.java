package com.myaaptha.domain.auth;

import com.myaaptha.domain.user.model.UserEntity;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class JwtCompatibilityTest {
  @Test void accessAndRefreshStaySeparateAcrossSupportedKeySizes() {
    var user=mock(UserEntity.class);
    when(user.getId()).thenReturn(42L);
    when(user.getRole()).thenReturn("USER");
    when(user.getUsername()).thenReturn("sample");
    for(int size:new int[]{32,48,64}) {
      var service=new JwtTokenService("x".repeat(size),15,7);
      var access=service.createAccessToken(user,"sample");
      var refresh=service.createRefreshToken(user,"sample");
      assertEquals("42",service.parseAndValidate(access,"access").getSubject());
      assertEquals("sample",service.parseAndValidate(refresh,"refresh").getClaim("sid").asString());
      assertThrows(IllegalArgumentException.class,()->service.parseAndValidate(refresh,"access"));
      assertThrows(IllegalArgumentException.class,()->service.parseAndValidate(access,"refresh"));
      var expired=new JwtTokenService("x".repeat(size),-1,7).createAccessToken(user);
      assertThrows(IllegalArgumentException.class,()->service.parseAndValidate(expired,"access"));
    }
  }
}
