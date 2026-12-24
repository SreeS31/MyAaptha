package com.myaaptha.domain.auth;

import java.time.Instant;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.myaaptha.domain.auth.dto.AuthLoginRequest;
import com.myaaptha.domain.auth.dto.AuthSessionProfileResponse;
import com.myaaptha.domain.auth.dto.AuthRefreshRequest;
import com.myaaptha.domain.auth.dto.AuthTokenResponse;
import com.myaaptha.domain.auth.model.AuthTokenEntity;
import com.myaaptha.domain.user.UserRepository;
import com.myaaptha.domain.user.model.UserEntity;

import com.auth0.jwt.interfaces.DecodedJWT;

@Service
@Transactional
public class AuthService {
  private final AuthTokenRepository authTokenRepository;
  private final UserRepository userRepository;
  private final JwtTokenService jwtTokenService;
  private final PasswordEncoder passwordEncoder;
  private final PhoneVerificationService verification;
  private final AdminMfaService mfa;

  public AuthService(
      AuthTokenRepository authTokenRepository,
      UserRepository userRepository,
      JwtTokenService jwtTokenService,
      PasswordEncoder passwordEncoder,PhoneVerificationService verification,AdminMfaService mfa) {
    this.authTokenRepository = authTokenRepository;
    this.userRepository = userRepository;
    this.jwtTokenService = jwtTokenService;
    this.passwordEncoder = passwordEncoder;this.verification=verification;this.mfa=mfa;
  }

  public List<AuthTokenEntity> listTokens() {
    return authTokenRepository.findAll();
  }

  public AuthTokenEntity createToken(AuthTokenEntity token) {
    return authTokenRepository.save(token);
  }

  public void deleteToken(Long id) {
    authTokenRepository.deleteById(id);
  }

  public AuthTokenResponse login(AuthLoginRequest request) {
    String identifier = request.getIdentifier();
    if (identifier == null || identifier.isBlank()) {
      identifier = request.getEmail();
    }
    if (identifier == null || identifier.isBlank() || request.getPassword() == null || request.getPassword().isBlank()) {
      throw new IllegalArgumentException("Invalid username, email, phone number, or password");
    }

    String normalizedIdentifier = identifier.trim();
    Long loginId = (verification.required()?java.util.Optional.<Long>empty():userRepository.loginIdByEmail(normalizedIdentifier.toLowerCase(java.util.Locale.ROOT)))
      .or(() -> userRepository.loginIdByPhone(normalizePhoneNumber(normalizedIdentifier)))
      .or(() -> userRepository.loginIdByUsername(normalizedIdentifier))
      .orElseThrow(() -> new IllegalArgumentException("Invalid username, email, phone number, or password"));
    UserEntity user=userRepository.lockForTreeEdit(loginId).orElseThrow(()->new IllegalArgumentException("Account unavailable"));

    if (!"ACTIVE".equals(user.getAccountStatus())) {
      throw new IllegalArgumentException("This profile cannot sign in");
    }

    if (!passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
      throw new IllegalArgumentException("Invalid username, email, phone number, or password");
    }

    if(verification.required()&&!user.isPhoneVerified())throw new IllegalArgumentException("Verify your phone number using account recovery");
    mfa.verify(user,request.getOtpCode());
    return issueNewSession(user, null);
  }

  public AuthTokenResponse refresh(AuthRefreshRequest request) {
    DecodedJWT claims = jwtTokenService.parseAndValidate(request.getRefreshToken(), "refresh");
    Long userId = Long.parseLong(claims.getSubject());

    // Lock account before its session row, matching reset's lock order.
    UserEntity user = userRepository.lockForTreeEdit(userId)
      .orElseThrow(() -> new IllegalArgumentException("User not found"));
    AuthTokenEntity storedToken = authTokenRepository.findByToken(tokenFingerprint(request.getRefreshToken()))
      .orElseThrow(() -> new IllegalArgumentException("Refresh token not recognized"));

    if (storedToken.getExpiresAt().isBefore(Instant.now())) {
      authTokenRepository.deleteByToken(tokenFingerprint(request.getRefreshToken()));
      throw new IllegalArgumentException("Refresh token expired");
    }

    if (!"refresh".equals(storedToken.getTokenType()) || !userId.equals(storedToken.getUserId())) {
      throw new IllegalArgumentException("Invalid refresh token context");
    }

    if(verification.required()&&!user.isPhoneVerified())throw new IllegalArgumentException("Verified account required");
    if(!"ACTIVE".equals(user.getAccountStatus()))throw new IllegalArgumentException("This profile cannot sign in");
    return issueNewSession(user, storedToken.getToken());
  }

