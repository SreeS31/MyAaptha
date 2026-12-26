import '../../../core/models/family_explorer.dart';
import '../../../core/models/family_perspective.dart';
import '../../../core/models/network_models.dart';
import 'pending_tree_members.dart';
import 'dart:math' as math;
import '../../../core/models/mother_tongues.dart';
import 'package:myaaptha_mobile/core/models/shared_family_layout.dart';
import 'package:flutter/material.dart';
import 'package:myaaptha_mobile/core/config/app_config.dart';
import 'package:myaaptha_mobile/core/network/api_client.dart';
import 'package:myaaptha_mobile/core/network/myaaptha_api.dart';
import 'package:myaaptha_mobile/features/auth/data/session_refresher.dart';
import 'shared_tree_relationship_form.dart';
import 'tree_memories.dart';
import 'shared_node_actions.dart';

/// Uses only the server's audience-filtered projection, never private owner rows.
class SharedRelationshipTreesScreen extends StatefulWidget {
  const SharedRelationshipTreesScreen(
      {super.key, required this.api, this.onMessage});
  final MyAapthaApi api;
  final void Function(Map<String, dynamic>, int)? onMessage;
  @override
  State<SharedRelationshipTreesScreen> createState() => _SharedTreesState();
}

class _SharedTreesState extends State<SharedRelationshipTreesScreen> {
  late final client = ApiClient(
      baseUrl: AppConfig.apiBaseUrl,
      accessTokenProvider: () =>
          SessionRefresher.shared.accessToken(widget.api.session));
  String view = 'ALL', error = '', labelLanguage = 'en';
  bool busy = false;
  List<dynamic> items = [];
  int? next, viewerId;
  Map<String, dynamic>? tree;
  @override
  void initState() {
    super.initState();
    load();
    widget.api.motherTongue().then((value) {
      if (mounted && value != null) setState(() => labelLanguage = value);
    }).catchError((Object _) {});
    get('/api/auth/me').then((me) {
      if (mounted) setState(() => viewerId = (me['id'] as num?)?.toInt());
    }).catchError((Object _) {});
  }

  Future<Map<String, dynamic>> get(String path) async {
    final r = await client.get(path);
    if (!r.isSuccess) {
      throw Exception('Could not load shared trees. Please retry.');
    }
    return Map<String, dynamic>.from(r.decodeJson() as Map);
  }

