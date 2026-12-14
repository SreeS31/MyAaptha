import 'package:myaaptha_mobile/core/config/app_config.dart';
import 'package:myaaptha_mobile/core/network/api_client.dart';
import 'package:myaaptha_mobile/features/auth/models/auth_models.dart';
import 'package:flutter/foundation.dart';

class PhoneVerificationPolicy {
  const PhoneVerificationPolicy({required this.required,required this.configured,this.verificationUri,this.verifiedAccessEnabled=false});
  final bool required,configured;
  final bool verifiedAccessEnabled;
  final Uri? verificationUri;
}

class AuthApi {
  AuthApi({ApiClient? apiClient})
      : _apiClient = apiClient ?? ApiClient(baseUrl: AppConfig.apiBaseUrl);

  final ApiClient _apiClient;
  Future<Map<String,dynamic>> otpPolicy() async {
    final response=await _apiClient.get('/api/auth/otp/policy');
    if(!response.isSuccess)throw AuthApiException(_message(response,'Could not load verification options'));
    return Map<String,dynamic>.from(response.decodeJson() as Map);
  }
  Future<String> startOtp(String channel,String purpose,String destination) async {
    final response=await _apiClient.post(purpose=='VERIFY'?'/api/account/contact-verification/start':'/api/auth/otp/start',{'channel':channel,if(purpose!='VERIFY')'purpose':purpose,if(purpose!='VERIFY')'destination':destination.trim()});
    if(!response.isSuccess)throw AuthApiException(_message(response,'Could not send code'));
    return (response.decodeJson() as Map)['challengeId'] as String;
  }
  Future<Map<String,dynamic>> resolveRegistration(String challengeId,String code) async {
    final response=await _apiClient.post('/api/auth/otp/registration-route',{'challengeId':challengeId,'code':code});
    if(!response.isSuccess)throw AuthApiException(_message(response,'Could not verify contact'));
    return Map<String,dynamic>.from(response.decodeJson() as Map);
  }
  Future<void> completeRegistration(String ticket,String username,String password,String name,{String? motherTongue}) async {
    final response=await _apiClient.post('/api/auth/otp/registration-setup',{'setupTicket':ticket,'username':username,'password':password,'name':name,if(motherTongue!=null)'motherTongue':motherTongue});
    if(!response.isSuccess)throw AuthApiException(_message(response,'Could not create account'));
  }
  Future<AuthTokenBundle?> finishOtp(String purpose,Map<String,dynamic> body) async {
    final path=purpose=='VERIFY'?'/api/account/contact-verification/complete':'/api/auth/otp/${purpose=='REGISTER'?'register':purpose=='RECOVER'?'recover':'login'}';
    final response=await _apiClient.post(path,body);
    if(!response.isSuccess)throw AuthApiException(_message(response,'Verification failed'));
    return purpose=='LOGIN'?AuthTokenBundle.fromJson(Map<String,dynamic>.from(response.decodeJson() as Map)):null;
  }
  Future<bool> emailInvitationConfigured() async {
    final response=await _apiClient.get('/api/auth/email-invitation/policy');
    if(!response.isSuccess)throw AuthApiException(_message(response,'Could not check email activation'));
    final data=response.decodeJson();
    return data is Map && data['configured']==true;
  }
  Future<void> startEmailInvitation(String email) async {
    final response=await _apiClient.post('/api/auth/email-invitation/start',{'email':email.trim()});
    if(!response.isSuccess)throw AuthApiException(_message(response,'Could not send email code'));
  }
  Future<void> claimEmailInvitation(String email,String code,String username,String password) async {
    final response=await _apiClient.post('/api/auth/email-invitation/claim',{'email':email.trim(),'code':code.trim(),'username':username.trim(),'password':password});
    if(!response.isSuccess)throw AuthApiException(_message(response,'Could not activate invitation'));
  }
  Future<PhoneVerificationPolicy> securityPolicy() async {
    final response=await _apiClient.get('/api/auth/security-policy');
    if(!response.isSuccess)throw AuthApiException(_message(response,'Could not load account security policy'));
    final data=response.decodeJson();
    if(data is! Map || data['phoneVerificationRequired'] is! bool)throw const AuthApiException('Invalid account security policy');
    final configured=data['phoneVerificationConfigured']==true;
    Uri? uri;
    if(configured){
      uri=Uri.tryParse(data['phoneVerificationUrl']?.toString()??'');
      if(uri==null||uri.host.isEmpty||uri.userInfo.isNotEmpty||uri.path!='/verify-phone'||uri.hasQuery||uri.hasFragment||
        !(uri.scheme=='https'||!kReleaseMode&&uri.scheme=='http'&&{'localhost','127.0.0.1','10.0.2.2'}.contains(uri.host))){throw const AuthApiException('Invalid verification address');}
      final api=Uri.parse(_apiClient.baseUrl);
      if(!kReleaseMode&&{'localhost','127.0.0.1'}.contains(uri.host)&&api.host=='10.0.2.2')uri=uri.replace(host:api.host);
    }
    return PhoneVerificationPolicy(required:data['phoneVerificationRequired'] as bool,configured:configured,verificationUri:uri,verifiedAccessEnabled:data['verifiedAccessEnabled']==true);
  }
  Future<void> resetPassword(String phone,String code,String password) async {
    final response=await _apiClient.post('/api/auth/reset-password',{'phoneNumber':phone.trim(),'verificationCode':code.trim(),'password':password});
    if(!response.isSuccess)throw AuthApiException(_message(response,'Account recovery failed'));
  }

