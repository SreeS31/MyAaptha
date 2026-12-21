import 'relationship_choices.dart';

enum VoiceStep {
  command,
  relation,
  name,
  parent,
  person,
  note,
  review,
  finished
}

enum VoiceAction {
  ask,
  cancel,
  resolve,
  photo,
  save,
  read,
  birthdays,
  navigate
}

class VoiceFlow {
  VoiceStep step = VoiceStep.command;
  String relation = '', name = '', note = '', destination = '';
  bool wantsPhoto = false, reading = false;
  int? personId;
  String prompt =
      'Say add a relation, add a memory, add a photo, read memories, upcoming birthdays, or open calendar. Say cancel to stop.';

  VoiceAction ask(VoiceStep next, String question) {
    step = next;
    prompt = question;
    return VoiceAction.ask;
  }

  VoiceAction review() => ask(
      VoiceStep.review,
      relation.isNotEmpty
          ? 'Add $name as your $relation with relatives visibility${step == VoiceStep.parent ? ', other parent unknown' : ''}? Say confirm or cancel.'
          : 'Save this private memory for $name${wantsPhoto ? ' with the selected photo' : ''}? $note. Say confirm or cancel.');

  VoiceAction hear(String raw) {
    final text = raw.trim().replaceFirst(RegExp(r'[.?!]+$'), '').trim();
    final word = text.toLowerCase();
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
          return ask(VoiceStep.person,
              'Whose memories? Say their full name as shown in your tree.');
        }
        if ([
          'add relation',
          'add a relation',
          'add relationship',
          'add a relationship'
        ].contains(command)) {
          return ask(VoiceStep.relation,
              'Who are you adding? Say father, mother, brother, sister, husband, wife, son or daughter.');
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
            return ask(VoiceStep.name, 'What is your $relation’s full name?');
          }
        }
        return VoiceAction.ask;
      case VoiceStep.name:
      case VoiceStep.person:
        if (text.length > 200 ||
            ['confirm', 'yes', 'save', 'unknown'].contains(word) ||
            !RegExp(r'\p{L}', unicode: true).hasMatch(text)) {
          return VoiceAction.ask;
        }
        name = text;
        if (step == VoiceStep.person) return VoiceAction.resolve;
        if (['Son', 'Daughter'].contains(relation)) {
          return ask(VoiceStep.parent,
              'If the other parent is unknown, say unknown. To link a known parent, cancel and use the tree editor.');
        }
        return review();
      case VoiceStep.parent:
        return word == 'unknown' ? review() : VoiceAction.ask;
      case VoiceStep.note:
        if (text.length > 1000 || word == 'confirm') return VoiceAction.ask;
        note = raw.trim();
        return review();
      case VoiceStep.review:
        if (word != 'confirm') return VoiceAction.ask;
        step = VoiceStep.finished;
        return VoiceAction.save;
      case VoiceStep.finished:
        return VoiceAction.cancel;
    }
  }

  VoiceAction resolved(int id) {
    personId = id;
    if (reading) {
      step = VoiceStep.finished;
      return VoiceAction.read;
    }
    ask(VoiceStep.note, 'What would you like to remember?');
    return wantsPhoto ? VoiceAction.photo : VoiceAction.ask;
  }
}
