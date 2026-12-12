import 'dart:convert';
import 'dart:io';
import 'package:myaaptha_mobile/core/models/form_options.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/features/shell/presentation/structured_profile_field.dart';

void main() {
  test('native catalogue matches the shared options asset', () {
    expect(formChoiceOptions,
        jsonDecode(File('assets/form-options.json').readAsStringSync()));
  });
  testWidgets(
      'gender dropdown changes value and unlisted locations remain editable on a narrow phone',
      (tester) async {
    final gender = TextEditingController(text: 'Legacy saved value'),
        location = TextEditingController(text: 'Unlisted village');
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: SizedBox(
                width: 320,
                child: Column(children: [
                  StructuredProfileField(
                      field: 'gender', label: 'Gender', controller: gender),
                  StructuredProfileField(
                      field: 'location',
                      label: 'Location',
                      controller: location)
                ])))));
    await tester.pumpAndSettle();
    expect(find.text('Legacy saved value'), findsOneWidget);
    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Female').last);
    await tester.pumpAndSettle();
    expect(gender.text, 'Female');
    await tester.enterText(
        find.descendant(
            of: find.byType(DropdownMenu<String>),
            matching: find.byType(TextField)),
        'Another unlisted village');
    await tester.pumpAndSettle();
    expect(location.text, 'Another unlisted village');
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    gender.dispose();
    location.dispose();
  });
}
