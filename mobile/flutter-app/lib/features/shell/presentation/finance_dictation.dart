import 'dart:async';
import 'package:flutter/material.dart';
import 'package:speech_to_text/speech_to_text.dart';
import 'voice_language.dart';

const _periods = {
  'MONTHLY': [
    'monthly',
    'per month',
    'every month',
    'నెలకు',
    'నెలకి',
    'ప్రతి నెల',
    'నెలవారీ',
    'हर महीने',
    'प्रति माह',
    'मासिक',
    'महीने का'
  ],
  'QUARTERLY': [
    'quarterly',
    'every three months',
    'త్రైమాసికం',
    'ప్రతి మూడు నెలలకు',
    'మూడు నెలలకు ఒకసారి',
    'हर तीन महीने',
    'तिमाही'
  ],
  'YEARLY': [
    'yearly',
    'annually',
    'per year',
    'every year',
    'ఏడాదికి',
    'సంవత్సరానికి',
    'ప్రతి సంవత్సరం',
    'वार्षिक',
    'हर साल',
    'सालाना'
  ],
  'ONCE': ['once', 'one time', 'one-time', 'ఒక్కసారి', 'ఒకసారి', 'एक बार']
};
const _categories = {
  'SALARY': ['salary', 'జీతం', 'వేతనం', 'वेतन', 'तनख्वाह', 'सैलरी'],
  'BUSINESS': ['business', 'వ్యాపారం', 'व्यापार'],
  'PENSION': ['pension', 'పెన్షన్', 'पेंशन'],
  'FREELANCE': ['freelance'],
  'RENT': ['rent', 'అద్దె', 'किराया'],
  'EDUCATION': [
    'education',
    'school',
    'college',
    'చదువు',
    'స్కూల్',
    'పాఠశాల',
    'स्कूल',
    'शिक्षा',
    'कॉलेज'
  ],
  'GROCERIES': ['groceries', 'కిరాణా', 'किराना'],
  'FOOD': ['food', 'ఆహారం', 'खाना'],
  'CLOTHING': ['clothing', 'బట్టలు', 'कपड़े'],
  'HEALTH': ['health', 'medical', 'వైద్యం', 'మందులు', 'दवाई', 'इलाज'],
  'INSURANCE': ['insurance', 'బీమా', 'बीमा'],
  'UTILITIES': ['utilities', 'electricity', 'విద్యుత్', 'बिजली'],
  'TRANSPORT': ['transport', 'రవాణా', 'परिवहन'],
  'TRAVEL': ['travel', 'ప్రయాణం', 'यात्रा'],
  'TAX': ['tax', 'పన్ను', 'कर'],
  'EMI / LOAN': ['emi', 'loan', 'రుణం', 'किस्त', 'ऋण']
};

Map<String, dynamic>? financeDraft(String raw, String direction) {
  if (raw.length > 200) return null;
  var text = raw
      .trim()
      .replaceFirst(RegExp(r'[.!।]$'), '')
      .replaceAll(RegExp(r'\s+'), ' ')
      .replaceAllMapped(RegExp('[०-९౦-౯]'), (m) {
    final code = m[0]!.codeUnitAt(0);
    return (code - (code >= 0xc66 ? 0xc66 : 0x966)).toString();
  });
  String? frequency;
  final phrases = [
    for (final entry in _periods.entries)
      for (final word in entry.value) (word, entry.key)
  ]..sort((a, b) => b.$1.length.compareTo(a.$1.length));
  for (final (word, key) in phrases) {
    final position = ' ${text.toLowerCase()} '.indexOf(' $word ');
    if (position < 0) continue;
    if (frequency != null) return null;
    frequency = key;
    text =
        (text.substring(0, position) + text.substring(position + word.length))
            .trim()
            .replaceAll(RegExp(r'\s+'), ' ');
    if (' ${text.toLowerCase()} '.contains(' $word ')) return null;
  }
  if (frequency == null) return null;
  final match = RegExp(
          r'^([^\d]+?)\s+(?:(?:₹|rs\.?|rupees|రూ\.?|रु\.?)\s*)?(\d{1,3}(?:,\d{2})*,\d{3}|\d+)(\.\d{1,2})?(?:\s+(?:rupees|రూపాయలు|रुपये|रुपए))?$',
          caseSensitive: false)
      .firstMatch(text);
  if (match == null) return null;
  final name = match[1]!.trim();
  final amount = num.tryParse(match[2]!.replaceAll(',', '') + (match[3] ?? ''));
  if (name.length > 100 ||
      !RegExp(r'\p{L}', unicode: true).hasMatch(name) ||
      RegExp(r'[-+₹.,]$').hasMatch(name) ||
      amount == null ||
      amount <= 0 ||
      amount > 1e12) {
    return null;
  }
  const income = {'SALARY', 'PENSION', 'BUSINESS', 'FREELANCE'};
  final tokens = name.toLowerCase().split(' ');
  var category = 'OTHER $direction';
  for (final entry in _categories.entries) {
    if (entry.key != 'RENT' &&
        income.contains(entry.key) != (direction == 'INCOME')) {
      continue;
    }
    if (entry.value.any(tokens.contains)) {
      category = entry.key;
      break;
    }
  }
  return {
    'name': name,
    'amount': amount,
    'category': category,
    'frequency': frequency
  };
}

