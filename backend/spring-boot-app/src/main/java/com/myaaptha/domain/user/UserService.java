package com.myaaptha.domain.user;

import java.util.List;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import com.myaaptha.domain.user.dto.CreateUserRequest;
import com.myaaptha.domain.user.dto.UserDto;
import com.myaaptha.domain.user.model.UserEntity;

@Service
public class UserService {
  @org.springframework.beans.factory.annotation.Value("${MYAAPTHA_VERIFIED_ACCESS_ENABLED:false}")
  private boolean verifiedAccessEnabled;
  @org.springframework.beans.factory.annotation.Autowired private com.myaaptha.domain.auth.AuthTokenRepository sessions;
  private final UserRepository userRepository;
  private final PasswordEncoder passwordEncoder;
  private final com.myaaptha.domain.auth.PhoneVerificationService verification;

  public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder,com.myaaptha.domain.auth.PhoneVerificationService verification) {
    this.userRepository = userRepository;
    this.passwordEncoder = passwordEncoder;this.verification=verification;
  }

  public List<UserDto> listUsers() {
    return userRepository.findAll().stream().map(this::toDto).collect(Collectors.toList());
  }

  public UserDto getUser(Long id) {
    return userRepository.findById(id).map(this::toDto).orElseThrow(() -> new IllegalArgumentException("User not found"));
  }

  public UserDto createUser(CreateUserRequest request) {
    if(verifiedAccessEnabled)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Use verified SMS or email registration.");
    if (request.getMotherTongue() != null && !request.getMotherTongue().matches(MotherTongue.CODES)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a supported mother tongue.");
    }
    String username = requireValue(request.getUsername(), "Username");
    String email = optionalEmail(request.getEmail());
    String phoneNumber = normalizePhoneNumber(request.getPhoneNumber());
    String password = validatePassword(request.getPassword());

    if (userRepository.existsByUsername(username)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Username is already in use");
    }
    UserEntity invitedUser = userRepository.findByPhoneNumber(phoneNumber)
        .filter(user -> "INVITED".equals(user.getAccountStatus())).orElse(null);
    // A typed phone number is not proof of ownership. Do not attach an
    // existing invitation and its private relationships to an unverified caller.
    boolean verified=verification.verify(phoneNumber,request.getVerificationCode());
    if (invitedUser != null && !verified) {
      throw new ResponseStatusException(HttpStatus.CONFLICT,
          "This number has an invitation. Verified invitation claiming is not available yet; contact support.");
    }
    if (email != null && userRepository.findByEmail(email)
        .filter(user -> invitedUser == null || !user.getId().equals(invitedUser.getId())).isPresent()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already in use");
    }
    if (invitedUser == null && userRepository.existsByPhoneNumber(phoneNumber)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "This mobile number already belongs to an existing user. Search for them and add only the relationship.");
    }

    UserEntity entity = invitedUser == null ? new UserEntity() : invitedUser;
    entity.setUsername(username);
    entity.setEmail(email);
    entity.setPhoneNumber(phoneNumber);
    entity.setPhoneVerified(verified);
    entity.setPasswordHash(passwordEncoder.encode(password));
    entity.setFirstName(optionalText(request.getFirstName()));
    entity.setSurname(optionalText(request.getSurname()));
    entity.setLocation(optionalText(request.getLocation()));
    entity.setMotherTongue(request.getMotherTongue());
    entity.setAccountStatus("ACTIVE");
    if(invitedUser!=null)entity.setClaimStatus("CLAIMED");
    return toDto(userRepository.save(entity));
  }

  @org.springframework.transaction.annotation.Transactional
  public UserDto updateUser(Long id, CreateUserRequest request) {
    UserEntity entity = userRepository.lockForTreeEdit(id).orElseThrow(() -> new IllegalArgumentException("User not found"));
    String username = requireValue(request.getUsername(), "Username");
    String email = optionalEmail(request.getEmail());
    String phoneNumber = normalizePhoneNumber(request.getPhoneNumber());

    if (!entity.getUsername().equals(username) && userRepository.existsByUsername(username)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Username is already in use");
    }
    if (email != null && !email.equals(entity.getEmail()) && userRepository.existsByEmail(email)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already in use");
    }
    if (!java.util.Objects.equals(entity.getPhoneNumber(),phoneNumber) && userRepository.existsByPhoneNumber(phoneNumber)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "This mobile number already belongs to an existing user. Search for them and add only the relationship.");
    }

    entity.setUsername(username);
    if(!java.util.Objects.equals(email,entity.getEmail())||!java.util.Objects.equals(phoneNumber,entity.getPhoneNumber()))sessions.deleteByUserIdAndTokenType(id,"refresh");
    if(!java.util.Objects.equals(email,entity.getEmail()))entity.setEmailVerified(false);
    if(!java.util.Objects.equals(phoneNumber,entity.getPhoneNumber()))entity.setPhoneVerified(false);
    entity.setEmail(email);
    entity.setPhoneNumber(phoneNumber);
    entity.setFirstName(optionalText(request.getFirstName()));
    entity.setSurname(optionalText(request.getSurname()));
    entity.setLocation(optionalText(request.getLocation()));
    if (request.getPassword() != null && !request.getPassword().isBlank()) {
      entity.setPasswordHash(passwordEncoder.encode(validatePassword(request.getPassword())));
    }
    return toDto(userRepository.save(entity));
  }

  public void deleteUser(Long id) {
    userRepository.deleteById(id);
  }

  private UserDto toDto(UserEntity entity) {
    UserDto dto = new UserDto();
    dto.setId(entity.getId());
    dto.setUsername(entity.getUsername());
    dto.setEmail(entity.getEmail());
    dto.setPhoneNumber(entity.getPhoneNumber());
    dto.setRole(entity.getRole());
    dto.setFirstName(entity.getFirstName());
    dto.setSurname(entity.getSurname());
    dto.setLocation(entity.getLocation());
    return dto;
  }

  private String requireValue(String value, String fieldName) {
    if (value == null || value.isBlank()) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, fieldName + " is required");
    }
    return value.trim();
  }

  private String optionalEmail(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }
    return value.trim().toLowerCase();
  }

  private String optionalText(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }

  private String normalizePhoneNumber(String value) {
    String phoneNumber = requireValue(value, "Phone number").replaceAll("[\\s()-]", "");
    if (!phoneNumber.matches("\\+?[0-9]{7,15}")) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Phone number must contain 7 to 15 digits");
    }
    return phoneNumber;
  }

  private String validatePassword(String value) {
    String password = requireValue(value, "Password");
    if (password.length() < 8 || password.length() > 128
        || !password.matches(".*[A-Za-z].*") || !password.matches(".*[0-9].*")) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
          "Password must be 8 to 128 characters and contain both letters and numbers");
    }
    return password;
  }
}
