import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/features/shell/presentation/pending_tree_members.dart';

void main() {
  test('only pending unmanaged accounts qualify', () {
    expect(isPendingMember('INVITED', 'ACCOUNT'), isTrue);
    expect(isPendingMember('INVITED', 'MANAGED'), isFalse);
    expect(isPendingMember('ACTIVE', 'ACCOUNT'), isFalse);
    expect(isPendingMember('MANAGED', null), isFalse);
  });

  testWidgets(
      'same names retain distinct relationships and reveal the selected ID',
      (tester) async {
    int? focused;
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: PendingTreeMembers(
      members: const [
        (id: 1, name: 'Alex', relation: 'Brother'),
        (id: 2, name: 'Alex', relation: 'Cousin'),
        (id: 2, name: 'Alex', relation: 'Cousin'),
      ],
      reveal: (id) => focused = id,
    ))));
    await tester.tap(find.text('Not joined yet (2)'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), ' COUS ');
    await tester.pumpAndSettle();
    expect(find.text('Brother'), findsNothing);
    await tester.tap(find.text('Cousin'));
    await tester.pumpAndSettle();
    expect(focused, 2);
  });
}