class FinanceDictation extends StatefulWidget {
  const FinanceDictation({super.key, required this.direction});
  final String direction;
  @override
  State<FinanceDictation> createState() => _FinanceDictationState();
}

class _FinanceDictationState extends State<FinanceDictation>
    with WidgetsBindingObserver {
  final text = TextEditingController();
  final speech = SpeechToText();
  VoiceLanguage language = VoiceLanguage.english;
  int turn = 0;
  Timer? timeout;
  bool listening = false;
  String? error;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (listening &&
        (state == AppLifecycleState.paused ||
            state == AppLifecycleState.hidden)) {
      stop();
    }
  }

  void cancel() {
    turn++;
    timeout?.cancel();
    if (listening) {
      speech.errorListener = null;
      speech.statusListener = null;
      unawaited(speech.cancel().catchError((Object _) {}));
    }
  }

  void stop([String? message]) {
    cancel();
    setState(() {
      listening = false;
      error = message;
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    cancel();
    text.dispose();
    super.dispose();
  }

  Future<void> listen() async {
    final id = ++turn;
    const unavailable =
        'No local result. Check microphone permissions and language support, or type your entry.';
    setState(() {
      listening = true;
      error = null;
    });
    timeout = Timer(const Duration(seconds: 25), () {
      if (id == turn) stop(unavailable);
    });
    try {
      final ready = await speech.initialize();
      if (id != turn) return;
      if (!ready) {
        stop(unavailable);
        return;
      }
      final locales = await speech.locales();
      if (id != turn) return;
      final locale = locales
          .where((l) => l.localeId.replaceAll('_', '-') == language.locale)
          .firstOrNull;
      if (locale == null) {
        stop(unavailable);
        return;
      }
      speech.errorListener = (_) {
        if (turn == id) stop(unavailable);
      };
      speech.statusListener = (status) {
        if (turn == id && status == SpeechToText.doneStatus) stop(unavailable);
      };
      await speech.listen(
          onResult: (r) {
            if (id != turn || !r.finalResult) return;
            if (r.recognizedWords.trim().isEmpty) {
              stop(unavailable);
              return;
            }
            text.text = r.recognizedWords;
            stop();
          },
          listenOptions: SpeechListenOptions(
              localeId: locale.localeId,
              onDevice: true,
              partialResults: false,
              cancelOnError: true,
              listenFor: const Duration(seconds: 18)));
    } catch (_) {
      if (id == turn) stop(unavailable);
    }
  }

  @override
  Widget build(BuildContext context) {
    final income = widget.direction == 'INCOME';
    final example = income
        ? language.pick(
            'Salary 50000 monthly', 'నెలకు జీతం 50000', 'हर महीने वेतन 50000')
        : language.pick('Home rent 15000 monthly', 'ఇంటి అద్దె 15000 నెలకు',
            'घर का किराया 15000 हर महीने');
    return AlertDialog(
        title: Text(income ? 'Dictate income' : 'Dictate expense'),
        content: SingleChildScrollView(
            child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
              DropdownButton<VoiceLanguage>(
                  value: language,
                  isExpanded: true,
                  items: [
                    for (final l in VoiceLanguage.values)
                      DropdownMenuItem(value: l, child: Text(l.label))
                  ],
                  onChanged: listening
                      ? null
                      : (l) => setState(() {
                            language = l!;
                            error = null;
                          })),
              Text(
                  'Say “$example”. Use digits and one frequency. The microphone requests on-device recognition.'),
              OutlinedButton.icon(
                  onPressed: listening ? () => stop() : listen,
                  icon: const Icon(Icons.mic),
                  label:
                      Text(listening ? 'Stop listening' : 'Start microphone')),
              TextField(
                  controller: text,
                  enabled: !listening,
                  maxLength: 200,
                  decoration:
                      const InputDecoration(labelText: 'Review dictation')),
              if (error != null)
                Text(error!,
                    style:
                        TextStyle(color: Theme.of(context).colorScheme.error)),
              const Text('Check the next screen before tapping Apply to save.'),
            ])),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel')),
          FilledButton(
              onPressed: listening
                  ? null
                  : () {
                      final draft = financeDraft(text.text, widget.direction);
                      if (draft == null) {
                        setState(() => error =
                            'Use one name, amount and frequency. Try “$example”.');
                        return;
                      }
                      Navigator.pop(context, draft);
                    },
              child: const Text('Review item'))
        ]);
  }
}
