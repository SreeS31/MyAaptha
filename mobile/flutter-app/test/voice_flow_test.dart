import 'package:myaaptha_mobile/features/shell/presentation/voice_agenda.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/features/shell/presentation/voice_flow.dart';
import 'package:myaaptha_mobile/features/shell/presentation/voice_language.dart';

void main() {
  test(
      'weekly agenda uses occurrence dates and excludes invitations and private fields',
      () {
    final week = VoiceWeek(DateTime(2026, 12, 29, 23));
    expect(week.from, '2026-12-29');
    expect(week.to, '2027-01-04');
    Map<String, dynamic> event(String name, String time, bool owner) => {
          'canEdit': owner,
          'dates': ['2027-01-01', '2027-01-05', '2027-01-01'],
          'data': {
            'title': name,
            'date': '1995-01-01',
            'details': 'secret',
            'location': 'secret',
            'time': time,
            'zone': 'Asia/Kolkata'
          }
        };
    expect(
        week.summary([
          event('Visit', '18:30:00', true),
          event('Invite', '10:00', false),
          event('Call', '08:05', true)
        ], VoiceLanguage.english),
        '01-01-2027, 08:05 Asia/Kolkata, Call. 01-01-2027, 18:30 Asia/Kolkata, Visit.');
    final many = List.generate(6, (i) => event('Event$i', '0$i:00', true));
    expect(week.summary(many, VoiceLanguage.english),
        endsWith('Event4. Open calendar for more.'));
    expect(
        week.summary([], VoiceLanguage.english), contains('No saved events'));
  });
  for (final lang in VoiceLanguage.values) {
    test('read agenda is terminal in ${lang.name}', () {
      final flow = VoiceFlow(lang);
      expect(flow.hear(lang.phrase('read my agenda')), VoiceAction.agenda);
      expect(flow.hear(lang.phrase('confirm')), VoiceAction.cancel);
      expect(VoiceFlow(lang).hear(lang.phrase('read my calendar')),
          VoiceAction.agenda);
    });
  }
  for (final lang in VoiceLanguage.values) {
    test('anniversaries in ${lang.name} are read only and bounded', () {
      final flow = VoiceFlow(lang);
      expect(flow.hear(lang.phrase('upcoming anniversaries')),
          VoiceAction.anniversaries);
      expect(flow.hear(lang.phrase('confirm')), VoiceAction.cancel);
      final rows = List.generate(
          6,
          (i) =>
              {'name': 'Person$i', 'date': '2027-01-02', 'notes': 'private'});
      final summary = lang.calendarSummary(rows, anniversaries: true);
      expect(summary, contains(lang.phrase('upcoming anniversaries')));
      expect(summary, contains('Person4, 02-01-2027'));
      expect(summary, isNot(contains('Person5')));
      expect(summary, isNot(contains('private')));
      expect(lang.calendarSummary([], anniversaries: true),
          isNot(lang.calendarSummary([], anniversaries: false)));
    });
  }
  test(
      'partial names never authorize a memory lookup and duplicates fail closed',
      () {
    const people = {1: 'Ravi Rao', 2: 'Ravi Das', 3: 'RAVI  RAO'};
    expect(matchingPeople(people, 'Ravi').id, isNull);
    expect(matchingPeople(people, 'ravi rao').duplicate, isTrue);
    expect(matchingPeople(people, 'Ravi Rao').id, isNull);
    expect(matchingPeople(people, ' ravi  das ').id, 2);
    expect(VoiceFlow().hear('find Ravi'), VoiceAction.find);
    final lookup = VoiceFlow();
    expect(lookup.hear('Hey MyAaptha, find memories about Ravi Rao'),
        VoiceAction.resolve);
    expect(lookup.name, 'Ravi Rao');
    expect(lookup.resolved(4), VoiceAction.ask);
  });
  test(
      'memory search prompts after resolving the person and reads at most three',
      () {
    final flow = VoiceFlow();
    expect(flow.hear('search memories for Ravi Rao'), VoiceAction.resolve);
    expect(flow.resolved(9), VoiceAction.ask);
    expect(flow.hear('Family trip'), VoiceAction.read);
    expect(
        matchingNotes([
          {'note': 'unrelated'},
          {'title': 'Family trip', 'note': 'Goa'},
          {'note': 'Family   trip'},
          {'note': 'FAMILY TRIP'},
          {'note': 'family trip four'}
        ], flow.keyword),
        ['Goa', 'Family   trip', 'FAMILY TRIP']);
    expect(flow.hear('confirm'), VoiceAction.cancel);
  });
  for (final lang in VoiceLanguage.values) {
    test('${lang.label} search can be cancelled before reading', () {
      final flow = VoiceFlow(lang);
      flow.hear(lang.phrase('search memories'));
      expect(flow.hear('Ravi'), VoiceAction.resolve);
      flow.resolved(8);
      expect(flow.hear(lang.phrase('cancel')), VoiceAction.cancel);
    });
  }
  test('Telugu role, correction and explicit approval', () {
    final flow = VoiceFlow(VoiceLanguage.telugu);
    flow.hear('బంధువును జోడించు');
    flow.hear('అమ్మ');
    expect(flow.relation, 'Mother');
    flow.hear('సీత');
    expect(flow.prompt, contains('సీత'));
    expect(flow.hear('సవరించు'), VoiceAction.ask);
    expect(flow.hear('నిర్ధారించు'), VoiceAction.ask);
    flow.hear('సీతా దేవి');
    expect(flow.name, 'సీతా దేవి');
    expect(flow.hear('నిర్ధారించు.'), VoiceAction.save);
  });
  test('Hindi memory retains dictated text and rejects ambiguous approval', () {
    final flow = VoiceFlow(VoiceLanguage.hindi);
    flow.hear('याद जोड़ो');
    expect(flow.hear('रवि'), VoiceAction.resolve);
    flow.resolved(5);
    flow.hear('सुंदर दिन।');
    expect(flow.hear('पुष्टि मत करो'), VoiceAction.ask);
    flow.hear('सुधारो');
    flow.hear('हमारा पहला सफर।');
    expect(flow.note, 'हमारा पहला सफर।');
    expect(flow.hear('पुष्टि करो।'), VoiceAction.save);
  });
  for (final language in VoiceLanguage.values) {
    test('${language.label} handles navigation, child recheck and cancel', () {
      final navigation = VoiceFlow(language);
      expect(navigation.hear(language.phrase('open calendar')),
          VoiceAction.navigate);
      expect(navigation.destination, 'calendar');
      final flow = VoiceFlow(language);
      for (final key in [
        'add a relation',
        'daughter',
        'Anu',
        'unknown',
        'correct',
        'Rani'
      ]) {
        flow.hear(language.phrase(key));
      }
      expect(flow.step, VoiceStep.parent);
      expect(flow.hear(language.phrase('confirm')), VoiceAction.ask);
      expect(flow.hear(language.phrase('cancel')), VoiceAction.cancel);
      expect(flow.hear(language.phrase('confirm')), VoiceAction.cancel);
    });
  }
  test('wake prefix, missing name, visibility and one explicit approval', () {
    final flow = VoiceFlow();
    expect(flow.hear('Hey MyAaptha, add my mother.'), VoiceAction.ask);
    expect(flow.step, VoiceStep.name);
    flow.hear('confirm');
    expect(flow.step, VoiceStep.name);
    flow.hear('Sita Rao');
    expect(flow.prompt, contains('Sita Rao'));
    expect(flow.prompt, contains('relatives'));
    expect(flow.hear('yes'), VoiceAction.ask);
    expect(flow.hear('do not confirm'), VoiceAction.ask);
    expect(flow.hear('Confirm.'), VoiceAction.save);
    expect(flow.hear('confirm'), VoiceAction.cancel);
  });
  test('child needs explicit other parent decision', () {
    final flow = VoiceFlow();
    flow.hear('add my son named Ravi');
    expect(flow.step, VoiceStep.parent);
    expect(flow.hear('confirm'), VoiceAction.ask);
    flow.hear('unknown');
    expect(flow.step, VoiceStep.review);
    expect(flow.hear('cancel'), VoiceAction.cancel);
    expect(flow.hear('confirm'), VoiceAction.cancel);
  });
  test('role and name are separate required fields', () {
    final flow = VoiceFlow();
    flow.hear('add a relation');
    flow.hear('delete everything');
    expect(flow.step, VoiceStep.relation);
    flow.hear('sister');
    flow.hear('Anu');
    expect(flow.relation, 'Sister');
    expect(flow.step, VoiceStep.review);
  });
  test('memory requires identity resolution and note before review', () {
    final flow = VoiceFlow();
    flow.hear('add a photo');
    expect(flow.hear('Ravi'), VoiceAction.resolve);
    expect(flow.resolved(4), VoiceAction.photo);
    expect(flow.hear('confirm'), VoiceAction.ask);
    flow.hear('Trip to Hyderabad.');
    expect(flow.note, 'Trip to Hyderabad.');
    expect(flow.prompt, contains('private'));
    expect(flow.hear('confirm'), VoiceAction.save);
  });
  test('read actions cannot write', () {
    final flow = VoiceFlow();
    flow.hear('read memories');
    expect(flow.hear('Sam'), VoiceAction.resolve);
    expect(flow.resolved(12), VoiceAction.read);
    expect(flow.hear('confirm'), VoiceAction.cancel);
    expect(VoiceFlow().hear('upcoming birthdays'), VoiceAction.birthdays);
    expect(VoiceFlow().hear('open calendar'), VoiceAction.navigate);
    expect(VoiceFlow().hear('send my photos'), VoiceAction.ask);
  });
}
