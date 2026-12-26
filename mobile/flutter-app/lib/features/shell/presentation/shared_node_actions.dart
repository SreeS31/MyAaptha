import 'package:flutter/material.dart';
import '../../../core/network/myaaptha_api.dart';
import '../../../core/models/network_models.dart';
import 'iso_date_field.dart';

class SharedNodeActions extends StatefulWidget {
  const SharedNodeActions(
      {super.key,
      required this.api,
      required this.owner,
      required this.person,
      required this.viewer,
      this.onDatesSaved,
      this.relationship});
  final VoidCallback? onDatesSaved;
  final MyAapthaApi api;
  final int owner, person, viewer;
  final int? relationship;
  @override
  State<SharedNodeActions> createState() => _SharedNodeActionsState();
}

class _SharedNodeActionsState extends State<SharedNodeActions> {
  static const labels = {
    'birth': 'Birthday',
    'anniversary': 'Anniversary',
    'remembrance': 'Remembrance date'
  };
  final dates = {for (final key in labels.keys) key: TextEditingController()};
  Map<String, dynamic>? previous, profile;
  List<CircleModel>? circles;
  bool busy = false;
  String message = '';
  @override
  void dispose() {
    for (final field in dates.values) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> perform(Future<void> Function() action) async {
    if (busy) return;
    setState(() {
      busy = true;
      message = '';
    });
    try {
      await action();
    } catch (e) {
      message = e.toString();
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) =>
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Wrap(spacing: 8, children: [
          OutlinedButton(
              onPressed: busy
                  ? null
                  : () => perform(() async {
                        profile = profile == null
                            ? await widget.api.sharedPerson(widget.person)
                            : null;
                      }),
              child: const Text('Full profile')),
          if (widget.relationship != null)
            OutlinedButton(
                onPressed: busy
                    ? null
                    : () => perform(() async {
                          if (previous != null) {
                            previous = null;
                            return;
                          }
                          final result = await widget.api.sharedTreeDates(
                              widget.owner, widget.relationship!);
                          if (!mounted) return;
                          previous = result;
                          for (final key in dates.keys) {
                            dates[key]!.text = result[key] ?? '';
                          }
                        }),
                child: const Text('Quick edit')),
          if (widget.viewer != widget.person)
            OutlinedButton(
                onPressed: busy
                    ? null
                    : () => perform(() async {
                          circles = circles == null
                              ? (await widget.api.circles())
                                  .where((c) =>
                                      c.currentUserAdmin &&
                                      !c.members.any(
                                          (m) => m.person.id == widget.person))
                                  .toList()
                              : null;
                        }),
                child: const Text('+ Circle')),
        ]),
        if (busy) const LinearProgressIndicator(),
        if (message.isNotEmpty) Text(message),
        if (profile != null)
          for (final key in [
            'displayName',
            'gender',
            'location',
            'jobTitle',
            'employer',
            'institution',
            'bio'
          ])
            if ((profile![key] ?? '').toString().isNotEmpty)
              Text(profile![key].toString()),
        if (previous != null) ...[
          const Text(
              'Members who can see this person will see these tree dates in Calendar.'),
          for (final entry in labels.entries)
            IsoDateField(controller: dates[entry.key]!, label: entry.value),
          FilledButton(
              onPressed: busy
                  ? null
                  : () => perform(() async {
                        await widget.api.updateTreeDates(
                            widget.owner,
                            widget.relationship!,
                            previous!,
                            dates.map((k, v) => MapEntry(k, v.text)));
                        widget.onDatesSaved?.call();
                        message = 'Tree dates saved.';
                        previous = null;
                      }),
              child: const Text('Save tree dates'))
        ],
        if (circles != null && circles!.isEmpty)
          const Text('No other circles you manage are available.'),
        for (final circle in circles ?? <CircleModel>[])
          OutlinedButton(
              onPressed: busy
                  ? null
                  : () => perform(() async {
                        await widget.api.addTreePersonToCircle(
                            widget.owner, widget.person, circle.id);
                        message = 'Added to circle.';
                        circles = null;
                      }),
              child: Text('Add to ${circle.name}')),
      ]);
}
