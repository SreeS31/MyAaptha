import 'relationship_choices.dart';
import 'voice_language.dart';

enum VoiceStep {
  command,
  relation,
  name,
  parent,
  person,
  keyword,
  note,
  review,
  finished
}

enum VoiceAction {
  ask,
  cancel,
  resolve,
  find,
  photo,
  save,
  read,
  birthdays,
  anniversaries,
  agenda,
  navigate
}

class VoiceFlow {
  VoiceFlow([this.language = VoiceLanguage.english]) : prompt = language.intro;
  final VoiceLanguage language;
  VoiceStep step = VoiceStep.command;
  String relation = '', name = '', note = '', destination = '';
  bool wantsPhoto = false, reading = false;
  bool finding = false, searching = false;
  String keyword = '';
  int? personId;
  String prompt;

  VoiceAction ask(VoiceStep next, String question) {
    step = next;
    prompt = question;
    return VoiceAction.ask;
  }

  VoiceAction review() {
    final role = language.phrase(relation.toLowerCase());
    final parent = step == VoiceStep.parent
        ? language.pick(
            ', other parent unknown',
            ' ఇతర తల్లిదండ్రుల వివరాలు తెలియవు.',
            ' दूसरे अभिभावक की जानकारी नहीं है।')
        : '';
    final photo = wantsPhoto
        ? language.pick(' with the selected photo', ' ఎంచుకున్న ఫోటోతో',
            ' चुनी गई फोटो के साथ')
        : '';
    final summary = relation.isNotEmpty
        ? language.pick(
            'Add $name as your $relation with relatives visibility$parent?',
            '$name మీ $role. బంధువులకు కనిపించేలా జోడించాలా? $parent',
            '$name को अपने परिवार में $role के रूप में जोड़ें? रिश्तेदार देख सकेंगे। $parent')
        : language.pick(
            'Save this private memory for $name$photo? $note.',
            '$name కోసం$photo ఈ జ్ఞాపకాన్ని వ్యక్తిగతంగా భద్రపరచాలా? $note.',
            '$name के लिए$photo यह निजी याद सहेजें? $note।');
    return ask(VoiceStep.review, '$summary ${language.controls}');
  }

