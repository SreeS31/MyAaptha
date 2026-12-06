import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/core/network/myaaptha_api.dart';
import 'package:myaaptha_mobile/features/auth/models/auth_models.dart';
import 'package:myaaptha_mobile/features/shell/presentation/calendar_screen.dart';

class CalendarApi extends MyAapthaApi {
  CalendarApi()
      : super(AuthTokenBundle(
            tokenType: 'Bearer',
            accessToken: 'test',
            refreshToken: 'test',
            expiresIn: 900));
  Map<String, dynamic>? saved;
  bool failSave = true;
  int invitations = 0, greetings = 0;
  String message = '';
  @override
  Future<List<Map<String, dynamic>>> calendarEvents(
          String from, String to) async =>
      saved == null
          ? []
          : [
              {
                'id': 'saved',
                'version': 0,
                'data': saved,
                'dates': [saved!['date']],
                'canEdit': true,
                'response': 'OWNER',
                'responses': <String, dynamic>{}
              }
            ];
  @override
  Future<List<Map<String, dynamic>>> calendarSuggestions(
          String from, String to) async =>
      [
        {
          'key': 'u2-birth',
          'kind': 'BIRTHDAY',
          'name': 'Anand',
          'date': calendarDate(DateTime.now()),
          'personId': 2,
          'message': 'Happy birthday, Anand!'
        }
      ];
  @override
  Future<Map<String, dynamic>> calendarOptions() async => {
        'people': [
          {'userId': 2, 'name': 'Anand'}
        ],
        'circles': []
      };
  @override
  Future<Map<String, dynamic>> saveCalendarEvent(Map<String, dynamic> data,
      {String? id, int version = 0}) async {
    if (failSave) throw StateError('Event changed on another device');
    saved = Map.of(data);
    return {'id': 'saved', 'version': 0, 'data': saved};
  }

  @override
  Future<Map<String, dynamic>> inviteCalendarEvent(
      String id, int version) async {
    invitations++;
    return {'sent': 1};
  }

  @override
  Future<Map<String, dynamic>> sendCalendarGreeting(
      Map<String, dynamic> suggestion, int recipient, String value) async {
    greetings++;
    message = value;
    return {'sent': true, 'alreadySent': false};
  }
}

void main() {
  testWidgets(
      'calendar keeps failed event edits and saving sends no invitations',
      (tester) async {
    final api = CalendarApi();
    await tester.pumpWidget(MaterialApp(home: CalendarScreen(api: api)));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Add event'));
    await tester.pumpAndSettle();
    await tester.enterText(
        find.widgetWithText(TextFormField, 'Event name'), 'Family catch-up');
    await tester.ensureVisible(find.text('Save event'));
    await tester.tap(find.text('Save event'));
    await tester.pumpAndSettle();
    expect(
        find.textContaining('Event changed on another device'), findsOneWidget);
    expect(find.text('Family catch-up'), findsOneWidget);
    api.failSave = false;
    await tester.ensureVisible(find.text('Save event'));
    await tester.tap(find.text('Save event'));
    await tester.pumpAndSettle();
    expect(api.saved?['title'], 'Family catch-up');
    expect(api.invitations, 0);
    expect(tester.takeException(), isNull);
  });
  testWidgets('greeting is a reviewed explicit direct-message action',
      (tester) async {
    final api = CalendarApi();
    await tester.pumpWidget(MaterialApp(home: CalendarScreen(api: api)));
    await tester.pumpAndSettle();
    expect(api.greetings, 0);
    await tester.scrollUntilVisible(find.text('Review greeting'), 250,
        scrollable: find.byType(Scrollable).first);
    await tester.ensureVisible(find.text('Review greeting'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Review greeting'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'A personal birthday wish.');
    expect(api.greetings, 0);
    await tester.ensureVisible(find.text('Send greeting'));
    await tester.tap(find.text('Send greeting'));
    await tester.pumpAndSettle();
    expect(api.message, 'A personal birthday wish.');
    expect(api.greetings, 1);
    expect(tester.takeException(), isNull);
  });
}
