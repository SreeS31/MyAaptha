import 'package:myaaptha_mobile/core/models/date_display.dart';
import 'package:flutter/material.dart';
import 'package:myaaptha_mobile/core/config/app_config.dart';
import 'package:myaaptha_mobile/core/network/api_client.dart';
import 'package:myaaptha_mobile/core/network/myaaptha_api.dart';
import 'package:myaaptha_mobile/features/auth/data/session_refresher.dart';

class PrivateSharingScreen extends StatefulWidget {
  const PrivateSharingScreen(
      {super.key, required this.api, required this.area});
  final MyAapthaApi api;
  final String area;
  @override
  State<PrivateSharingScreen> createState() => _SharingState();
}

class _SharingState extends State<PrivateSharingScreen> {
  late final client = ApiClient(
      baseUrl: AppConfig.apiBaseUrl,
      accessTokenProvider: () =>
          SessionRefresher.shared.accessToken(widget.api.session));
  List<Map<String, dynamic>> options = [],
      people = [],
      sent = [],
      received = [];
  String? selected, recipient, error;
  bool busy = true;
  Map<String, dynamic>? detail;
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<dynamic> result(Future<ApiResponse> call) async {
    final r = await call;
    if (!r.isSuccess) {
      throw Exception('Access unavailable. Please refresh and try again.');
    }
    return r.statusCode == 204 ? null : r.decodeJson();
  }

  List<Map<String, dynamic>> rows(dynamic value) =>
      (value as List).map((v) => Map<String, dynamic>.from(v as Map)).toList();
  Future<void> load() async {
    if (mounted) setState(() => busy = true);
    try {
      final all = await Future.wait([
        result(client.get('/api/private-shares/options?area=${widget.area}')),
        result(client.get('/api/network/relationships')),
        result(client.get('/api/private-shares')),
        result(client.get('/api/private-shares?received=true')),
        result(client.get('/api/network/shared-trees?view=ALL'))
      ]);
      if (!mounted) return;
      setState(() {
        options = rows(all[0]);
        final choices = <int, Map<String, dynamic>>{};
        for (final row in rows(all[1])) {
          final p = Map<String, dynamic>.from(row['person'] as Map);
          if (p['accountStatus'] == 'ACTIVE' &&
              p['identityType'] != 'MANAGED') {
            choices[p['id'] as int] = p;
          }
        }
        final shared = Map<String, dynamic>.from(all[4] as Map);
        for (final item in shared['items'] as List? ?? []) {
          final p = Map<String, dynamic>.from((item as Map)['owner'] as Map);
          if (p['accountStatus'] == 'ACTIVE' &&
              p['identityType'] != 'MANAGED') {
            choices.putIfAbsent(p['id'] as int, () => p);
          }
        }
        people = choices.values.toList();
        sent = rows(all[2])
            .where((g) => (g['type'] as String).startsWith(widget.area))
            .toList();
        received = rows(all[3])
            .where((g) => (g['type'] as String).startsWith(widget.area))
            .toList();
        error = null;
      });
    } catch (e) {
      if (mounted) setState(() => error = '$e');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> act(Future<void> Function() call) async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await call();
      await load();
    } catch (e) {
      if (mounted) setState(() => error = '$e');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget values(dynamic value) {
    if (value is Map) {
      return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final entry in value.entries)
          if (!['id', 'version', 'relationshipId'].contains(entry.key))
            Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                          '${entry.key}'.replaceAllMapped(
                              RegExp('[A-Z]'), (m) => ' ${m[0]}'),
                          style: Theme.of(context).textTheme.labelSmall),
                      values(entry.value is String && ['collectedOn','startDate','dateOfBirth','dateOfDeath'].contains(entry.key)?formatDate(entry.value):entry.value is String && ['occurredAt','createdAt','updatedAt'].contains(entry.key)?formatDateTime(entry.value):entry.value)
                    ]))
      ]);
    }
    if (value is List) {
      return Column(children: [
        for (final item in value)
          Card(
              child: Padding(
                  padding: const EdgeInsets.all(12), child: values(item)))
      ]);
    }
    return Text(value == null || value == '' ? 'Not added' : '$value');
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Private sharing')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        const Text(
            'Private by default. Share one record with one person, read-only. No circles, groups or editing access.'),
        if (busy) const LinearProgressIndicator(),
        if (error != null)
          Text(error!, style: const TextStyle(color: Colors.red)),
        DropdownButtonFormField<String>(
            initialValue: selected,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Saved record'),
            items: options
                .map((o) => DropdownMenuItem(
                    value: '${o['type']}:${o['id']}',
                    child:
                        Text('${o['title']}', overflow: TextOverflow.ellipsis)))
                .toList(),
            onChanged: busy ? null : (v) => setState(() => selected = v)),
        DropdownButtonFormField<String>(
            initialValue: recipient,
            isExpanded: true,
            decoration:
                const InputDecoration(labelText: 'One registered person'),
            items: people
                .map((p) => DropdownMenuItem(
                    value: '${p['id']}',
                    child: Text('${p['displayName']}',
                        overflow: TextOverflow.ellipsis)))
                .toList(),
            onChanged: busy ? null : (v) => setState(() => recipient = v)),
        FilledButton(
            onPressed: busy || selected == null || recipient == null
                ? null
                : () => act(() async {
                      final choice = options.firstWhere(
                          (o) => '${o['type']}:${o['id']}' == selected);
                      await result(client.post('/api/private-shares', {
                        'type': choice['type'],
                        'resourceId': choice['id'],
                        'recipientUserId': int.parse(recipient!)
                      }));
                    }),
            child: const Text('Share read-only')),
        Text('Shared by you', style: Theme.of(context).textTheme.titleMedium),
        if (sent.isEmpty) const Text('No records shared.'),
        for (final g in sent)
          ListTile(
              title: Text('${g['recipientName']}'),
              subtitle: Text('${g['type']}'.replaceAll('_', ' ')),
              trailing: TextButton(
                  onPressed: busy
                      ? null
                      : () => act(() async {
                            await result(client
                                .delete('/api/private-shares/${g['id']}'));
                            detail = null;
                          }),
                  child: const Text('Revoke'))),
        Text('Shared with you', style: Theme.of(context).textTheme.titleMedium),
        if (received.isEmpty) const Text('No records shared with you.'),
        for (final g in received)
          ListTile(
              title: Text('${g['ownerName']}'),
              subtitle: Text('${g['type']}'.replaceAll('_', ' ')),
              onTap: busy
                  ? null
                  : () => act(() async {
                        final data = await result(
                            client.get('/api/private-shares/${g['id']}'));
                        if (mounted) {
                          setState(() =>
                              detail = Map<String, dynamic>.from(data as Map));
                        }
                      })),
        if (detail != null)
          Card(
              child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Read-only',
                            style: Theme.of(context).textTheme.titleMedium),
                        values(detail!['data']),
                        TextButton(
                            onPressed: () => setState(() => detail = null),
                            child: const Text('Close record'))
                      ])))
      ]));
}
