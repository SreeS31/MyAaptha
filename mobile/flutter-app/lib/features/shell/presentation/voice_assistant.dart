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
  int? member;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    loadStartup();
    if (widget.automatic) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) run();
      });
    }
  }

  Future<void> loadStartup() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final profile = await widget.api.sessionProfile();
      if (mounted) {
        setState(() {
          member = (profile['id'] as num).toInt();
          startOnLaunch = prefs.getInt(VoiceAssistant.startupKey) == member;
        });
      }
    } catch (_) {
      // Offline startup preferences must never prevent access to normal screens.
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
    final flow = VoiceFlow();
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
      final ready = await dialog(() => speech.initialize(
          onError: (_) => complete(null),
          onStatus: (status) {
            if (status == SpeechToText.doneStatus) complete(null);
          }));
      if (!live(id)) return;
      if (!ready) {
        setState(() => message =
            'Enable microphone and speech recognition to use voice mode.');
        return;
      }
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
        if (action == VoiceAction.birthdays) {
          final zone = await FlutterTimezone.getLocalTimezone();
          if (!live(id)) return;
          final rows = await widget.api.voiceBirthdays(zone.identifier);
          if (!live(id)) return;
          await say(rows.isEmpty
              ? 'No visible birthdays in the next seven days.'
              : 'Upcoming birthdays. ${rows.take(5).map((r) => "${r['name']} on ${r['date']}").join('. ')}');
          return;
        }
        if (action == VoiceAction.resolve) {
          final people = await widget.api.relationships();
          if (!live(id)) return;
          final ids = people
              .where((r) =>
                  r.person.displayName.trim().toLowerCase() ==
                  flow.name.toLowerCase())
              .map((r) => r.person.id)
              .toSet();
          if (ids.length != 1) {
            await say(
                'I need one exact match. Please choose the person in your tree.');
            return;
          }
          action = flow.resolved(ids.single);
        }
        if (action == VoiceAction.read) {
          final rows = await widget.api.personMemories(flow.personId!);
          if (!live(id)) return;
          final notes = rows
              .map((m) => m['note'])
              .whereType<String>()
              .where((n) => n.trim().isNotEmpty)
              .take(3)
              .join('. ');
          await say(notes.isEmpty
              ? 'No written memories found.'
              : notes.substring(0, notes.length.clamp(0, 400)));
          return;
        }
        if (action == VoiceAction.photo) {
          await say(
              'Choose one photo. It will be uploaded only after confirmation.');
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
                ? 'Memory saved privately.'
                : 'Relationship saved.');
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
                    : 'English voice commands',
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 16),
        Text(message, style: Theme.of(context).textTheme.titleMedium),
        if (transcript.isNotEmpty) Text('Heard “$transcript”'),
        const SizedBox(height: 16),
        FilledButton(
            onPressed: running ? stop : run,
            child: Text(running ? 'Stop voice mode' : 'Start voice mode')),
        const SizedBox(height: 22),
        SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Start voice mode on launch'),
            subtitle: const Text(
                'For this account on this phone. Unlock first. The microphone stays off while the app is closed.'),
            value: startOnLaunch,
            onChanged: running || member == null ? null : changeStartup),
        const Text(
            'Try “add a relation”, “add a memory”, “read memories”, “upcoming birthdays” or “open messages”. Say “repeat” or “cancel” at a prompt.'),
        const SizedBox(height: 14),
        const Text(
            'Use headphones in shared spaces. Names and memories may be spoken aloud. Voice mode requests on-device recognition and uses your phone’s speech services. Starting allows a birthday lookup when you request it. Use your device security prompt privately. Never dictate a PIN.'),
      ])));
}
