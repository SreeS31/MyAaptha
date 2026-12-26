import 'package:flutter/material.dart';

typedef PendingMember = ({int id, String name, String relation});

bool isPendingMember(Object? status, Object? identity) =>
    status == 'INVITED' && identity != 'MANAGED';

class PendingTreeMembers extends StatelessWidget {
  const PendingTreeMembers(
      {super.key, required this.members, required this.reveal});
  final Iterable<PendingMember> members;
  final ValueChanged<int> reveal;

  @override
  Widget build(BuildContext context) {
    final unique = {for (final member in members) member.id: member};
    if (unique.isEmpty) return const SizedBox.shrink();
    return TextButton.icon(
      icon: const Icon(Icons.pending_outlined),
      label: Text('Not joined yet (${unique.length})'),
      onPressed: () async {
        var query = '';
        final id = await showModalBottomSheet<int>(
          context: context,
          isScrollControlled: true,
          useSafeArea: true,
          builder: (sheet) => Padding(
            padding:
                EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(sheet).bottom),
            child: FractionallySizedBox(
                heightFactor: .8,
                child: StatefulBuilder(
                  builder: (context, update) {
                    final rows = unique.values
                        .where((m) =>
                            m.name.toLowerCase().contains(query) ||
                            m.relation.toLowerCase().contains(query))
                        .toList();
                    return Column(children: [
                      Padding(
                          padding: const EdgeInsets.all(12),
                          child: TextField(
                            decoration: const InputDecoration(
                                labelText: 'Find by name or relationship',
                                prefixIcon: Icon(Icons.search)),
                            onChanged: (text) =>
                                update(() => query = text.trim().toLowerCase()),
                          )),
                      Expanded(
                          child: rows.isEmpty
                              ? const Center(child: Text('No matches'))
                              : ListView.builder(
                                  itemCount: rows.length,
                                  itemBuilder: (context, index) {
                                    final row = rows[index];
                                    return ListTile(
                                      title: Text(row.name),
                                      subtitle: row.relation.isEmpty
                                          ? null
                                          : Text(row.relation),
                                      trailing: const Icon(Icons.my_location),
                                      onTap: () => Navigator.pop(sheet, row.id),
                                    );
                                  },
                                )),
                    ]);
                  },
                )),
          ),
        );
        if (id != null && context.mounted) reveal(id);
      },
    );
  }
}
