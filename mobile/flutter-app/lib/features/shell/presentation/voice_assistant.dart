import 'dart:async';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:local_auth/local_auth.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:speech_to_text/speech_to_text.dart';
import '../../../core/network/myaaptha_api.dart';
import 'voice_flow.dart';
import 'voice_agenda.dart';
import 'voice_language.dart';

class VoiceAssistant extends StatefulWidget {
  const VoiceAssistant(
      {super.key,
      required this.api,
      required this.changed,
      this.automatic = false});
  final bool automatic;
  static const startupKey = 'voice_startup_member';
  final MyAapthaApi api;
  final VoidCallback changed;
  @override
  State<VoiceAssistant> createState() => _VoiceAssistantState();
}

class _VoiceAssistantState extends State<VoiceAssistant>
    with WidgetsBindingObserver {
  final speech = SpeechToText();
  final tts = FlutterTts();
  final auth = LocalAuthentication();
  Completer<String?>? answer;
  bool running = false, listening = false, systemDialog = false;
  int generation = 0;
  String message = 'Say “Hey MyAaptha, add my mother” or “add a photo”.';
  String transcript = '';
  bool startOnLaunch = false;
  VoiceLanguage language = VoiceLanguage.english;
  bool loadingLanguage = true;
  String? recognitionLocale;
  int? member;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    loadStartup();
  }

  Future<void> loadStartup() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final profile = await widget.api.sessionProfile();
      if (mounted) {
        setState(() {
          member = (profile['id'] as num).toInt();
          startOnLaunch = prefs.getInt(VoiceAssistant.startupKey) == member;
          language = VoiceLanguage.values.firstWhere(
              (v) => v.locale == prefs.getString('voice_language_$member'),
              orElse: () => VoiceLanguage.english);
          message = language.intro;
          loadingLanguage = false;
        });
        if (widget.automatic &&
            startOnLaunch &&
            ModalRoute.of(context)?.isCurrent == true) {
          await run();
        }
      }
    } catch (_) {
      if (mounted) {
        setState(() => loadingLanguage = false);
      }
    }
  }

  Future<void> changeStartup(bool value) async {
    if (member == null) return;
    try {
      if (value &&
          !await verify('Start voice mode when this account opens MyAaptha')) {
        return;
      }
      if (!mounted) return;
      final prefs = await SharedPreferences.getInstance();
      final saved = value
          ? await prefs.setInt(VoiceAssistant.startupKey, member!)
          : await prefs.remove(VoiceAssistant.startupKey);
      if (mounted && saved) setState(() => startOnLaunch = value);
    } catch (_) {
      if (mounted) {
        setState(() => message = 'Unable to change startup settings.');
      }
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (!systemDialog &&
        (state == AppLifecycleState.hidden ||
            state == AppLifecycleState.paused)) {
      stop();
    }
  }

  void complete(String? text) {
    final active = answer;
    if (active != null && !active.isCompleted) active.complete(text);
  }

  void stop() {
    generation++;
    speech.errorListener = null;
    speech.statusListener = null;
    complete(null);
    if (speech.isListening) unawaited(speech.cancel());
    unawaited(tts.stop());
    if (mounted) {
      setState(() {
        running = false;
        listening = false;
        message = 'Voice mode stopped.';
        transcript = '';
      });
    }
  }

  @override
  void dispose() {
    generation++;
    speech.errorListener = null;
    speech.statusListener = null;
    WidgetsBinding.instance.removeObserver(this);
    complete(null);
    if (speech.isListening) unawaited(speech.cancel());
    unawaited(tts.stop());
    super.dispose();
  }

  bool live(int id) =>
      mounted && id == generation && ModalRoute.of(context)?.isCurrent == true;

  Future<T> dialog<T>(Future<T> Function() action) async {
    systemDialog = true;
    try {
      return await action();
    } finally {
      systemDialog = false;
    }
  }

  Future<bool> verify(String reason) =>
      dialog(() => auth.authenticate(localizedReason: reason));

  Future<void> say(String text) async {
    setState(() {
      message = text;
      listening = false;
    });
    await tts.speak(text).timeout(const Duration(seconds: 40));
  }

  Future<String?> listen(int id) async {
    final turn = Completer<String?>();
    answer = turn;
    setState(() {
      listening = true;
      transcript = '';
    });
    try {
      await speech.listen(
          onResult: (result) {
            if (live(id) && answer == turn && result.finalResult) {
              complete(result.recognizedWords);
            }
          },
          listenOptions: SpeechListenOptions(
              localeId: recognitionLocale,
              onDevice: true,
              partialResults: false,
              cancelOnError: true,
              listenFor: const Duration(seconds: 20),
              pauseFor: const Duration(seconds: 4)));
      return await turn.future
          .timeout(const Duration(seconds: 24), onTimeout: () => null);
    } finally {
      if (answer == turn) {
        answer = null;
        if (speech.isListening) await speech.cancel();
        if (live(id)) setState(() => listening = false);
      }
    }
  }

  Future<void> run() async {
    if (running) return;
    final id = ++generation;
    final flow = VoiceFlow(language);
    PlatformFile? photo;
    bool submitted = false;
    setState(() {
      running = true;
      transcript = '';
      message = 'Unlock voice mode on your device.';
    });
    try {
      if (!await verify('Unlock MyAaptha voice mode') || !live(id)) {
        if (live(id)) stop();
        return;
      }
      final ready = await dialog(() => speech.initialize());
      if (!live(id)) return;
      // The shared recognizer only applies initialize callbacks on first use.
      speech.errorListener = (_) => complete(null);
      speech.statusListener = (status) {
        if (status == SpeechToText.doneStatus) complete(null);
      };
      if (!ready) {
        setState(() => message =
            'Enable microphone and speech recognition to use voice mode.');
        return;
      }
      final locales = await speech.locales();
      if (!live(id)) return;
      final available = locales.map((item) => item.localeId).where((code) =>
          code.split(RegExp('[-_]')).first == language.locale.split('-').first);
      recognitionLocale = available
              .where((code) => code.replaceAll('_', '-') == language.locale)
              .firstOrNull ??
          available.firstOrNull;
      if (recognitionLocale == null ||
          await tts.isLanguageAvailable(language.locale) != true) {
        if (live(id)) {
          setState(() => message = language.pick(
              'Install an English speech pack or choose another language.',
              'తెలుగు వాయిస్ ప్యాక్ ఇన్‌స్టాల్ చేయండి లేదా మరో భాష ఎంచుకోండి.',
              'हिन्दी वॉइस पैक इंस्टॉल करें या दूसरी भाषा चुनें।'));
        }
        return;
      }
      if (!live(id)) return;
      await tts.setLanguage(language.locale);
      await tts.awaitSpeakCompletion(true);
      for (int turn = 0; turn < 12 && live(id); turn++) {
        await say(flow.prompt);
        if (!live(id)) return;
        final heard = await listen(id);
        if (!live(id)) return;
        if (heard == null || heard.trim().isEmpty) {
          setState(() => message =
              'No speech detected. Check offline speech support and microphone permissions, then try again.');
          return;
        }
        setState(() => transcript = heard);
        var action = flow.hear(heard);
        if (action == VoiceAction.cancel) {
          stop();
          return;
        }
        if (action == VoiceAction.navigate) {
          if (mounted) Navigator.pop(context, flow.destination);
          return;
        }
        if (action == VoiceAction.agenda) {
          final week = VoiceWeek(DateTime.now());
          final events = await widget.api.calendarEvents(week.from, week.to);
          if (!live(id)) return;
          await say(week.summary(events, language));
          return;
        }
        if (action == VoiceAction.birthdays ||
            action == VoiceAction.anniversaries) {
          final anniversaries = action == VoiceAction.anniversaries;
          final zone = await FlutterTimezone.getLocalTimezone();
          if (!live(id)) return;
          final rows = anniversaries
              ? await widget.api.voiceAnniversaries(zone.identifier)
              : await widget.api.voiceBirthdays(zone.identifier);
          if (!live(id)) return;
          await say(
              language.calendarSummary(rows, anniversaries: anniversaries));
          return;
        }
        if (action == VoiceAction.resolve || action == VoiceAction.find) {
          final people = await widget.api.relationships();
          if (!live(id)) return;
          final matches = matchingPeople(
              {for (final r in people) r.person.id: r.person.displayName},
              flow.name);
          if (action == VoiceAction.find || matches.id == null) {
            final summary = matches.names.isEmpty
                ? language.pick(
                    'No matches.', 'పోలికలు లేవు.', 'कोई मेल नहीं मिला।')
                : '${language.pick("Matches", "పోలికలు", "मिलते नाम")}: ${matches.names.join(", ")}.';
            if (action == VoiceAction.resolve && !matches.duplicate) {
              flow.ask(VoiceStep.person, '$summary ${language.namePrompt}');
              continue;
            }
            await say(matches.duplicate
                ? language.pick(
                    'More than one person has that name. Please choose the person in your tree.',
                    'ఒకే పేరుతో పలువురు ఉన్నారు. వంశవృక్షంలో ఎంచుకోండి.',
                    'एक ही नाम के कई लोग हैं। परिवार में चुनें।')
                : summary);
            return;
          }
          action = flow.resolved(matches.id!);
        }
        if (action == VoiceAction.read) {
          final rows = await widget.api.personMemories(flow.personId!);
          if (!live(id)) return;
          final notes = matchingNotes(rows, flow.keyword).join('. ');
          await say(notes.isEmpty
              ? language.pick('No written memories found.',
                  'రాసిన జ్ఞాపకాలు లేవు.', 'कोई लिखी हुई याद नहीं मिली।')
              : notes.substring(0, notes.length.clamp(0, 400)));
          return;
        }
        if (action == VoiceAction.photo) {
          await say(language.pick(
              'Choose one photo. It will be uploaded only after confirmation.',
              'ఒక ఫోటో ఎంచుకోండి. మీరు నిర్ధారించిన తర్వాతే అప్‌లోడ్ అవుతుంది.',
              'एक फोटो चुनें। पुष्टि के बाद ही अपलोड होगी।'));
          if (!live(id)) return;
          final picked = await dialog(() => FilePicker.platform
              .pickFiles(type: FileType.image, withData: true));
          if (!live(id)) return;
          photo = picked?.files.single;
          if (photo?.bytes == null) {
            stop();
            return;
          }
        }
        if (action == VoiceAction.save) {
          if (!await verify('Approve this specific MyAaptha change') ||
              !live(id)) {
            return;
          }
          if (flow.relation.isNotEmpty) {
            final profile = await widget.api.sessionProfile();
            if (!live(id)) return;
            submitted = true;
            await widget.api.addPersonRelationship(
                fullName: flow.name,
                type: flow.relation,
                visibility: 'RELATIVES',
                relativeToUserId: (profile['id'] as num).toInt(),
                otherParentUnknown:
                    ['Son', 'Daughter'].contains(flow.relation) ? true : null);
          } else {
            submitted = true;
            await widget.api.savePersonMemory(flow.personId!, flow.note,
                bytes: photo?.bytes, fileName: photo?.name);
          }
          widget.changed();
          if (live(id)) {
            await say(flow.relation.isEmpty
                ? language.pick('Memory saved privately.',
                    'జ్ఞాపకం వ్యక్తిగతంగా భద్రపరచబడింది.', 'निजी याद सहेजी गई।')
                : language.pick('Relationship saved.', 'బంధం జోడించబడింది.',
                    'रिश्ता सहेजा गया।'));
          }
          return;
        }
      }
      if (live(id)) stop();
    } catch (_) {
      if (live(id)) {
        setState(() => message = submitted
            ? 'Check the tree before retrying. The save result is uncertain.'
            : 'Voice mode unavailable. Check device security, permissions and connectivity. You can still use the regular screens.');
      }
    } finally {
      if (mounted && id == generation) {
        setState(() {
          running = false;
          listening = false;
          transcript = '';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Voice mode')),
      body: SafeArea(
          child: ListView(padding: const EdgeInsets.all(20), children: [
        Icon(listening ? Icons.mic : Icons.graphic_eq,
            size: 54, color: Theme.of(context).colorScheme.primary),
        const SizedBox(height: 16),
        Text(
            listening
                ? 'Listening…'
                : running
                    ? 'Voice session'
                    : language.pick('English voice commands',
                        'తెలుగు వాయిస్ ఆదేశాలు', 'हिन्दी वॉइस कमांड'),
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 16),
        DropdownButton<VoiceLanguage>(
            isExpanded: true,
            value: language,
            items: [
              for (final item in VoiceLanguage.values)
                DropdownMenuItem(value: item, child: Text(item.label))
            ],
            onChanged: running || loadingLanguage
                ? null
                : (item) async {
                    if (item == null) return;
                    setState(() {
                      language = item;
                      message = item.intro;
                    });
                    if (member != null) {
                      final prefs = await SharedPreferences.getInstance();
                      await prefs.setString(
                          'voice_language_$member', item.locale);
                    }
                  }),
        Text(message, style: Theme.of(context).textTheme.titleMedium),
        if (transcript.isNotEmpty) Text('Heard “$transcript”'),
        const SizedBox(height: 16),
        FilledButton(
            onPressed: loadingLanguage
                ? null
                : running
                    ? stop
                    : run,
            child: Text(running
                ? language.pick('Stop voice mode', 'ఆపండి', 'रोकें')
                : language.pick(
                    'Start voice mode', 'ప్రారంభించండి', 'शुरू करें'))),
        const SizedBox(height: 22),
        SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Start voice mode on launch'),
            subtitle: const Text(
                'For this account on this phone. Unlock first. The microphone stays off while the app is closed.'),
            value: startOnLaunch,
            onChanged: running || member == null ? null : changeStartup),
        Text('${language.controls} · ${language.phrase("repeat")}'),
        ExpansionTile(
            title: Text(
                language.pick('Available commands', 'ఆదేశాలు', 'उपलब्ध कमांड')),
            children: [
              for (final key in VoiceLanguage.phrases.keys)
                ListTile(
                    title: Text(language.phrase(key)),
                    subtitle:
                        language == VoiceLanguage.english ? null : Text(key))
            ]),
        const SizedBox(height: 14),
        const Text(
            'Use headphones in shared spaces. Names, event titles and memories may be spoken aloud. Voice mode requests on-device recognition and uses your phone’s speech services. Starting allows agenda, birthday and anniversary lookups when you request them. Use your device security prompt privately. Never dictate a PIN.'),
      ])));
}
