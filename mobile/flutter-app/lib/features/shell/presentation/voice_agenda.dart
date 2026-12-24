import '../../../core/models/date_display.dart';
import 'voice_language.dart';

class VoiceWeek {
  // Increment calendar dates, even across daylight-saving transitions.
  VoiceWeek(DateTime local)
      : from = _day(local, 0),
        to = _day(local, 6);

  final String from;
  final String to;

  static String _day(DateTime value, int offset) =>
      DateTime.utc(value.year, value.month, value.day + offset)
          .toIso8601String()
          .substring(0, 10);

  String summary(List<Map<String, dynamic>> events, VoiceLanguage language) {
    final entries = <({String date, String time, String title})>[];
    for (final event in events) {
      // The events API marks only the owner as editable. Skip invitations.
      if (event['canEdit'] != true) continue;
      final data = event['data'];
      final dates = event['dates'];
      if (data is! Map || dates is! List) continue;
      final title = data['title'];
      if (title is! String || title.trim().isEmpty) continue;
      final time = data['time'];
      final zone = data['zone'];
      final clock =
          time is String && RegExp(r'^([01]\d|2[0-3]):[0-5]\d').hasMatch(time)
              ? '${time.substring(0, 5)}${zone is String ? " $zone" : ""}'
              : '';
      for (final day in dates.whereType<String>().toSet()) {
        if (day.length != 10 ||
            day.compareTo(from) < 0 ||
            day.compareTo(to) > 0 ||
            formatDate(day).isEmpty) {
          continue;
        }
        entries.add((date: day, time: clock, title: title.trim()));
      }
    }
    if (entries.isEmpty) {
      return language.pick(
          'No saved events in the next seven days.',
          'రాబోయే ఏడు రోజుల్లో సేవ్ చేసిన కార్యక్రమాలు లేవు.',
          'अगले सात दिनों में कोई कार्यक्रम सहेजा नहीं गया है।');
    }
    entries.sort((a, b) {
      final date = a.date.compareTo(b.date);
      return date != 0 ? date : a.time.compareTo(b.time);
    });
    final lines = entries.take(5).map((entry) => [
          formatDate(entry.date),
          if (entry.time.isNotEmpty) entry.time,
          entry.title
        ].join(', '));
    final more = entries.length > 5
        ? language.pick(
            ' Open calendar for more.',
            ' మరిన్ని చూడటానికి క్యాలెండర్ తెరవండి.',
            ' बाकी देखने के लिए कैलेंडर खोलें।')
        : '';
    return '${lines.join(". ")}.$more';
  }
}