  Future<void> load({bool more = false}) async {
    setState(() {
      busy = true;
      error = '';
      if (!more) tree = null;
    });
    try {
      final r = await get(
          '/api/network/shared-trees?view=$view&afterId=${more ? next : 0}');
      if (mounted) {
        setState(() {
          items = [if (more) ...items, ...r['items'] as List];
          next = r['nextCursor'] as int?;
        });
      }
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> open(int id) async {
    if (tree?['owner']['id'] == id) {
      setState(() => tree = null);
      return;
    }
    setState(() {
      busy = true;
      error = '';
      tree = null;
    });
    try {
      final r = await get(
          '/api/network/shared-trees/$id?publicOnly=${view == 'PUBLIC'}');
      if (mounted) setState(() => tree = r);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> addRelationship([int? anchorId]) async {
    final current = tree;
    if (current == null ||
        viewerId == null ||
        current['canAddRelationships'] != true) {
      return;
    }
    final owner = (current['owner']['id'] as num).toInt();
    final added = await showDialog<bool>(
        context: context,
        builder: (_) => SharedTreeRelationshipForm(
            tree: current,
            anchorId: anchorId,
            viewerId: viewerId!,
            onSave: (body) async {
              final response = await client.post(
                  '/api/network/shared-trees/$owner/relationships', body);
              if (!response.isSuccess) {
                final data = response.decodeJson();
                throw Exception(data is Map
                    ? data['message'] ?? 'Could not add relationship.'
                    : 'Could not add relationship.');
              }
            }));
    if (added == true && mounted) {
      setState(() => tree = null);
      await open(owner);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
            content: Text('Relationship added to this shared tree.')));
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Shared trees')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        DropdownButtonFormField<String>(
            initialValue: view,
            decoration: const InputDecoration(labelText: 'Show'),
            items: const [
              DropdownMenuItem(value: 'ALL', child: Text('All shared trees')),
              DropdownMenuItem(value: 'RELATIVES', child: Text('Relatives')),
              DropdownMenuItem(value: 'FRIENDS', child: Text('Friends')),
              DropdownMenuItem(value: 'PUBLIC', child: Text('Public'))
            ],
            onChanged: busy
                ? null
                : (v) {
                    setState(() => view = v!);
                    load();
                  }),
        const Padding(
            padding: EdgeInsets.symmetric(vertical: 12),
            child: Text(
                'Connected members can add relationships. Existing records and private contact details remain protected.')),
        OutlinedButton.icon(
            onPressed: busy ? null : load,
            icon: const Icon(Icons.refresh),
            label: const Text('Refresh')),
        if (busy) const LinearProgressIndicator(),
        if (error.isNotEmpty) Text(error, semanticsLabel: error),
        if (!busy && items.isEmpty)
          const Text('No shared trees in this view yet.'),
        for (final item in items)
          Card(
              child: Column(children: [
            ListTile(
                title: Text(item['owner']['displayName'] as String),
                subtitle: Text(
                    '${item['people']} shared people · ${item['audience']}'),
                trailing: Icon(tree?['owner']['id'] == item['owner']['id']
                    ? Icons.expand_less
                    : Icons.expand_more),
                onTap: busy ? null : () => open(item['owner']['id'] as int)),
            if (tree?['owner']['id'] == item['owner']['id'])
              if (tree?['canAddRelationships'] == true && viewerId != null)
                Padding(
                    padding: const EdgeInsets.all(12),
                    child: FilledButton.icon(
                        onPressed: busy ? null : addRelationship,
                        icon: const Icon(Icons.person_add_alt_1),
                        label: const Text('Add relationship'))),
            if (tree?['owner']['id'] == item['owner']['id'])
              SharedFamilyGraph(
                  tree: tree!,
                  api: widget.api,
                  labelLanguage: labelLanguage,
                  onAdd:
                      tree?['canAddRelationships'] == true && viewerId != null
                          ? (id) {
                              addRelationship(id);
                            }
                          : null,
                  onMessage: widget.onMessage,
                  onMemory: tree?['canAddRelationships'] == true && viewerId != null
                      ? (id, name) => Navigator.of(context).push(MaterialPageRoute(
                          builder: (_) => TreeMemories(api: widget.api,
                              personId: id, name: name, ownerId: tree!['owner']['id'])))
                      : null,
                  viewerId: viewerId)
          ])),
        if (next != null)
          OutlinedButton(
              onPressed: busy ? null : () => load(more: true),
              child: const Text('Load more trees')),
      ]));
}

class SharedFamilyGraph extends StatefulWidget {
  const SharedFamilyGraph(
      {super.key,
      this.api,
      required this.tree,
      this.onMessage,
      this.viewerId,
      this.onAdd,
      this.onMemory,
      this.labelLanguage = 'en'});
  final String labelLanguage;
  final MyAapthaApi? api;
  final Map<String, dynamic> tree;
  final int? viewerId;
  final ValueChanged<int>? onAdd;
  final void Function(int, String)? onMemory;
  final void Function(Map<String, dynamic>, int)? onMessage;
  @override
  State<SharedFamilyGraph> createState() => _SharedGraphState();
}

class _SharedGraphState extends State<SharedFamilyGraph> {
  final transform = TransformationController();
  bool compact = false, initialized = false;
  Size viewport = Size.zero;
  String query = '';
  bool failed = false, review = false;
  int request = 0;
  int? selectedMatch;
  Map<int, Map<String, dynamic>> details = {};

  @override
  void initState() {
    super.initState();
    loadDetails();
  }

