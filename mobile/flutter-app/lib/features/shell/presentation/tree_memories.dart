import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import '../../../core/models/date_display.dart';
import '../../../core/network/myaaptha_api.dart';

class TreeMemories extends StatefulWidget {
  const TreeMemories({super.key, required this.api, required this.personId,
    required this.name, this.ownerId});

  final MyAapthaApi api;
  final int personId;
  final String name;
  final int? ownerId;

  @override
  State<TreeMemories> createState() => _TreeMemoriesState();
}

class _TreeMemoriesState extends State<TreeMemories> {
  final note = TextEditingController();
  final memories = <Map<String, dynamic>>[];
  PlatformFile? attachment;
  bool busy = false;
  bool loaded = false;
  String error = '';

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    note.dispose();
    super.dispose();
  }

  Future<void> run(Future<void> Function() action) async {
    if (busy) return;
    setState(() {
      busy = true;
      error = '';
    });
    try {
      await action();
    } catch (exception) {
      if (mounted) setState(() => error = exception.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> load() => run(() async {
    final rows = await widget.api.personMemories(widget.personId);
    if (!mounted) return;
    memories.clear();
    memories.addAll(rows);
    loaded = true;
  });

  Future<void> pick() => run(() async {
    final result = await FilePicker.platform.pickFiles(withData: true);
    if (!mounted || result == null) return;
    final file = result.files.single;
    if (file.bytes == null || file.size == 0 || file.size > 25 * 1024 * 1024) {
      error = 'Choose a non-empty file up to 25 MB.';
      return;
    }
    attachment = file;
  });

  Future<void> save() => run(() async {
    if (note.text.trim().isEmpty && attachment == null) {
      error = 'Write a memory or choose a file.';
      return;
    }
    final saved = await widget.api.savePersonMemory(widget.personId, note.text,
        treeOwnerId: widget.ownerId, bytes: attachment?.bytes, fileName: attachment?.name);
    if (!mounted) return;
    memories.insert(0, saved);
    note.clear();
    attachment = null;
    FocusScope.of(context).unfocus();
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Saved privately')));
  });

  Future<void> share(Map<String, dynamic> memory) async {
    const audiences = {
      'FRIENDS': 'Friends', 'RELATIVES': 'Relatives',
      'CLOSE_FRIENDS': 'Close friends', 'RELATIONSHIPS': 'All relationships',
    };
    final audience = await showDialog<String>(context: context, builder: (dialog) =>
      SimpleDialog(title: const Text('Share a copy to your feed'), children: [
        Padding(padding: const EdgeInsets.symmetric(horizontal: 24),
          child: Text('Includes the name ${widget.name}, the story and any attachment. Manage the copy in My posts.')),
        for (final entry in audiences.entries)
          SimpleDialogOption(onPressed: () => Navigator.pop(dialog, entry.key),
            child: Text('Share with ${entry.value}')),
        SimpleDialogOption(onPressed: () => Navigator.pop(dialog), child: const Text('Cancel')),
      ]));
    if (!mounted || audience == null) return;
    await run(() async {
      final caption = ['Memory of ${widget.name}', memory['title'], memory['note']]
          .whereType<String>().where((text) => text.trim().isNotEmpty).join('\n');
      if (caption.length > 4000) {
        error = 'This memory exceeds the 4,000-character feed limit.';
        return;
      }
      final bytes = memory['mediaUrl'] == null ? null :
          await widget.api.socialMedia('/api/people/${widget.personId}/memories/${memory['id']}/media');
      if (!mounted) return;
      await widget.api.createSocialPost(caption, audience, bytes: bytes,
          fileName: bytes == null ? null : memory['mediaName'] as String? ?? 'memory');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Shared with ${audiences[audience]}')));
      }
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text('Memories of ${widget.name}')),
    body: SafeArea(child: ListView(padding: const EdgeInsets.all(16), children: [
      if (busy) const LinearProgressIndicator(),
      if (error.isNotEmpty) Text(error, style: TextStyle(color: Theme.of(context).colorScheme.error)),
      if (!loaded && !busy) TextButton(onPressed: load, child: const Text('Retry')),
      if (loaded) ...[
        TextField(controller: note, enabled: !busy, minLines: 3, maxLines: 8,
          decoration: const InputDecoration(labelText: 'Write a memory')),
        if (attachment == null)
          TextButton(onPressed: busy ? null : pick, child: const Text('Choose attachment'))
        else
          ListTile(title: Text(attachment!.name), trailing: IconButton(
            tooltip: 'Remove attachment', icon: const Icon(Icons.close),
            onPressed: busy ? null : () => setState(() => attachment = null))),
        FilledButton(onPressed: busy ? null : save, child: const Text('Save privately')),
        const Divider(height: 32),
        for (final memory in memories)
          Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(
            crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(formatDateTime(memory['createdAt'])),
              if (memory['title'] != null) Text(memory['title']),
              if (memory['note'] != null) Text(memory['note']),
              if (memory['mediaUrl'] != null) Text(memory['mediaName'] ?? 'Attachment'),
              TextButton(onPressed: busy ? null : () => share(memory), child: const Text('Share memory')),
            ]))),
      ],
    ])),
  );
}
