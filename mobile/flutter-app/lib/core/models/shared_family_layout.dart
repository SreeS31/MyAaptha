import 'dart:ui';
import 'family_structure.dart';
import 'network_models.dart';

/// The shared projection contains only authorized nodes. Hidden anchors never
/// become synthetic links to the tree owner.
class SharedFamilyLayout {
  SharedFamilyLayout(Map<String, dynamic> tree, {bool compact = false}) {
    final owner = Map<String, dynamic>.from(tree['owner'] as Map),
        ownerId = owner['id'] as int;
    int normalize(int id) => id == ownerId ? -1 : id;
    people[-1] = owner;
    final nodes = (tree['nodes'] as List)
        .map((n) => Map<String, dynamic>.from(n as Map))
        .toList();
    for (final n in nodes) {
      final p = Map<String, dynamic>.from(n['person'] as Map);
      people[normalize(p['id'] as int)] = p;
      records[normalize(p['id'] as int)] = n;
    }
    rows = nodes
        .where((n) => n['anchorVisible'] == true && n['anchorId'] != null)
        .map((n) => Relationship.fromJson({
              'id': n['relationshipId'],
              'type': n['relationship'],
              'visibilityScope': n['visibilityScope'],
              'relativeToUserId': n['anchorId'],
              'coParentUserId': n['coParentId'],
              'person': n['person']
            }))
        .toList();
    family = FamilyStructure(rows, selfId: ownerId);
    final links = <int, List<(int, int)>>{};
    void link(int a, int b, int delta) {
      if (!people.containsKey(a) || !people.containsKey(b)) return;
      (links[a] ??= []).add((b, delta));
      (links[b] ??= []).add((a, -delta));
    }

    for (final entry in family.partners.entries) {
      for (final p in entry.value) {
        if (entry.key < p) link(entry.key, p, 0);
      }
    }
    for (final row in rows) {
      final type = row.type.toLowerCase(),
          anchor = row.relativeToUserId == null
              ? -1
              : normalize(row.relativeToUserId!);
      if (const ['grandfather', 'grandmother'].contains(type)) {
        link(row.person.id, anchor, 2);
      } else if (const ['grandson', 'granddaughter'].contains(type)) {
        link(anchor, row.person.id, 2);
      }
      if (const ['brother', 'sister', 'sibling']
          .contains(row.type.toLowerCase())) {
        link(
            row.relativeToUserId == null
                ? -1
                : normalize(row.relativeToUserId!),
            row.person.id,
            0);
      }
    }
    for (final entry in family.parents.entries) {
      for (final parent in entry.value) {
        link(parent, entry.key, 1);
      }
    }
    for (final seed in [-1, ...people.keys.where((id) => id != -1)]) {
      if (levels.containsKey(seed)) continue;
      levels[seed] = 0;
      final queue = [seed];
      for (var i = 0; i < queue.length; i++) {
        for (final (id, delta) in links[queue[i]] ?? <(int, int)>[]) {
          final value = levels[queue[i]]! + delta;
          if (!levels.containsKey(id)) {
            levels[id] = value;
            queue.add(id);
          } else if (levels[id] != value) {
            conflicts = true;
          }
        }
      }
    }
    nodeWidth = compact ? 140 : 170;
    nodeHeight = compact ? 112 : 140;
    final representative = {for (final id in people.keys) id: id};
    int find(int id) {
      var at = id;
      while (representative[at] != at) {
        at = representative[at]!;
      }
      return at;
    }

    for (final entry in family.partners.entries) {
      for (final p in entry.value) {
        if (people.containsKey(p) && levels[p] == levels[entry.key]) {
          final a = find(entry.key), b = find(p);
          if (a != b) representative[b] = a;
        }
      }
    }
    final houses = <int, List<int>>{};
    for (final id in people.keys) {
      (houses[find(id)] ??= []).add(id);
    }
    final byLevel = <int, List<List<int>>>{};
    for (final house in houses.values) {
      final center = house.contains(-1)
          ? -1
          : (house.toList()
                ..sort((a, b) => (family.partners[b]?.length ?? 0)
                    .compareTo(family.partners[a]?.length ?? 0)))
              .first;
      final others = house.where((id) => id != center).toList()..sort();
      final left = <int>[], right = <int>[];
      for (var i = 0; i < others.length; i++) {
        (i.isEven ? left : right).add(others[i]);
      }
      house
        ..clear()
        ..addAll([...left.reversed, center, ...right]);
      (byLevel[levels[house.first]!] ??= []).add(house);
    }
    double rowWidth(List<List<int>> groups) => groups.fold<double>(
        0, (sum, h) => sum + h.length * (nodeWidth + 22) + 42);
    width = byLevel.values
            .map(rowWidth)
            .fold<double>(620, (a, b) => a > b ? a : b) +
        48;
    final min = levels.values.reduce((a, b) => a < b ? a : b),
        max = levels.values.reduce((a, b) => a > b ? a : b);
    height = (max - min + 1) * (nodeHeight + 150) + 60;
    for (final entry in byLevel.entries) {
      final groups = entry.value..sort((a, b) => a.first.compareTo(b.first));
      var x = (width - rowWidth(groups)) / 2 + 24;
      for (final house in groups) {
        for (final id in house) {
          positions[id] =
              Offset(x, 30 + (entry.key - min) * (nodeHeight + 150));
          x += nodeWidth + 22;
        }
        x += 42;
      }
    }
  }
  late final List<Relationship> rows;
  late final FamilyStructure family;
  final people = <int, Map<String, dynamic>>{},
      records = <int, Map<String, dynamic>>{};
  final positions = <int, Offset>{}, levels = <int, int>{};
  late final double nodeWidth, nodeHeight, width, height;
  bool conflicts = false;
}
