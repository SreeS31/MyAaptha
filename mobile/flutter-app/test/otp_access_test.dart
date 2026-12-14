import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/features/auth/data/auth_api.dart';
import 'package:myaaptha_mobile/features/auth/models/auth_models.dart';
import 'package:myaaptha_mobile/features/auth/presentation/otp_access_screen.dart';

class CodeApi extends AuthApi {
 bool enabled=true,fail=false;List<String>? started;Map<String,dynamic>? submitted;
 @override Future<Map<String,dynamic>> otpPolicy()async=>{'enabled':enabled,'email':true,'sms':true,'smsPurposes':['REGISTER','LOGIN','RECOVER','VERIFY']};
 @override Future<String> startOtp(String channel,String purpose,String destination)async{started=[channel,purpose,destination];return '11111111-1111-1111-1111-111111111111';}
 @override Future<Map<String,dynamic>> resolveRegistration(String challenge,String code)async=>{'action':'SETUP','setupTicket':'22222222-2222-2222-2222-222222222222','savedConnection':true};
 @override Future<void> completeRegistration(String ticket,String username,String password,String name,{String? motherTongue})async{submitted={'setupTicket':ticket,'username':username,'motherTongue':motherTongue};}
 @override Future<AuthTokenBundle?> finishOtp(String purpose,Map<String,dynamic> body)async{if(fail){throw const AuthApiException('Invalid code');}submitted=body;return null;}
}
void main(){
 testWidgets('register flow preserves purpose and clears credential fields after completion',(tester)async{
  tester.view.physicalSize=const Size(800,1600);tester.view.devicePixelRatio=1;addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
  final api=CodeApi();await tester.pumpWidget(MaterialApp(home:OtpAccessScreen(api:api,initialPurpose:'REGISTER')));await tester.pumpAndSettle();
  await tester.enterText(find.widgetWithText(TextFormField,'Email address'),'member@example.test');await tester.tap(find.text('Send verification code'));await tester.pumpAndSettle();expect(api.started,['EMAIL','REGISTER','member@example.test']);
  await tester.enterText(find.widgetWithText(TextFormField,'Verification code'),'123456');expect(find.widgetWithText(TextFormField,'Username'),findsNothing);await tester.tap(find.text('Verify and continue'));await tester.pumpAndSettle();expect(find.textContaining('have not joined'),findsOneWidget);await tester.enterText(find.widgetWithText(TextFormField,'Username'),'member_user');await tester.enterText(find.widgetWithText(TextFormField,'New password'),'ChosenSecret123');await tester.ensureVisible(find.text('Verify and continue'));await tester.tap(find.text('Verify and continue'));await tester.pumpAndSettle();expect(api.submitted?['username'],'member_user');expect(find.textContaining('Account ready'),findsOneWidget);expect(find.byType(TextFormField),findsNothing);
 });
 testWidgets('own contact verification hides recipient entry and reports failures',(tester)async{
  final api=CodeApi()..fail=true;await tester.pumpWidget(MaterialApp(home:OtpAccessScreen(api:api,own:true)));await tester.pumpAndSettle();expect(find.byType(TextFormField),findsNothing);await tester.tap(find.text('Send verification code'));await tester.pumpAndSettle();expect(api.started,['EMAIL','VERIFY','']);await tester.enterText(find.widgetWithText(TextFormField,'Verification code'),'123456');await tester.ensureVisible(find.text('Verify and continue'));await tester.tap(find.text('Verify and continue'));await tester.pumpAndSettle();expect(find.textContaining('Invalid code'),findsOneWidget);
 });
 testWidgets('unconfigured service never enables sending',(tester)async{
  await tester.pumpWidget(MaterialApp(home:OtpAccessScreen(api:CodeApi()..enabled=false)));await tester.pumpAndSettle();expect(tester.widget<FilledButton>(find.widgetWithText(FilledButton,'Send verification code')).onPressed,isNull);
 });
}
