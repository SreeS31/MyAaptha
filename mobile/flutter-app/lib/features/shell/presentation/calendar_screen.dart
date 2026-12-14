import 'package:myaaptha_mobile/core/models/date_display.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:file_picker/file_picker.dart';
import '../../../core/network/myaaptha_api.dart';
import 'communication_call_screen.dart';

const calendarKinds = {
  'BIRTHDAY': 'Birthday',
  'ANNIVERSARY': 'Anniversary',
  'REMEMBRANCE': 'Remembrance',
  'MEETING': 'Meeting',
  'OTHER': 'Occasion'
};
String calendarDate(DateTime date) => date.toIso8601String().substring(0, 10);

class CalendarScreen extends StatefulWidget {
  const CalendarScreen({super.key, required this.api, this.eventId});
  final MyAapthaApi api;
  final String? eventId;
  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

class _CalendarScreenState extends State<CalendarScreen>
    with WidgetsBindingObserver {
  DateTime month = DateTime(DateTime.now().year, DateTime.now().month);
  String selected = '';
  List<Map<String, dynamic>> events = [], suggestions = [];
  Map<String, dynamic> options = {'people': [], 'circles': []};
  bool loading = true, busy = false, editing = false;
  String? error;
  int generation = 0;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) initialize();
    });
  }

  @override
  void dispose() {
    generation++;
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && !editing && !busy) load();
  }

  Future<void> initialize() async {
    if (widget.eventId != null) {
      try {
        final event = await widget.api.calendarEvent(widget.eventId!);
        if (!mounted) return;
        focusEvent(event['data'] as Map);
      } catch (e) {
        notice('$e');
      }
    }
    if (mounted) await load();
  }

  void focusEvent(Map data) {
    final original = DateTime.parse(data['date'] as String),
        now = DateTime.now();
    var date = original;
    if (data['yearly'] == true) {
      date = DateTime(now.year, original.month,
          original.day.clamp(1, DateTime(now.year, original.month + 1, 0).day));
      if (date.isBefore(DateTime(now.year, now.month, now.day))) {
        date = DateTime(
            now.year + 1,
            original.month,
            original.day
                .clamp(1, DateTime(now.year + 1, original.month + 1, 0).day));
      }
    }
    setState(() {
      month = DateTime(date.year, date.month);
      selected = calendarDate(date);
    });
  }

  Future<void> load() async {
    final current = ++generation,
        from = calendarDate(month),
        to = calendarDate(DateTime(month.year, month.month + 1, 0));
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final values = await Future.wait<dynamic>([
        widget.api.calendarEvents(from, to),
        widget.api.calendarSuggestions(from, to),
        widget.api.calendarOptions()
      ]);
      if (mounted && current == generation) {
        setState(() {
          events = List<Map<String, dynamic>>.from(values[0] as List);
          suggestions = List<Map<String, dynamic>>.from(values[1] as List);
          options = Map<String, dynamic>.from(values[2] as Map);
        });
      }
    } catch (e) {
      if (mounted && current == generation) setState(() => error = '$e');
    } finally {
      if (mounted && current == generation) setState(() => loading = false);
    }
  }

  void notice(String text) {
    if (mounted) {
      ScaffoldMessenger.of(context).hideCurrentSnackBar();
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
    }
  }

  Future<void> act(Future<void> Function() task) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      await task();
      if (mounted) await load();
    } catch (e) {
      notice('$e');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  List<Map<String, dynamic>> get people => (options['people'] as List)
      .map((p) => Map<String, dynamic>.from(p as Map))
      .toList();
  Future<void> edit(
      {Map<String, dynamic>? event, Map<String, dynamic>? suggestion}) async {
    editing = true;
    final data = event == null
        ? <String, dynamic>{
            'title': suggestion?['name'] ?? '',
            'kind': suggestion?['kind'] ?? 'MEETING',
            'date': suggestion?['recurrenceDate'] ?? suggestion?['date'] ??
                (selected.isEmpty ? calendarDate(DateTime.now()) : selected),
            'time': suggestion == null ? '10:00' : null,
            'durationMinutes': 60,
            'zone': 'Asia/Kolkata',
            'yearly': suggestion != null,
            'details': '',
            'location': '',
            'personId':
                people.any((p) => p['userId'] == (suggestion?['personId']))
                    ? (suggestion?['personId'])
                    : null,
            'circleId': null,
            'sourceKey': suggestion?['key']
          }
        : Map<String, dynamic>.from(event['data'] as Map);
    final fields = {
      for (final key in [
        'title',
        'date',
        'time',
        'durationMinutes',
        'zone',
        'details',
        'location'
      ])
        key: TextEditingController(text: '${data[key] ?? ''}')
    };
    final form = GlobalKey<FormState>();
    String? failure;
    bool saving = false;
    final route = DialogRoute<void>(
        context: context,
        builder: (dialogContext) =>
            StatefulBuilder(builder: (context, refresh) {
              Widget field(String key, String label,
                      {bool required = false, int? maximum, int lines = 1}) =>
                  Padding(
                      padding: const EdgeInsets.only(bottom: 14),
                      child: TextFormField(
                          controller: fields[key],
                          enabled: !saving &&
                              !(key == 'time' && data['yearly'] == true),
                          maxLength: maximum,
                          maxLines: lines,
                          decoration: InputDecoration(
                              labelText: label,
                              border: const OutlineInputBorder(),
                              counterText: ''),
                          validator: (text) =>
                              required && (text == null || text.trim().isEmpty)
                                  ? 'Required'
                                  : key == 'date' &&
                                          DateTime.tryParse(text ?? '') == null
                                      ? 'Use YYYY-MM-DD'
                                      : null));
              final target = data['circleId'] != null
                  ? 'c${data['circleId']}'
                  : data['personId'] != null
                      ? 'p${data['personId']}'
                      : '';
              final choices = <String, String>{
                '': 'Private · no invitations',
                for (final p in people) 'p${p['userId']}': '${p['name']}',
                for (final c in options['circles'] as List)
                  'c${c['id']}': 'Circle: ${c['name']} (${c['members']})'
              };
              if (!choices.containsKey(target)) {
                choices[target] = 'Current recipient';
              }
              return PopScope(
                  canPop: !saving,
                  child: AlertDialog(
                      title: Text(event == null ? 'Add event' : 'Edit event'),
                      content: SizedBox(
                          width: 480,
                          child: SingleChildScrollView(
                              child: Form(
                                  key: form,
                                  child: Column(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        if (failure != null)
                                          Padding(
                                              padding: const EdgeInsets.only(
                                                  bottom: 12),
                                              child: Text(failure!,
                                                  style: TextStyle(
                                                      color: Theme.of(context)
                                                          .colorScheme
                                                          .error))),
                                        field('title', 'Event name',
                                            required: true, maximum: 200),
                                        Padding(
                                            padding: const EdgeInsets.only(
                                                bottom: 14),
                                            child: DropdownButtonFormField<
                                                    String>(
                                                initialValue:
                                                    data['kind'] as String,
                                                isExpanded: true,
                                                decoration: const InputDecoration(
                                                    labelText: 'Type',
                                                    border:
                                                        OutlineInputBorder()),
                                                items: calendarKinds.entries
                                                    .map((k) =>
                                                        DropdownMenuItem(
                                                            value: k.key,
                                                            child:
                                                                Text(k.value)))
                                                    .toList(),
                                                onChanged: saving
                                                    ? null
                                                    : (value) => refresh(() {
                                                          data['kind'] = value;
                                                          if (value ==
                                                              'MEETING') {
                                                            data['yearly'] =
                                                                false;
                                                            if (fields['time']!
                                                                .text
                                                                .isEmpty) {
                                                              fields['time']!
                                                                      .text =
                                                                  '10:00';
                                                            }
                                                          }
                                                        }))),
                                        field('date', 'Date (YYYY-MM-DD)',
                                            required: true),
                                        field('zone',
                                            'Time zone (e.g. Asia/Kolkata)',
                                            required: true),
                                        field(
                                            'time',
                                            data['kind'] == 'MEETING'
                                                ? 'Start time (HH:mm)'
                                                : 'Start time (optional)',
                                            required:
                                                data['kind'] == 'MEETING'),
                                        field('durationMinutes',
                                            'Duration in minutes',
                                            required: true),
                                        if (data['kind'] != 'MEETING')
                                          CheckboxListTile(
                                              contentPadding: EdgeInsets.zero,
                                              title:
                                                  const Text('Repeat yearly'),
                                              value: data['yearly'] == true,
                                              onChanged: saving
                                                  ? null
                                                  : (value) => refresh(() {
                                                        data['yearly'] =
                                                            value == true;
                                                        if (value == true) {
                                                          fields['time']!
                                                              .clear();
                                                        }
                                                      })),
                                        Padding(
                                            padding: const EdgeInsets.only(
                                                bottom: 14),
                                            child: DropdownButtonFormField<
                                                    String>(
                                                initialValue: target,
                                                isExpanded: true,
                                                decoration: const InputDecoration(
                                                    labelText:
                                                        'Invite a person or circle',
                                                    border:
                                                        OutlineInputBorder()),
                                                items: choices.entries
                                                    .map((e) => DropdownMenuItem(
                                                        value: e.key,
                                                        child: Text(e.value,
                                                            overflow:
                                                                TextOverflow
                                                                    .ellipsis)))
                                                    .toList(),
                                                onChanged: saving
                                                    ? null
                                                    : (value) => refresh(() {
                                                          data[
                                                              'circleId'] = value
                                                                      ?.startsWith(
                                                                          'c') ==
                                                                  true
                                                              ? int.parse(value!
                                                                  .substring(1))
                                                              : null;
                                                          data[
                                                              'personId'] = value
                                                                      ?.startsWith(
                                                                          'p') ==
                                                                  true
                                                              ? int.parse(value!
                                                                  .substring(1))
                                                              : null;
                                                        }))),
                                        field('location',
                                            'Location or meeting notes',
                                            maximum: 300),
                                        field('details', 'Details',
                                            maximum: 2000, lines: 3),
                                        const Text(
                                            'Saving stays private. Send invitations from the saved event when ready.'),
                                      ])))),
                      actions: [
                        TextButton(
                            onPressed: saving
                                ? null
                                : () => Navigator.pop(dialogContext),
                            child: const Text('Cancel')),
                        FilledButton(
                            onPressed: saving
                                ? null
                                : () async {
                                    if (!form.currentState!.validate()) return;
                                    final duration = int.tryParse(
                                        fields['durationMinutes']!.text);
                                    if (duration == null ||
                                        duration < 15 ||
                                        duration > 1440) {
                                      refresh(() => failure =
                                          'Duration must be 15–1440 minutes.');
                                      return;
                                    }
                                    for (final key in [
                                      'title',
                                      'date',
                                      'zone',
                                      'details',
                                      'location'
                                    ]) {
                                      data[key] = fields[key]!.text.trim();
                                    }
                                    data['time'] =
                                        fields['time']!.text.trim().isEmpty
                                            ? null
                                            : fields['time']!.text.trim();
                                    data['durationMinutes'] = duration;
                                    refresh(() {
                                      saving = true;
                                      failure = null;
                                    });
                                    try {
                                      final saved = await widget.api
                                          .saveCalendarEvent(data,
                                              id: event?['id'] as String?,
                                              version:
                                                  (event?['version'] as num?)
                                                          ?.toInt() ??
                                                      0);
                                      if (mounted) {
                                        focusEvent(saved['data'] as Map);
                                      }
                                      if (dialogContext.mounted) {
                                        Navigator.pop(dialogContext);
                                      }
                                      notice('Event saved.');
                                    } catch (e) {
                                      if (context.mounted) {
                                        refresh(() => failure = '$e');
                                      }
                                    } finally {
                                      if (context.mounted) {
                                        refresh(() => saving = false);
                                      }
                                    }
                                  },
                            child: Text(saving ? 'Saving…' : 'Save event'))
                      ]));
            }));
    try {
      await Navigator.of(context).push(route);
      await route.completed;
    } finally {
      for (final controller in fields.values) {
        controller.dispose();
      }
      editing = false;
    }
    if (mounted) await load();
  }

  Future<void> greeting(Map<String, dynamic> suggestion) async {
    editing = true;
    final text =
        TextEditingController(text: suggestion['message'] as String? ?? '');
    int? recipient = people.any((p) => p['userId'] == suggestion['personId'])
        ? suggestion['personId'] as int?
        : null;
    bool sending = false;
    String? failure;
    final route = DialogRoute<void>(
        context: context,
        builder: (dialogContext) => StatefulBuilder(
            builder: (context, refresh) => PopScope(
                canPop: !sending,
                child: AlertDialog(
                    title: const Text('Review greeting'),
                    content: SizedBox(
                        width: 440,
                        child: SingleChildScrollView(
                            child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                              Text(
                                  '${suggestion['name']} · ${formatDate(suggestion['date'])}'),
                              const SizedBox(height: 16),
                              if (failure != null)
                                Text(failure!,
                                    style: TextStyle(
                                        color: Theme.of(context)
                                            .colorScheme
                                            .error)),
                              DropdownButtonFormField<int>(
                                  initialValue: recipient,
                                  isExpanded: true,
                                  decoration: const InputDecoration(
                                      labelText: 'Send to'),
                                  items: people
                                      .map((p) => DropdownMenuItem(
                                          value: p['userId'] as int,
                                          child: Text('${p['name']}',
                                              overflow: TextOverflow.ellipsis)))
                                      .toList(),
                                  onChanged: sending
                                      ? null
                                      : (value) =>
                                          refresh(() => recipient = value)),
                              const SizedBox(height: 16),
                              TextField(
                                  controller: text,
                                  maxLines: 5,
                                  maxLength: 4000,
                                  enabled: !sending,
                                  decoration: const InputDecoration(
                                      labelText: 'Message',
                                      border: OutlineInputBorder())),
                              if (people.isEmpty)
                                const Text(
                                    'Add a registered person to your relationships to send. You can copy the message.')
                            ]))),
                    actions: [
                      TextButton(
                          onPressed: sending
                              ? null
                              : () async {
                                  await Clipboard.setData(
                                      ClipboardData(text: text.text));
                                  notice('Greeting copied.');
                                },
                          child: const Text('Copy')),
                      TextButton(
                          onPressed: sending
                              ? null
                              : () => Navigator.pop(dialogContext),
                          child: const Text('Cancel')),
                      FilledButton(
                          onPressed: sending || recipient == null
                              ? null
                              : () async {
                                  if (text.text.trim().isEmpty) {
                                    refresh(() => failure = 'Write a message.');
                                    return;
                                  }
                                  refresh(() => sending = true);
                                  try {
                                    final result = await widget.api
                                        .sendCalendarGreeting(suggestion,
                                            recipient!, text.text.trim());
                                    if (dialogContext.mounted) {
                                      Navigator.pop(dialogContext);
                                    }
                                    notice(result['alreadySent'] == true
                                        ? 'Greeting already sent for this occasion.'
                                        : 'Greeting sent as a direct message.');
                                  } catch (e) {
                                    if (context.mounted) {
                                      refresh(() => failure = '$e');
                                    }
                                  } finally {
                                    if (context.mounted) {
                                      refresh(() => sending = false);
                                    }
                                  }
                                },
                          child: Text(sending ? 'Sending…' : 'Send greeting'))
                    ]))));
    try {
      await Navigator.of(context).push(route);
      await route.completed;
    } finally {
      text.dispose();
      editing = false;
    }
  }

  Future<void> startCall(Map<String, dynamic> event, String type) async {
    final target = await widget.api.calendarCallOptions(event['id'] as String);
    if (mounted) {
      await Navigator.push(
          context,
          MaterialPageRoute<void>(
              builder: (_) => CommunicationCallScreen(
                  api: widget.api,
                  scope: target['scope'] as String,
                  target: (target['targetId'] as num).toInt(),
                  type: type)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final sourceKeys = events
        .map((e) => (e['data'] as Map)['sourceKey'])
        .whereType<String>()
        .toSet();
    final derived = suggestions
        .where((s) =>
            !sourceKeys.contains(s['key']) &&
            !(s['key'] as String).startsWith('event-'))
        .toList();
    final filtered = suggestions
        .where((s) => selected.isEmpty || s['date'] == selected)
        .toList();
    final days = DateTime(month.year, month.month + 1, 0).day,
        offset = month.weekday % 7;
    return Scaffold(
        appBar: AppBar(title: const Text('Calendar'), actions: [
          IconButton(
              tooltip: 'Refresh',
              onPressed: busy ? null : load,
              icon: const Icon(Icons.refresh)),
          IconButton(
              tooltip: 'Add event',
              onPressed: busy ? null : () => edit(),
              icon: const Icon(Icons.add))
        ]),
        body: RefreshIndicator(
            onRefresh: load,
            child: ListView(padding: const EdgeInsets.all(16), children: [
              Row(children: [
                IconButton(
                    tooltip: 'Previous month',
                    onPressed: busy
                        ? null
                        : () {
                            setState(() {
                              month = DateTime(month.year, month.month - 1);
                              selected = '';
                            });
                            load();
                          },
                    icon: const Icon(Icons.chevron_left)),
                Expanded(
                    child: Text(
                        formatMonth(month),
                        textAlign: TextAlign.center,
                        style: Theme.of(context).textTheme.titleLarge)),
                IconButton(
                    tooltip: 'Next month',
                    onPressed: busy
                        ? null
                        : () {
                            setState(() {
                              month = DateTime(month.year, month.month + 1);
                              selected = '';
                            });
                            load();
                          },
                    icon: const Icon(Icons.chevron_right))
              ]),
              if (error != null)
                Card(
                    child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(children: [
                          Text(error!),
                          TextButton(
                              onPressed: load, child: const Text('Retry'))
                        ]))),
              if (loading) const LinearProgressIndicator(),
              Row(
                  children: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
                      .map((d) => Expanded(
                          child: Text(d,
                              textAlign: TextAlign.center,
                              style: Theme.of(context).textTheme.labelSmall)))
                      .toList()),
              GridView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 7, childAspectRatio: .9),
                  itemCount: offset + days,
                  itemBuilder: (context, index) {
                    if (index < offset) return const SizedBox();
                    final number = index - offset + 1,
                        date = calendarDate(
                            DateTime(month.year, month.month, number));
                    final count = events
                            .where((e) => (e['dates'] as List).contains(date))
                            .length +
                        derived.where((s) => s['date'] == date).length;
                    return Padding(
                        padding: const EdgeInsets.all(2),
                        child: Semantics(
                            label: '${formatDate(date)}, $count events',
                            child: OutlinedButton(
                                style: OutlinedButton.styleFrom(
                                    padding: EdgeInsets.zero,
                                    backgroundColor: selected == date
                                        ? Theme.of(context)
                                            .colorScheme
                                            .secondaryContainer
                                        : null),
                                onPressed: () => setState(() =>
                                    selected = selected == date ? '' : date),
                                child: Column(
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    children: [
                                      Text('$number'),
                                      if (count > 0)
                                        Text('• $count',
                                            style:
                                                const TextStyle(fontSize: 10))
                                    ]))));
                  }),
              Row(children: [
                Expanded(
                    child: Text(selected.isEmpty ? 'This month' : formatDate(selected),
                        style: Theme.of(context).textTheme.titleMedium)),
                if (selected.isNotEmpty)
                  TextButton(
                      onPressed: () => setState(() => selected = ''),
                      child: const Text('Show month'))
              ]),
              for (final event in events)
                for (final date in event['dates'] as List)
                  if (selected.isEmpty || date == selected)
                    eventCard(event, '$date'),
              if (!loading && events.isEmpty && filtered.isEmpty)
                Card(
                    child: Padding(
                        padding: const EdgeInsets.all(20),
                        child: Column(children: [
                          const Text('No events yet'),
                          const Text(
                              'Saved relationship dates appear as private suggestions.'),
                          TextButton(
                              onPressed: () => edit(),
                              child: const Text('Add event'))
                        ]))),
              if (filtered.isNotEmpty)
                Padding(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    child: Text('Occasions & greetings',
                        style: Theme.of(context).textTheme.titleMedium)),
              for (final suggestion in filtered)
                Card(
                    child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                  '${calendarKinds[suggestion['kind']]} · ${formatDate(suggestion['date'])}',
                                  style:
                                      Theme.of(context).textTheme.labelSmall),
                              Text('${suggestion['name']}',
                                  style:
                                      Theme.of(context).textTheme.titleMedium),
                              const SizedBox(height: 8),
                              Text('${suggestion['message']}'),
                              Wrap(spacing: 8, children: [
                                TextButton(
                                    onPressed: busy
                                        ? null
                                        : () => greeting(suggestion),
                                    child: const Text('Review greeting')),
                                if (!(suggestion['key'] as String)
                                        .startsWith('event-') &&
                                    !sourceKeys.contains(suggestion['key']))
                                  TextButton(
                                      onPressed: busy
                                          ? null
                                          : () => edit(suggestion: suggestion),
                                      child: const Text('Customize date'))
                              ])
                            ]))),
            ])));
  }

  Widget eventCard(Map<String, dynamic> event, String date) {
    final data = event['data'] as Map;
    final id = event['id'] as String,
        version = (event['version'] as num).toInt();
    return Card(
        child: Padding(
            padding: const EdgeInsets.all(16),
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(
                  '${calendarKinds[data['kind']]} · ${event['canEdit'] == true ? 'Your event' : event['response']}',
                  style: Theme.of(context).textTheme.labelSmall),
              Text('${data['title']}',
                  style: Theme.of(context).textTheme.titleMedium),
              Text(
                  '${formatDate(date)} · ${data['time'] ?? 'All day'} (${data['zone']})${data['yearly'] == true ? ' · Yearly' : ''}'),
              if ((data['details'] ?? '').toString().isNotEmpty)
                Text('${data['details']}'),
              if ((data['location'] ?? '').toString().isNotEmpty)
                Text('${data['location']}'),
              Text((event['responses'] as Map)
                  .entries
                  .map((e) => '${e.value} ${e.key.toString().toLowerCase()}')
                  .join(' · ')),
              Wrap(spacing: 6, children: [
                if (event['canEdit'] == true) ...[
                  TextButton(
                      onPressed: busy ? null : () => edit(event: event),
                      child: const Text('Edit')),
                  if (data['personId'] != null || data['circleId'] != null)
                    TextButton(
                        onPressed: busy
                            ? null
                            : () => act(() async {
                                  final result = await widget.api
                                      .inviteCalendarEvent(id, version);
                                  notice('${result['sent']} invitations sent.');
                                }),
                        child: const Text('Send invitations')),
                  TextButton(
                      onPressed: busy
                          ? null
                          : () async {
                              final yes = await showDialog<bool>(
                                  context: context,
                                  builder: (c) => AlertDialog(
                                          title: const Text('Delete event?'),
                                          content: const Text(
                                              'This also removes its invitations.'),
                                          actions: [
                                            TextButton(
                                                onPressed: () =>
                                                    Navigator.pop(c, false),
                                                child: const Text('Cancel')),
                                            FilledButton(
                                                onPressed: () =>
                                                    Navigator.pop(c, true),
                                                child: const Text('Delete'))
                                          ]));
                              if (yes == true) {
                                await act(() => widget.api
                                    .deleteCalendarEvent(id, version));
                              }
                            },
                      child: const Text('Delete'))
                ] else
                  for (final response in {
                    'GOING': 'Going',
                    'MAYBE': 'Maybe',
                    'DECLINED': 'Not going'
                  }.entries)
                    OutlinedButton(
                        onPressed: busy
                            ? null
                            : () => act(() async {
                                  await widget.api
                                      .respondCalendarEvent(id, response.key);
                                }),
                        child: Text(
                            '${event['response'] == response.key ? '✓ ' : ''}${response.value}')),
                TextButton(
                    onPressed: busy
                        ? null
                        : () => act(() async {
                              final bytes =
                                  await widget.api.exportCalendarEvent(id);
                              await FilePicker.platform.saveFile(
                                  dialogTitle: 'Save calendar event',
                                  fileName: 'myaaptha-event.ics',
                                  bytes: bytes);
                            }),
                    child: const Text('Export event')),
                if (data['kind'] == 'MEETING' &&
                    (data['circleId'] != null || data['personId'] != null) &&
                    event['response'] != 'DECLINED') ...[
                  TextButton(
                      onPressed: busy
                          ? null
                          : () => act(() => startCall(event, 'AUDIO')),
                      child: const Text('Voice meeting')),
                  TextButton(
                      onPressed: busy
                          ? null
                          : () => act(() => startCall(event, 'VIDEO')),
                      child: const Text('Video meeting'))
                ],
              ]),
              if (data['kind'] == 'MEETING' && data['circleId'] != null)
                const Text('Circle calls: up to 8 participants',
                    style: TextStyle(fontSize: 11))
            ])));
  }
}
