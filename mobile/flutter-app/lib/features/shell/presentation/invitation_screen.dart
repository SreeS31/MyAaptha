import 'package:flutter/material.dart';
import '../../../core/models/network_models.dart';
import '../../../core/network/myaaptha_api.dart';

class InvitationScreen extends StatefulWidget {
  const InvitationScreen(
      {super.key,
      required this.api,
      required this.contacts,
      required this.trees});
  final MyAapthaApi api;
  final VoidCallback contacts, trees;
  @override
  State<InvitationScreen> createState() => _InvitationState();
}

class _InvitationState extends State<InvitationScreen> {
  bool loading = true, failed = false, joined = false;
  String search = '';
  List<({Person person, Set<String> groups})> entries = [];
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    setState(() {
      loading = true;
      failed = false;
    });
    try {
      final viewer = (await widget.api.sessionProfile())['id'] as int;
      final people = <int, Person>{};
      final groups = <int, Set<String>>{};
      void add(Person person, String group) {
        if (person.id == viewer ||
            person.identityType == 'MANAGED' ||
            !const {'ACTIVE', 'INVITED'}.contains(person.accountStatus)) {
          return;
        }
        if (people[person.id]?.accountStatus != 'ACTIVE') {
          people[person.id] = person;
        }
        (groups[person.id] ??= <String>{}).add(group);
      }

      for (final row in await widget.api.relationships()) {
        add(row.person, row.type);
      }
      for (final circle in await widget.api.circles()) {
        if (circle.currentUserAdmin) {
          for (final member in circle.members) {
            add(member.person, circle.name);
          }
        }
      }
      if (!mounted) return;
      setState(() {
        entries = [
          for (final p in people.values) (person: p, groups: groups[p.id]!)
        ];
        entries.sort(
            (a, b) => a.person.displayName.compareTo(b.person.displayName));
        joined = entries.isNotEmpty &&
            entries.every((e) => e.person.accountStatus == 'ACTIVE');
      });
    } catch (_) {
      if (mounted) setState(() => failed = true);
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final active =
        entries.where((e) => e.person.accountStatus == 'ACTIVE').length;
    final shown = entries
        .where((e) =>
            (e.person.accountStatus == 'ACTIVE') == joined &&
            [e.person.displayName, ...e.groups]
                .any((s) => s.toLowerCase().contains(search)))
        .toList();
    return Scaffold(
        appBar: AppBar(title: const Text('Invitations'), actions: [
          IconButton(
              tooltip: 'Refresh status',
              onPressed: loading ? null : load,
              icon: const Icon(Icons.refresh)),
        ]),
        body: SafeArea(
            child: loading
                ? const Center(child: CircularProgressIndicator())
                : failed
                    ? Center(
                        child: TextButton(
                            onPressed: load,
                            child: const Text(
                                'Could not load invitations. Try again')))
                    : ListView.builder(
                        padding: const EdgeInsets.all(16),
                        itemCount: shown.length + 1,
                        itemBuilder: (context, index) {
                          if (index == 0) {
                            return Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                      'Your relationships and circles you manage. Pending means the person has not joined yet.'),
                                  Wrap(spacing: 8, children: [
                                    ChoiceChip(
                                        label: Text(
                                            'Pending (${entries.length - active})'),
                                        selected: !joined,
                                        onSelected: (_) =>
                                            setState(() => joined = false)),
                                    ChoiceChip(
                                        label: Text('Joined ($active)'),
                                        selected: joined,
                                        onSelected: (_) =>
                                            setState(() => joined = true)),
                                  ]),
                                  TextFormField(
                                      initialValue: search,
                                      decoration: const InputDecoration(
                                          labelText:
                                              'Name, relationship or circle',
                                          prefixIcon: Icon(Icons.search)),
                                      onChanged: (v) => setState(() =>
                                          search = v.trim().toLowerCase())),
                                  Wrap(children: [
                                    TextButton(
                                        onPressed: widget.trees,
                                        child:
                                            const Text('See my shared trees')),
                                    TextButton(
                                        onPressed: widget.contacts,
                                        child: const Text(
                                            'Choose contacts to add')),
                                  ]),
                                  if (shown.isEmpty)
                                    const Text('No people in this list.'),
                                ]);
                          }
                          final row = shown[index - 1];
                          return ListTile(
                              leading: Icon(joined
                                  ? Icons.check_circle_outline
                                  : Icons.schedule),
                              title: Text(row.person.displayName),
                              subtitle: Text(row.groups.join(' / ')));
                        })));
  }
}
