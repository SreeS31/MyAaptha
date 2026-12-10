import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/features/auth/data/auth_api.dart';
import 'package:myaaptha_mobile/features/auth/presentation/email_invitation_screen.dart';

class InvitationApi extends AuthApi {
  bool configured=true,fail=false;
  String? requested;
  List<String>? claimed;
  @override Future<bool> emailInvitationConfigured()async=>configured;
  @override Future<void> startEmailInvitation(String email)async{requested=email;}
  @override Future<void> claimEmailInvitation(String email,String code,String username,String password)async{
    if(fail)throw const AuthApiException('The code is invalid or expired');
    claimed=[email,code,username,password];
  }
}
void main(){
  testWidgets('an unavailable sender disables code delivery',(tester)async{
    await tester.pumpWidget(MaterialApp(home:EmailInvitationScreen(api:InvitationApi()..configured=false)));await tester.pumpAndSettle();
    expect(tester.widget<FilledButton>(find.widgetWithText(FilledButton,'Send email code')).onPressed,isNull);
    expect(find.textContaining('awaiting email service setup'),findsOneWidget);
  });
  testWidgets('activation validates code, preserves errors, and clears credentials after success',(tester)async{
    tester.view.physicalSize=const Size(800,1400);tester.view.devicePixelRatio=1;
    addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
    final api=InvitationApi()..fail=true;
    await tester.pumpWidget(MaterialApp(home:EmailInvitationScreen(api:api)));await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextFormField,'Email address'),'invited@example.test');await tester.tap(find.text('Send email code'));await tester.pumpAndSettle();
    expect(api.requested,'invited@example.test');
    await tester.enterText(find.widgetWithText(TextFormField,'Email code'),'123456');
    await tester.enterText(find.widgetWithText(TextFormField,'Choose a username'),'invited_user');
    await tester.enterText(find.widgetWithText(TextFormField,'Choose a password'),'ChosenSecret123');
    await tester.ensureVisible(find.text('Activate account'));await tester.tap(find.text('Activate account'));await tester.pumpAndSettle();
    expect(find.textContaining('invalid or expired'),findsOneWidget);
    api.fail=false;await tester.tap(find.text('Activate account'));await tester.pumpAndSettle();
    expect(api.claimed,['invited@example.test','123456','invited_user','ChosenSecret123']);
    expect(find.textContaining('Your account is ready'),findsOneWidget);expect(find.byType(TextFormField),findsNothing);
  });
}