  VoiceAction hear(String raw) {
    final text = raw.trim().replaceFirst(RegExp(r'[.?!।]+$'), '').trim();
    final word =
        language.normalize(text.toLowerCase().replaceAll(RegExp(r'\s+'), ' '));
    if (step == VoiceStep.finished) return VoiceAction.cancel;
    if (['cancel', 'stop', 'never mind', 'no'].contains(word)) {
      step = VoiceStep.finished;
      return VoiceAction.cancel;
    }
    if (word.isEmpty || word == 'repeat') return VoiceAction.ask;
    switch (step) {
      case VoiceStep.command:
        final command =
            word.replaceFirst(RegExp(r'^hey[,]? my\s*aaptha[,]?\s*'), '');
        if (['read my agenda', 'my agenda', 'read my calendar', 'my week']
            .contains(command)) {
          step = VoiceStep.finished;
          return VoiceAction.agenda;
        }
        if (command == 'find a person' ||
            command == 'find person' ||
            command == 'search memories' ||
            command == 'find memories') {
          finding = command.endsWith('person');
          searching = !finding;
          reading = searching;
          return ask(
              VoiceStep.person,
              finding
                  ? language.pick(
                      'Say all or part of a name in your tree.',
                      'పేరులో కొంత భాగం లేదా పూర్తి పేరు చెప్పండి.',
                      'पूरा नाम या उसका कोई हिस्सा बताइए।')
                  : language.pick(
                      'Whose memories? Say their full name.',
                      'ఎవరి జ్ఞాపకాలు? పూర్తి పేరు చెప్పండి.',
                      'किसकी यादें? पूरा नाम बताइए।'));
        }
        final lookup = RegExp(
                r'^(?:hey[,]? my\s*aaptha[,]?\s+)?((?:read|search|find) memories (?:of|for|about)|find) (.+)$',
                caseSensitive: false)
            .firstMatch(text);
        if (lookup != null) {
          finding = lookup[1]!.toLowerCase() == 'find';
          searching = !finding && !lookup[1]!.toLowerCase().startsWith('read');
          reading = !finding;
          ask(VoiceStep.person, language.namePrompt);
          return hear(lookup[2]!);
        }
        if ([
          'anniversaries',
          'upcoming anniversaries',
          'show anniversaries',
          'wedding anniversaries',
          'upcoming wedding anniversaries'
        ].contains(command)) {
          step = VoiceStep.finished;
          return VoiceAction.anniversaries;
        }
        if (['upcoming birthdays', 'birthdays', 'show birthdays']
            .contains(command)) {
          step = VoiceStep.finished;
          return VoiceAction.birthdays;
        }
        if ([
          'open calendar',
          'open messages',
          'open profile',
          'open tree',
          'open contacts',
          'open feed',
          'open timeline',
          'open notifications'
        ].contains(command)) {
          destination = command.substring(5);
          step = VoiceStep.finished;
          return VoiceAction.navigate;
        }
        if ([
          'add a memory',
          'add memory',
          'add a photo',
          'add photo',
          'read memories'
        ].contains(command)) {
          wantsPhoto = command.endsWith('photo');
          reading = command == 'read memories';
          return ask(
              VoiceStep.person,
              language.pick(
                  'Whose memories? Say their full name as shown in your tree.',
                  'ఎవరి జ్ఞాపకాలు? మీ వంశవృక్షంలో ఉన్న పూర్తి పేరు చెప్పండి.',
                  'किसकी यादें? परिवार में दर्ज पूरा नाम बताइए।'));
        }
        if ([
          'add relation',
          'add a relation',
          'add relationship',
          'add a relationship'
        ].contains(command)) {
          return ask(
              VoiceStep.relation,
              language.pick(
                  'Who are you adding? Say father, mother, brother, sister, husband, wife, son or daughter.',
                  'ఎవరిని జోడించాలి? నాన్న, అమ్మ, అన్న, అక్క, భర్త, భార్య, కొడుకు లేదా కూతురు అని చెప్పండి.',
                  'किसे जोड़ना है? पिता, माँ, भाई, बहन, पति, पत्नी, बेटा या बेटी कहें।'));
        }
        final match = RegExp(
                r'^add (?:my )?(father|mother|brother|sister|wife|husband|son|daughter)(?: (?:named )?(.+))?$',
                caseSensitive: false)
            .firstMatch(text.replaceFirst(
                RegExp(r'^hey[,]? my\s*aaptha[,]?\s*', caseSensitive: false),
                ''));
        if (match == null) return VoiceAction.ask;
        step = VoiceStep.relation;
        hear(match[1]!);
        return match[2] == null ? VoiceAction.ask : hear(match[2]!);
      case VoiceStep.relation:
        for (final type in familyRelationshipTypes) {
          if (type.toLowerCase() == word) {
            relation = type;
            return ask(VoiceStep.name, language.namePrompt);
          }
        }
        return VoiceAction.ask;
      case VoiceStep.name:
      case VoiceStep.person:
        if (text.length > 200 ||
            ['correct', 'confirm', 'yes', 'save', 'unknown'].contains(word) ||
            !RegExp(r'\p{L}', unicode: true).hasMatch(text)) {
          return VoiceAction.ask;
        }
        name = text;
        if (step == VoiceStep.person) {
          if (finding) {
            step = VoiceStep.finished;
            return VoiceAction.find;
          }
          return VoiceAction.resolve;
        }
        if (['Son', 'Daughter'].contains(relation)) {
          return ask(
              VoiceStep.parent,
              language.pick(
                  'If the other parent is unknown, say unknown. To link a known parent, cancel and use the tree editor.',
                  'మరో తల్లి లేదా తండ్రి వివరాలు తెలియకపోతే తెలియదు అనండి. తెలిస్తే రద్దు అని చెప్పి వంశవృక్షంలో జోడించండి.',
                  'दूसरे अभिभावक की जानकारी नहीं है तो पता नहीं कहें। अन्यथा रद्द करो कहें और परिवार में जोड़ें।'));
        }
        return review();
      case VoiceStep.parent:
        return word == 'unknown' ? review() : VoiceAction.ask;
      case VoiceStep.keyword:
        if (text.length > 100 || word == 'confirm') return VoiceAction.ask;
        keyword = text;
        step = VoiceStep.finished;
        return VoiceAction.read;
      case VoiceStep.note:
        if (text.length > 1000 || word == 'confirm') return VoiceAction.ask;
        note = raw.trim();
        return review();
      case VoiceStep.review:
        if (word == 'correct') {
          if (relation.isNotEmpty) {
            name = '';
            return ask(VoiceStep.name, language.namePrompt);
          }
          note = '';
          return ask(VoiceStep.note, language.notePrompt);
        }
        if (word != 'confirm') return VoiceAction.ask;
        step = VoiceStep.finished;
        return VoiceAction.save;
      case VoiceStep.finished:
        return VoiceAction.cancel;
    }
  }

  VoiceAction resolved(int id) {
    personId = id;
    if (searching) {
      return ask(
          VoiceStep.keyword,
          language.pick('What word or phrase should I look for?',
              'ఏ పదం లేదా వాక్యం వెతకాలి?', 'कौन सा शब्द या वाक्य खोजना है?'));
    }
    if (reading) {
      step = VoiceStep.finished;
      return VoiceAction.read;
    }
    ask(VoiceStep.note, language.notePrompt);
    return wantsPhoto ? VoiceAction.photo : VoiceAction.ask;
  }
}

String searchKey(String text) =>
    text.toLowerCase().trim().replaceAll(RegExp(r'\s+'), ' ');

({int? id, bool duplicate, List<String> names}) matchingPeople(
    Map<int, String> people, String name) {
  final query = searchKey(name);
  final exact =
      people.entries.where((e) => searchKey(e.value) == query).toList();
  final names = people.values
      .where((n) => query.isNotEmpty && searchKey(n).contains(query))
      .toSet()
      .take(5)
      .toList();
  return (
    id: query.isNotEmpty && exact.length == 1 ? exact.single.key : null,
    duplicate: exact.length > 1,
    names: names
  );
}

List<String> matchingNotes(List<Map<String, dynamic>> rows, String keyword) {
  final query = searchKey(keyword);
  return rows
      .where((row) =>
          query.isEmpty ||
          ['title', 'note'].any((key) =>
              row[key] is String &&
              searchKey(row[key] as String).contains(query)))
      .map((row) => [row['note'], if (query.isNotEmpty) row['title']]
          .whereType<String>()
          .where((v) => v.trim().isNotEmpty)
          .firstOrNull)
      .whereType<String>()
      .take(3)
      .toList();
}
