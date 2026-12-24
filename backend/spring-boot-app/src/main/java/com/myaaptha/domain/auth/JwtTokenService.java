package com.myaaptha.domain.auth;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.myaaptha.domain.user.model.UserEntity;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.auth0.jwt.exceptions.JWTVerificationException;
import com.auth0.jwt.interfaces.DecodedJWT;

@Service
public class JwtTokenService {
  private static final String INSECURE_DEFAULT_SECRET = "myaaptha-dev-secret-key-change-me-32bytes";

  private final Algorithm algorithm;
  private final long accessTokenMinutes;
  private final long refreshTokenDays;

  public JwtTokenService(
      @Value("${security.jwt.secret}") String jwtSecret,
      @Value("${security.jwt.access-token-minutes:15}") long accessTokenMinutes,
      @Value("${security.jwt.refresh-token-days:7}") long refreshTokenDays) {
    if (jwtSecret == null || jwtSecret.isBlank()) {
      throw new IllegalStateException("security.jwt.secret must be configured");
    }

    if (INSECURE_DEFAULT_SECRET.equals(jwtSecret)) {
      throw new IllegalStateException("security.jwt.secret must not use the insecure default value");
    }

    if (jwtSecret.length() < 32) {
      throw new IllegalStateException("security.jwt.secret must be at least 32 characters");
    }

    // Preserve the signing algorithm used by the previous issuer for each key size.
    byte[] key = jwtSecret.getBytes(StandardCharsets.UTF_8);
    this.algorithm = key.length >= 64 ? Algorithm.HMAC512(key)
        : key.length >= 48 ? Algorithm.HMAC384(key) : Algorithm.HMAC256(key);
    this.accessTokenMinutes = accessTokenMinutes;
    this.refreshTokenDays = refreshTokenDays;
  }

  public String createAccessToken(UserEntity user) {
    return createToken(user, "access", Duration.ofMinutes(accessTokenMinutes));
  }

  public String createAccessToken(UserEntity user,String sessionId){return createToken(user,"access",Duration.ofMinutes(accessTokenMinutes),sessionId);}
  public String createRefreshToken(UserEntity user,String sessionId){return createToken(user,"refresh",Duration.ofDays(refreshTokenDays),sessionId);}
  public String createRefreshToken(UserEntity user) {
    return createToken(user, "refresh", Duration.ofDays(refreshTokenDays));
  }

  public DecodedJWT parseAndValidate(String token, String expectedType) {
    try {
      return JWT.require(algorithm)
          .withClaim("type", expectedType)
          .withClaimPresence("exp")
          .withClaimPresence("sub")
          .build().verify(token);
    } catch (JWTVerificationException ex) {
      throw new IllegalArgumentException("Invalid token", ex);
    }
  }

  public long getAccessTokenExpirySeconds() {
    return Duration.ofMinutes(accessTokenMinutes).getSeconds();
  }

  public Instant getRefreshTokenExpiryInstant() {
    return Instant.now().plus(Duration.ofDays(refreshTokenDays));
  }

  private String createToken(UserEntity user,String tokenType,Duration duration){return createToken(user,tokenType,duration,UUID.randomUUID().toString());}
  private String createToken(UserEntity user, String tokenType, Duration duration,String sessionId) {
    Instant now = Instant.now();
    Instant expiresAt = now.plus(duration);

    return JWT.create()
      .withSubject(String.valueOf(user.getId()))
      .withJWTId(UUID.randomUUID().toString())
      .withClaim("username", user.getUsername())
      .withClaim("role", user.getRole())
      .withClaim("type", tokenType)
      .withClaim("sid", sessionId)
      .withIssuedAt(Date.from(now))
      .withExpiresAt(Date.from(expiresAt))
      .sign(algorithm);
  }
}