  @override
  void didUpdateWidget(SharedFamilyGraph oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.tree != widget.tree || oldWidget.api != widget.api) {
      initialized = false;
      review = false;
      loadDetails();
    }
  }

  Future<void> loadDetails() async {
    final token = ++request;
    details = {};
    failed = false;
    final api = widget.api;
    if (api == null || widget.tree['canAddRelationships'] != true) return;
    final owner = widget.tree['owner']['id'] as int;
    try {
      final rows = await api.sharedSearchMetadata(owner);
      if (mounted && request == token) {
        setState(() => details = {
          for (final row in rows) row['id'] == owner ? -1 : row['id'] as int: row,
        });
      }
    } catch (_) {
      if (mounted && request == token) setState(() => failed = true);
    }
  }

  void refreshDetails() {
    if (mounted) setState(() { loadDetails(); });
  }

  @override
  void dispose() {
    transform.dispose();
    super.dispose();
  }

  void zoom(double value) {
    final old = transform.value.getMaxScaleOnAxis(),
        next = value.clamp(.001, 2.5).toDouble(),
        t = transform.value.getTranslation();
    transform.value = Matrix4.identity()
      ..translateByDouble(
          viewport.width / 2 + (t.x - viewport.width / 2) * next / old,
          viewport.height / 2 + (t.y - viewport.height / 2) * next / old,
          0,
          1)
      ..scaleByDouble(next, next, 1, 1);
    setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final layout = SharedFamilyLayout(widget.tree, compact: compact);
    final recorded = layout.records.map((id, row) => MapEntry(id, row['relationship'] as String? ?? ''));
    final gender = layout.people[-1]?['gender'] as String?;
    final english = {...recorded, ...familyPerspective(layout.rows,
        selfId: widget.tree['owner']['id'], selfGender: gender)};
    final labels = localizeFamilyLabels(widget.labelLanguage, english,
        indianFamilyLabels(layout.family, layout.rows, -1, english, details, selfGender: gender));
    labels[-1] = 'Tree owner';
    final missing = <int>[
      for (final id in layout.records.keys)
        if (details[id]?.containsKey('dateOfBirth') == true && details[id]?['dateOfBirth'] == null) id,
    ];
    final matches = <int>[
      if (query.isNotEmpty)
        for (final entry in layout.people.entries)
          if (familySearchMatches(Relationship(id: entry.key, type: recorded[entry.key] ?? 'Tree owner',
              person: Person.fromJson(entry.value), visibilityScope: 'PRIVATE'),
              query, details[entry.key], label: '${recorded[entry.key] ?? ''} ${labels[entry.key] ?? ''}'))
            entry.key,
    ];
    final matchIds = matches.toSet(), missingIds = missing.toSet();
    void reveal(int id) {
      final point = layout.positions[id];
      if (point == null) return;
      setState(() {
        selectedMatch = id;
        transform.value = Matrix4.identity()
          ..translateByDouble(viewport.width / 2 - point.dx - layout.nodeWidth / 2,
              viewport.height / 2 - point.dy - layout.nodeHeight / 2, 0, 1);
      });
    }
    void next(List<int> ids) => reveal(ids[(ids.indexOf(selectedMatch ?? -2) + 1) % ids.length]);
    void fit() {
      final scale = math
          .min(
              1.0,
              math.min(viewport.width / layout.width,
                  viewport.height / layout.height))
          .clamp(.001, 1.0)
          .toDouble();
      transform.value = Matrix4.identity()
        ..translateByDouble(
            (viewport.width - layout.width * scale) / 2, 16, 0, 1)
        ..scaleByDouble(scale, scale, 1, 1);
      setState(() {});
    }

    return Column(children: [
      TextField(
        decoration: const InputDecoration(labelText: 'Search this tree', prefixIcon: Icon(Icons.search)),
        onChanged: (value) => setState(() { query = value.trim(); selectedMatch = null; }),
      ),
      if (failed) TextButton(onPressed: refreshDetails, child: const Text('Retry loading search details')),
      if (query.isNotEmpty) TextButton(
        onPressed: matches.isEmpty ? null : () => next(matches),
        child: Text(matches.isEmpty ? 'No matches' : '${matches.length} matches - Next match'),
      ),
      if (details.isNotEmpty) Wrap(children: [
        FilterChip(label: Text('Missing birth dates (${missing.length})'), selected: review,
            onSelected: (v) => setState(() => review = v)),
        if (review && missing.isNotEmpty) TextButton(onPressed: () => next(missing), child: const Text('Next missing birth date')),
      ]),
      Wrap(
          spacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            IconButton(
                tooltip: 'Zoom out',
                onPressed: () =>
                    zoom(transform.value.getMaxScaleOnAxis() / 1.2),
                icon: const Icon(Icons.remove)),
            Text('${(transform.value.getMaxScaleOnAxis() * 100).round()}%'),
            IconButton(
                tooltip: 'Zoom in',
                onPressed: () =>
                    zoom(transform.value.getMaxScaleOnAxis() * 1.2),
                icon: const Icon(Icons.add)),
            PendingTreeMembers(
              members: [
                for (final entry in layout.people.entries)
                  if (isPendingMember(entry.value['accountStatus'], entry.value['identityType']))
                    (id: entry.key, name: entry.value['displayName'] as String, relation: recorded[entry.key] ?? ''),
              ],
              reveal: reveal,
            ),
            TextButton(onPressed: fit, child: const Text('Fit family')),
            TextButton(onPressed: () => zoom(1), child: const Text('100%')),
            ChoiceChip(
                label: const Text('Compact'),
                selected: compact,
                onSelected: (v) => setState(() {
                      compact = v;
                      initialized = false;
                    }))
          ]),
      if (layout.conflicts)
        const Text(
            'Some parent links need review. All visible people are retained.'),
      SizedBox(
          height: 500,
          child: LayoutBuilder(builder: (context, bounds) {
            viewport = Size(bounds.maxWidth, 500);
            if (!initialized) {
              initialized = true;
              WidgetsBinding.instance.addPostFrameCallback((_) {
                if (mounted) fit();
              });
            }
            return InteractiveViewer(
                transformationController: transform,
                constrained: false,
                boundaryMargin: const EdgeInsets.all(100),
                minScale: .001,
                maxScale: 2.5,
                onInteractionEnd: (_) => setState(() {}),
                child: SizedBox(
                    width: layout.width,
                    height: layout.height,
                    child: Stack(children: [
                      Positioned.fill(
                          child: CustomPaint(painter: _SharedLines(layout))),
                      for (final entry in layout.people.entries)
                        Positioned(
                            left: layout.positions[entry.key]!.dx,
                            top: layout.positions[entry.key]!.dy,
                            width: layout.nodeWidth,
                            height: layout.nodeHeight,
                            child: Card(
                                color: matchIds.contains(entry.key) ? const Color(0xffffe89b) : null,
                                shape: RoundedRectangleBorder(
                                    side: BorderSide(
                                        color: entry.value['gender'] == 'MALE'
                                            ? Colors.blue
                                            : entry.value['gender'] == 'FEMALE'
                                                ? Colors.pink
                                                : Colors.blueGrey,
                                        width: 2),
                                    borderRadius: BorderRadius.circular(14)),
                                child: InkWell(
                                    onTap: () => showModalBottomSheet<void>(
                                        context: context,
                                        showDragHandle: true,
                                        builder: (c) => SafeArea(child: SingleChildScrollView(
                                            child: Padding(
                                                padding:
                                                    const EdgeInsets.all(20),
                                                child: Column(
                                                    mainAxisSize:
                                                        MainAxisSize.min,
                                                    crossAxisAlignment:
                                                        CrossAxisAlignment
                                                            .start,
                                                    children: [
                                                      Text(
                                                          entry.value[
                                                                  'displayName']
                                                              as String,
                                                          style: Theme.of(c)
                                                              .textTheme
                                                              .titleLarge),
                                                      const SizedBox(
                                                          height: 12),
                                                      if (layout.records[
                                                              entry.key] !=
                                                          null)
                                                        Text(
                                                            'Recorded relationship: ${layout.records[entry.key]!['relationship']}'),
                                                      Text(
                                                          'Tree owner: ${widget.tree['owner']['displayName']}'),
                                                      Text(entry.value['identityType'] == 'MANAGED' || entry.value['accountStatus'] == 'MANAGED'
                                                          ? 'Managed profile'
                                                          : entry.value[
                                                                  'accountStatus'] ==
                                                              'ACTIVE'
                                                          ? 'Joined'
                                                          : 'Not joined yet'),
                                                      const Text(
                                                          'Contact details are private.'),
                                                      if (widget.api != null && widget.onMemory != null)
                                                        SharedNodeActions(onDatesSaved:refreshDetails,api:widget.api!,owner:widget.tree['owner']['id'],person:entry.value['id'] as int,
                                                          viewer:widget.viewerId!,relationship:layout.records[entry.key]?['relationshipId']),
                                                      if (widget.onMemory != null)
                                                        OutlinedButton(
                                                          onPressed: () {
                                                            Navigator.pop(c);
                                                            widget.onMemory!(entry.value['id'] as int, entry.value['displayName']);
                                                          },
                                                          child: const Text('+ Memory'),
                                                        ),
                                                      if (widget.onAdd != null)
                                                        FilledButton(
                                                          onPressed: () {
                                                            Navigator.pop(c);
                                                            widget.onAdd!(entry
                                                                    .value['id']
                                                                as int);
                                                          },
                                                          child: const Text(
                                                              'Add relationship'),
                                                        ),
                                                      if ((widget.tree[
                                                                      'canAddRelationships'] ==
                                                                  true ||
                                                              widget.viewerId ==
                                                                  widget.tree[
                                                                          'owner']
                                                                      ['id']) &&
                                                          widget.onMessage !=
                                                              null &&
                                                          widget.viewerId !=
                                                              null &&
                                                          entry.value['id'] !=
                                                              widget.viewerId &&
                                                          entry.value[
                                                                  'accountStatus'] ==
                                                              'ACTIVE' &&
                                                          entry.value[
                                                                  'identityType'] !=
                                                              'MANAGED')
                                                        FilledButton(
                                                            onPressed: () {
                                                              Navigator.pop(c);
                                                              widget.onMessage!(
                                                                  Map<String,
                                                                          dynamic>.from(
                                                                      entry
                                                                          .value),
                                                                  widget.tree['owner']
                                                                          ['id']
                                                                      as int);
                                                            },
                                                            child: const Text(
                                                                'Message'))
                                                    ]))))),
                                    child: Padding(
                                        padding: const EdgeInsets.all(8),
                                        child: Column(children: [
                                          Text(
                                              labels[entry.key] ?? 'Tree owner',
                                              style: Theme.of(context)
                                                  .textTheme
                                                  .labelSmall,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis),
                                          Icon(review && missingIds.contains(entry.key) ? Icons.help_outline : Icons.person,
                                              semanticLabel: review && missingIds.contains(entry.key) ? 'Birth date not recorded' : null,
                                              color: entry.value['gender'] ==
                                                      'MALE'
                                                  ? Colors.blue
                                                  : entry.value['gender'] ==
                                                          'FEMALE'
                                                      ? Colors.pink
                                                      : Colors.blueGrey),
                                          Text(
                                              entry.value['displayName']
                                                  as String,
                                              style: TextStyle(
                                                  fontSize: compact ? 12 : 14,
                                                  height: 1.1),
                                              maxLines: 2,
                                              overflow: TextOverflow.ellipsis,
                                              textAlign: TextAlign.center),
                                          Text(
                                              (layout.family.children[entry.key]
                                                          ?.isNotEmpty ??
                                                      false)
                                                  ? '\u25cf'
                                                  : '\u25cb',
                                              style:
                                                  const TextStyle(fontSize: 12))
                                        ])))))
                    ])));
          }))
    ]);
  }
}