  Future<AuthHealth> checkHealth() async {
    final response = await _apiClient.get(AppConfig.authHealthPath);
    if (!response.isSuccess) {
      throw AuthApiException(
        'Auth health check failed with status ${response.statusCode}',
      );
    }

    return AuthHealth(status: response.body.trim());
  }

  Future<AuthTokenBundle> login(LoginRequest request) async {
    final response =
        await _apiClient.post(AppConfig.authLoginPath, request.toJson());
    if (!response.isSuccess) {
      throw AuthApiException(_message(response, 'Login failed'));
    }

    final data = response.decodeJson();
    if (data is! Map<String, dynamic>) {
      throw const AuthApiException('Invalid login response payload');
    }

    return AuthTokenBundle.fromJson(data);
  }

  String _message(ApiResponse response, String fallback) {
    try {
      final body = response.decodeJson();
      if (body is Map && body['message'] != null) return body['message'].toString();
    } catch (_) {}
    return '$fallback with status ${response.statusCode}';
  }

  Future<AuthTokenBundle> refresh(RefreshRequest request) async {
    final response =
        await _apiClient.post(AppConfig.authRefreshPath, request.toJson());
    if (!response.isSuccess) {
      throw AuthApiException(
        'Refresh failed with status ${response.statusCode}',
      );
    }

    final data = response.decodeJson();
    if (data is! Map<String, dynamic>) {
      throw const AuthApiException('Invalid refresh response payload');
    }

    return AuthTokenBundle.fromJson(data);
  }

  Future<void> logout(RefreshRequest request) async {
    final response =
        await _apiClient.post(AppConfig.authLogoutPath, request.toJson());
    if (!response.isSuccess) {
      throw AuthApiException(
        'Logout failed with status ${response.statusCode}',
      );
    }
  }

  Future<void> revoke(RefreshRequest request) async {
    final response =
        await _apiClient.post(AppConfig.authRevokePath, request.toJson());
    if (!response.isSuccess) {
      throw AuthApiException(
        'Revoke failed with status ${response.statusCode}',
      );
    }
  }

  Future<DashboardSummary> fetchDashboardSummary(String accessToken) async {
    final response = await _apiClient.get(
      AppConfig.dashboardSummaryPath,
      bearerToken: accessToken,
    );
    if (!response.isSuccess) {
      throw AuthApiException(
        'Dashboard summary failed with status ${response.statusCode}',
      );
    }

    final data = response.decodeJson();
    if (data is! Map<String, dynamic>) {
      throw const AuthApiException('Invalid dashboard summary payload');
    }

    return DashboardSummary.fromJson(data);
  }

  Future<RegisterUserResult> registerUser(RegisterUserRequest request) async {
    final response =
        await _apiClient.post(AppConfig.usersPath, request.toJson());

    if (!response.isSuccess) {
      throw AuthApiException(
        _message(response,'Account creation failed'),
      );
    }

    final data = response.decodeJson();
    if (data is! Map<String, dynamic>) {
      throw const AuthApiException('Invalid registration response payload');
    }

    return RegisterUserResult.fromJson(data);
  }
}

class AuthApiException implements Exception {
  const AuthApiException(this.message);

  final String message;

  @override
  String toString() => 'AuthApiException: $message';
}
