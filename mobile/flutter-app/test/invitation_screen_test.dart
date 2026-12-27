import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/core/models/network_models.dart';
import 'package:myaaptha_mobile/core/network/myaaptha_api.dart';
import 'package:myaaptha_mobile/features/shell/presentation/invitation_screen.dart';

class _Api implements MyAapthaApi {
  bool joined = false;
  @override
  Future<Map<String, dynamic>> sessionProfile() async => {'id': 1};
  Map<String, dynamic> person(int id) => {
        'id': id,
        'displayName': 'Member $id',
        'accountStatus': id == 3
            ? 'MANAGED'
            : id == 2 && !joined
                ? 'INVITED'
                : 'ACTIVE'
      };
  @override
  Future<List<Relationship>> relationships() async => [
        Relationship.fromJson({'id': 5, 'type': 'Sister', 'person': person(2)})
      ];
  @override
  Future<List<CircleModel>> circles() async => [
        CircleModel.fromJson({
          'id': 6,
          'name': 'Home',
          'currentUserAdmin': true,
          'members': [
            for (int id = 1; id < 5; id++) {'person': person(id)}
          ]
        })
      ];
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  testWidgets('invitation list merges memberships and updates after joining',
      (tester) async {
    final api = _Api();
    await tester.pumpWidget(MaterialApp(
        home: InvitationScreen(api: api, contacts: () {}, trees: () {})));
    await tester.pumpAndSettle();
    expect(find.text('Pending (1)'), findsOneWidget);
    expect(find.text('Joined (1)'), findsOneWidget);
    expect(find.text('Sister / Home'), findsOneWidget);
    api.joined = true;
    await tester.tap(find.byTooltip('Refresh status'));
    await tester.pumpAndSettle();
    expect(find.text('Joined (2)'), findsOneWidget);
    expect(find.text('Member 3'), findsNothing);
  });
}