class _SharedLines extends CustomPainter {
  _SharedLines(this.layout);
  final SharedFamilyLayout layout;
  @override
  void paint(Canvas canvas, Size size) {
    final pairPorts = <String, Offset>{};
    for (final entry in layout.family.partners.entries) {
      for (final other in entry.value) {
        if (entry.key >= other) continue;
        final a = layout.positions[entry.key], b = layout.positions[other];
        if (a == null || b == null) continue;
        final x1 = a.dx + layout.nodeWidth / 2,
            x2 = b.dx + layout.nodeWidth / 2,
            y = math.max(a.dy, b.dy) + layout.nodeHeight + 15;
        final key = ([entry.key, other]..sort()).join(':');
        pairPorts[key] = Offset((x1 + x2) / 2, y);
        final paint = Paint()
          ..color = Colors.pink
          ..strokeWidth = 2
          ..style = PaintingStyle.stroke;
        canvas.drawPath(
            Path()
              ..moveTo(x1, a.dy + layout.nodeHeight)
              ..lineTo(x1, y)
              ..lineTo(x2, y)
              ..lineTo(x2, b.dy + layout.nodeHeight),
            paint);
        final label = TextPainter(
            text: const TextSpan(
                text: '\u2665',
                style: TextStyle(color: Colors.pink, fontSize: 16)),
            textDirection: TextDirection.ltr)
          ..layout();
        label.paint(canvas, Offset((x1 + x2) / 2 - 6, y - 18));
      }
    }
    for (final entry in layout.records.entries) {
      final r = entry.value;
      if (r['anchorVisible'] != true || r['anchorId'] == null) continue;
      final type = (r['relationship'] as String).toLowerCase();
      if (const ['father', 'mother', 'son', 'daughter', 'wife', 'husband']
          .contains(type)) {
        continue;
      }
      if (const ['brother', 'sister'].contains(type) &&
          layout.family.parents.containsKey(entry.key)) {
        continue;
      }
      final anchor =
          r['anchorId'] == layout.people[-1]!['id'] ? -1 : r['anchorId'] as int;
      final up = const ['grandfather', 'grandmother'].contains(type),
          down = const ['grandson', 'granddaughter'].contains(type),
          from = up ? entry.key : anchor,
          to = up ? anchor : entry.key;
      final a = layout.positions[from], b = layout.positions[to];
      if (a == null || b == null) continue;
      final x1 = a.dx + layout.nodeWidth / 2,
          x2 = b.dx + layout.nodeWidth / 2,
          lane = up || down ? b.dy - 35 : math.min(a.dy, b.dy) - 18,
          paint = Paint()
            ..color = Colors.blueGrey
            ..strokeWidth = 1.5
            ..style = PaintingStyle.stroke;
      canvas.drawPath(
          Path()
            ..moveTo(x1, up || down ? a.dy + layout.nodeHeight : a.dy)
            ..lineTo(x1, lane)
            ..lineTo(x2, lane)
            ..lineTo(x2, b.dy),
          paint);
    }
    var index = 0;
    const colors = [Colors.blueGrey, Colors.teal, Colors.indigo, Colors.brown];
    for (final entry in layout.family.groups.entries) {
      final group = entry.value,
          parents = group.parents.where(layout.positions.containsKey).toList(),
          children =
              group.children.where(layout.positions.containsKey).toList();
      if (parents.isEmpty || children.isEmpty) continue;
      final origin = pairPorts[entry.key] ??
              Offset(
                  parents
                          .map((p) =>
                              layout.positions[p]!.dx + layout.nodeWidth / 2)
                          .reduce((a, b) => a + b) /
                      parents.length,
                  parents
                          .map((p) =>
                              layout.positions[p]!.dy + layout.nodeHeight)
                          .reduce(math.max) +
                      22),
          paint = Paint()
            ..color = colors[index++ % colors.length]
            ..strokeWidth = 2
            ..style = PaintingStyle.stroke;
      final byY = <double, List<int>>{};
      for (final child in children) {
        (byY[layout.positions[child]!.dy] ??= []).add(child);
      }
      for (final row in byY.entries) {
        final xs = row.value
                .map((id) => layout.positions[id]!.dx + layout.nodeWidth / 2)
                .toList(),
            bus = row.key - 40;
        canvas.drawPath(
            Path()
              ..moveTo(origin.dx, origin.dy)
              ..lineTo(origin.dx, bus)
              ..moveTo(math.min(origin.dx, xs.reduce(math.min)), bus)
              ..lineTo(math.max(origin.dx, xs.reduce(math.max)), bus),
            paint);
        for (final x in xs) {
          canvas.drawLine(Offset(x, bus), Offset(x, row.key - 2), paint);
          canvas.drawPath(
              Path()
                ..moveTo(x - 4, row.key - 10)
                ..lineTo(x, row.key - 2)
                ..lineTo(x + 4, row.key - 10),
              paint);
        }
      }
    }
  }

  @override
  bool shouldRepaint(covariant _SharedLines old) => old.layout != layout;
}
