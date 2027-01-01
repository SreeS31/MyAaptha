package com.myaaptha.config;

import java.io.IOException;
import java.util.Set;

import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import com.myaaptha.domain.auth.JwtTokenService;

import com.auth0.jwt.interfaces.DecodedJWT;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
  private static final Set<String> PUBLIC_AUTH_PATHS = Set.of(
      "/api/auth/otp/policy", "/api/auth/otp/start", "/api/auth/otp/register","/api/auth/otp/registration-route","/api/auth/otp/registration-setup", "/api/auth/otp/login", "/api/auth/otp/recover", "/api/web-auth/otp-login",
      "/api/auth/email-invitation/policy", "/api/auth/email-invitation/start", "/api/auth/email-invitation/claim",
      "/api/auth/security-policy","/api/auth/phone/start","/api/auth/reset-password","/api/web-auth/login","/api/web-auth/refresh","/api/web-auth/logout","/api/web-auth/revoke",
      "/api/auth/health",
      "/api/auth/login",
      "/api/auth/refresh",
      "/api/auth/logout",
      "/api/auth/revoke");

  private final JwtTokenService jwtTokenService;
  private final com.myaaptha.domain.auth.AuthTokenRepository sessions;
  private final MetricsScrapeCredential metrics;

  public JwtAuthenticationFilter(JwtTokenService jwtTokenService,com.myaaptha.domain.auth.AuthTokenRepository sessions,MetricsScrapeCredential metrics) {
    this.jwtTokenService = jwtTokenService;this.sessions=sessions;this.metrics=metrics;
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request,
      HttpServletResponse response,
      FilterChain filterChain) throws ServletException, IOException {

    if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
      filterChain.doFilter(request, response);
      return;
    }

    String path = request.getRequestURI();
    boolean operational=(path.equals("/actuator")||path.startsWith("/actuator/"))
        && !Set.of("/actuator/health","/actuator/health/liveness","/actuator/health/readiness").contains(path);
    if (!path.startsWith("/api/") && !operational) {
      filterChain.doFilter(request, response);
      return;
    }

    if (isPublicEndpoint(request, path)) {
      filterChain.doFilter(request, response);
      return;
    }

    String authorizationHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
    if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
      response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
      return;
    }

    String token = authorizationHeader.substring("Bearer ".length()).trim();
    try {
      if(metrics.accepts(request.getMethod(),path,token)) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
            "metrics-scraper",null,AuthorityUtils.createAuthorityList("ROLE_METRICS")));
        filterChain.doFilter(request,response);return;
      }
      DecodedJWT claims = jwtTokenService.parseAndValidate(token, "access");
      String role = claims.getClaim("role").asString();
      String sid=claims.getClaim("sid").asString();
      if (sid == null) { response.setStatus(401); return; }
      Long userId = Long.valueOf(claims.getSubject());
      var now = java.time.Instant.now();
      if ("GET".equals(request.getMethod()) && "/api/network/calls/incoming".equals(path)) {
        var ringing = sessions.activeSessionWithCall(sid, userId, role, now,
            now.minusSeconds(com.myaaptha.domain.message.DirectCallService.RING_SECONDS));
        if (ringing.isEmpty()) { response.setStatus(401); return; }
        // Request-scoped only. Never cache authorization or call data between polls.
        if (!ringing.get()) request.setAttribute("myaaptha.idleCallRecipient", userId);
      } else if (!sessions.activeSession(sid, userId, role, now)) {
        response.setStatus(401);
        return;
      }
      UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
          claims.getSubject(),
          null,
          role == null ? AuthorityUtils.NO_AUTHORITIES : AuthorityUtils.createAuthorityList("ROLE_" + role));
      authentication.setDetails(sid);
      SecurityContextHolder.getContext().setAuthentication(authentication);
      filterChain.doFilter(request, response);
    } catch (IllegalArgumentException ex) {
      response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
    } finally {
      SecurityContextHolder.clearContext();
    }
  }

  private boolean isPublicEndpoint(HttpServletRequest request, String path) {
    if ("/actuator/health".equals(path)) {
      return true;
    }

    // These endpoints authenticate only the narrowly scoped connector credential in their controller.
    if ("POST".equalsIgnoreCase(request.getMethod()) && (path.equals("/api/work-connector/pair") || path.equals("/api/work-connector/poll") || path.matches("/api/work-connector/messages/[0-9a-fA-F-]{36}/(receipt|reply)"))) return true;

    if (PUBLIC_AUTH_PATHS.contains(path)) {
      return true;
    }

    if ("GET".equalsIgnoreCase(request.getMethod()) && path.startsWith("/api/profile/media/")) {
      return true;
    }

    if ("GET".equalsIgnoreCase(request.getMethod())
        && path.startsWith("/api/contact-organizer/oauth/callback/")) {
      return true;
    }

    if ("GET".equalsIgnoreCase(request.getMethod())
        && path.startsWith("/api/notifications/unsubscribe/")) {
      return true;
    }

    return "POST".equalsIgnoreCase(request.getMethod()) && "/api/users".equals(path);
  }
}