  public void logout(AuthRefreshRequest request) {
    revoke(request);
  }

  public void revoke(AuthRefreshRequest request) {
    DecodedJWT claims = jwtTokenService.parseAndValidate(request.getRefreshToken(), "refresh");
    Long userId = Long.parseLong(claims.getSubject());

    AuthTokenEntity storedToken = authTokenRepository.findByToken(tokenFingerprint(request.getRefreshToken()))
      .orElseThrow(() -> new IllegalArgumentException("Refresh token not recognized"));

    if (!"refresh".equals(storedToken.getTokenType()) || !userId.equals(storedToken.getUserId())) {
      throw new IllegalArgumentException("Invalid refresh token context");
    }

    authTokenRepository.deleteByToken(tokenFingerprint(request.getRefreshToken()));
  }

  public AuthSessionProfileResponse getSessionProfile(String accessToken) {
    DecodedJWT claims = jwtTokenService.parseAndValidate(accessToken, "access");
    Long userId = Long.parseLong(claims.getSubject());

    UserEntity user = userRepository.findById(userId)
      .orElseThrow(() -> new IllegalArgumentException("User not found"));

    AuthSessionProfileResponse response = new AuthSessionProfileResponse();
    response.setId(user.getId());
    response.setUsername(user.getUsername());
    response.setEmail(user.getEmail());
    response.setRole(user.getRole());
    response.setPhoneNumber(user.getPhoneNumber());
    return response;
  }

  public AuthTokenResponse verifiedMemberSession(Long userId) {
    UserEntity user=userRepository.lockForTreeEdit(userId).orElseThrow(()->new IllegalArgumentException("Account unavailable"));
    if(!"ACTIVE".equals(user.getAccountStatus())||!"USER".equals(user.getRole())||!"ACCOUNT".equals(user.getIdentityType()))
      throw new IllegalArgumentException("Use normal sign-in for this account");
    if(verification.required()&&!user.isPhoneVerified())throw new IllegalArgumentException("Phone verification is required by account policy");
    return issueNewSession(user,null);
  }

  private AuthTokenResponse issueNewSession(UserEntity user, String oldRefreshFingerprint) {
    String sessionId=java.util.UUID.randomUUID().toString();
    String accessToken = jwtTokenService.createAccessToken(user,sessionId);
    String refreshToken = jwtTokenService.createRefreshToken(user,sessionId);

    if (oldRefreshFingerprint != null) {
      if (authTokenRepository.consumeRefreshToken(oldRefreshFingerprint) != 1) {
        throw new IllegalArgumentException("Refresh token was already consumed");
      }
    }
    // A new device or a refresh must not revoke other active device sessions.
    authTokenRepository.deleteByUserIdAndExpiresAtBefore(user.getId(), Instant.now());

    AuthTokenEntity refreshTokenEntity = new AuthTokenEntity();
    refreshTokenEntity.setSessionId(sessionId);
    refreshTokenEntity.setUserId(user.getId());
    refreshTokenEntity.setTokenType("refresh");
    // Store only a one-way fingerprint. A database leak must not expose reusable sessions.
    refreshTokenEntity.setToken(tokenFingerprint(refreshToken));
    refreshTokenEntity.setExpiresAt(jwtTokenService.getRefreshTokenExpiryInstant());
    authTokenRepository.save(refreshTokenEntity);

    AuthTokenResponse response = new AuthTokenResponse();
    response.setTokenType("Bearer");
    response.setAccessToken(accessToken);
    response.setRefreshToken(refreshToken);
    response.setExpiresIn(jwtTokenService.getAccessTokenExpirySeconds());
    return response;
  }

  private String normalizePhoneNumber(String value) {
    String compact = value.replaceAll("[\\s()-]", "");
    if (compact.matches("[0-9]{10}")) {
      return "+91" + compact;
    }
    return compact;
  }

  private String tokenFingerprint(String token) {
    if (token == null || token.isBlank()) {
      throw new IllegalArgumentException("Refresh token is required");
    }
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
          .digest(token.getBytes(StandardCharsets.UTF_8)));
    } catch (Exception exception) {
      throw new IllegalStateException("Unable to secure refresh token", exception);
    }
  }
}
