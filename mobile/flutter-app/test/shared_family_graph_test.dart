import 'package:flutter/material.dart';
import 'package:myaaptha_mobile/core/network/myaaptha_api.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/features/shell/presentation/shared_relationship_trees_screen.dart';

class _SearchApi implements MyAapthaApi {
  int reads = 0;
  @override
  Future<List<Map<String, dynamic>>> sharedSearchMetadata(int owner) async {
    if (++reads == 1) throw Exception('Temporary failure');
    return [{'id': 88, 'occupation': 'Engineer', 'location': 'Hyderabad', 'dateOfBirth': null}];
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  testWidgets('pending member selection centers the shared tree on that person',
      (tester) async {
    final api = _SearchApi();
    int? memoryId;
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: ListView(children: [
      SharedFamilyGraph(api: api, viewerId: 88,
          onMemory: (id, name) => memoryId = id, tree: const {
        'canAddRelationships': true,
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
    expect(find.text('Tree owner'), findsOneWidget);
    await tester.tap(find.text('Owner'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('+ Memory'));
    await tester.tap(find.text('+ Memory'));
    await tester.pumpAndSettle();
    expect(memoryId, 5);
    await tester.tap(find.text('Retry loading search details'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'profession:engineer location:hyderabad');
    await tester.pumpAndSettle();
    expect(find.text('1 matches - Next match'), findsOneWidget);
    await tester.tap(find.text('Missing birth dates (1)'));
    await tester.pumpAndSettle();
    expect(find.byIcon(Icons.help_outline), findsOneWidget);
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
