import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/features/shell/presentation/shared_tree_relationship_form.dart';
import 'package:myaaptha_mobile/features/shell/presentation/iso_date_field.dart';

final tree = <String, dynamic>{
  'owner': {'id': 5, 'displayName': 'Owner'},
  'nodes': [
    {
      'person': {'id': 88, 'displayName': 'Sreelatha'}
    },
    {
      'person': {'id': 89, 'displayName': 'Other spouse'}
    }
  ],
  'edges': [],
  'parentOptions': {
    '5': [88, 89],
    '88': [5],
    '89': [5]
  }
};
Finder labelled(String label) => find.byWidgetPredicate(
    (w) => w is InputDecorator && w.decoration.labelText == label);
Future<void> choose(WidgetTester tester, String label, String value) async {
  await tester.ensureVisible(labelled(label));
  await tester.tap(labelled(label));
  await tester.pumpAndSettle();
  await tester.tap(find.text(value).last);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('an account can be linked without retaining contact details', (tester) async {
    Map<String, dynamic>? saved;
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: Builder(
      builder: (context) => TextButton(
        onPressed: () => showDialog<void>(context: context,
          builder: (_) => SharedTreeRelationshipForm(tree: tree, viewerId: 88,
            onSave: (body) async { saved = body; })),
        child: const Text('Open')),
    ))));
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    await choose(tester, 'Relationship', 'Mother');
    await tester.enterText(find.byType(TextFormField).first, 'Mother name');
    await tester.enterText(find.byType(TextFormField).last, 'parent@example.test');
    expect(find.text('Private - only me'), findsOneWidget);
    await choose(tester, 'Phone and email', 'Matching and invitation only');
    await tester.tap(find.widgetWithText(FilledButton, 'Add relationship'));
    await tester.pumpAndSettle();
    expect(saved?['invitationOnly'], true);
    expect(saved?['email'], 'parent@example.test');
  });
  testWidgets(
      'API parent options include inferred partners without explicit spouse edges',
      (tester) async {
    Map<String, dynamic>? saved;
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: Builder(
                builder: (context) => TextButton(
                    onPressed: () => showDialog<void>(
                        context: context,
                        builder: (_) => SharedTreeRelationshipForm(
                            tree: tree,
                            viewerId: 5,
                            onSave: (body) async {
                              saved = body;
                            })),
                    child: const Text('Open'))))));
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    await choose(tester, 'Relationship', 'Son');
    await tester.enterText(find.byType(TextFormField).first, 'Child name');
    await choose(tester, 'Person type', 'Managed person');
    final unknown =
        find.widgetWithText(CheckboxListTile, 'Other parent not known');
    await tester.ensureVisible(unknown);
    await tester.tap(unknown);
    await tester.pumpAndSettle();
    expect(labelled('Other parent'), findsNothing);
    await tester.tap(unknown);
    await tester.pumpAndSettle();
    await choose(tester, 'Other parent', 'Sreelatha');
    await tester.tap(find.widgetWithText(FilledButton, 'Add relationship'));
    await tester.pumpAndSettle();
    expect(saved?['coParentUserId'], 88);
    expect(saved?['otherParentUnknown'], false);
    expect(tester.takeException(), isNull);
  });
  testWidgets(
      'connected member keeps form after retry and submits the selected anchor',
      (tester) async {
    tester.view.physicalSize = const Size(320, 900);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    Map<String, dynamic>? saved;
    int attempts = 0;
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: Builder(
                builder: (context) => TextButton(
                    onPressed: () => showDialog<void>(
                        context: context,
                        builder: (_) => SharedTreeRelationshipForm(
                            tree: tree,
                            viewerId: 88,
                            onSave: (body) async {
                              attempts++;
                              if (attempts == 1) {
                                throw Exception('Please retry');
                              }
                              saved = body;
                            })),
                    child: const Text('Open'))))));
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    await choose(tester, 'Relationship', 'Mother');
    await tester.enterText(find.byType(TextFormField).first, 'Mother name');
    await choose(tester, 'Person type', 'Managed person');
    await tester.tap(find.widgetWithText(FilledButton, 'Add relationship'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Please retry'), findsOneWidget);
    expect(find.text('Mother name'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Add relationship'));
    await tester.pumpAndSettle();
    expect(saved?['relativeToUserId'], 88);
    expect(saved?['type'], 'Mother');
    expect(saved?['identityType'], 'MANAGED');
    expect(saved?.containsKey('coParentUserId'), false);
    expect(tester.takeException(), isNull);
  });
  testWidgets(
      'native profile date display preserves ISO editing value and clears correctly',
      (tester) async {
    final model = TextEditingController(text: '1983-10-31');
    addTearDown(model.dispose);
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: IsoDateField(controller: model, label: 'Date of birth'))));
    expect(find.text('31-10-1983'), findsOneWidget);
    expect(model.text, '1983-10-31');
    await tester.tap(find.byTooltip('Clear date of birth'));
    await tester.pump();
    expect(model.text, '');
    expect(find.text('31-10-1983'), findsNothing);
  });
}
