import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/features/shell/presentation/shared_relationship_trees_screen.dart';

void main() {
  testWidgets('pending member selection centers the shared tree on that person',
      (tester) async {
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: ListView(children: const [
      SharedFamilyGraph(tree: {
        'owner': {'id': 5, 'displayName': 'Owner', 'accountStatus': 'ACTIVE'},
        'nodes': [
          {
            'relationshipId': 1,
            'person': {
              'id': 88,
              'displayName': 'Alex',
              'accountStatus': 'INVITED',
              'identityType': 'ACCOUNT'
            },
            'relationship': 'Wife',
            'visibilityScope': 'FRIENDS',
            'anchorVisible': true,
            'anchorId': 5,
            'coParentId': null
          }
        ]
      })
    ]))));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Not joined yet (1)'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(ListTile, 'Alex'));
    await tester.pumpAndSettle();
    final center = tester.getCenter(find.byType(InteractiveViewer));
    final card = tester.getCenter(find.widgetWithText(Card, 'Alex'));
    expect((center - card).distance, lessThan(2));
  });

  testWidgets(
      'mobile family zoom controls and compact long names do not overflow',
      (tester) async {
    tester.view.physicalSize = const Size(800, 1400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final owner = {
      'id': 5,
      'displayName': 'A long owner family name in two lines',
      'accountStatus': 'ACTIVE',
      'gender': 'MALE'
    };
    final wife = {
      'id': 88,
      'displayName': 'Sreelatha with a longer family name',
      'accountStatus': 'ACTIVE',
      'gender': 'FEMALE'
    };
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: ListView(children: [
      SharedFamilyGraph(tree: {
        'owner': owner,
        'nodes': [
          {
            'relationshipId': 1,
            'person': wife,
            'relationship': 'Wife',
            'visibilityScope': 'FRIENDS',
            'anchorVisible': true,
            'anchorId': 5,
            'coParentId': null
          }
        ]
      })
    ]))));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await tester.tap(find.widgetWithText(TextButton, '100%'));
    await tester.pumpAndSettle();
    expect(find.text('100%'), findsNWidgets(2));
    await tester.tap(find.byTooltip('Zoom in'));
    await tester.pumpAndSettle();
    expect(find.text('120%'), findsOneWidget);
    await tester.tap(find.byTooltip('Zoom out'));
    await tester.pumpAndSettle();
    expect(find.text('100%'), findsNWidgets(2));
    await tester.tap(find.widgetWithText(ChoiceChip, 'Compact'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
