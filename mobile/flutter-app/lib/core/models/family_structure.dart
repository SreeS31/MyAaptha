import 'network_models.dart';

/// Only recorded parent pairs are shared with siblings. Null co-parent links
/// never select one spouse arbitrarily.
class FamilyStructure {
  FamilyStructure(List<Relationship> rows, {int? selfId}) {
    known.addAll([-1, ...rows.map((row) => row.person.id)]);
    int normalize(int? id) => id == null || id == selfId ? -1 : id;
    void link(Map<int, Set<int>> map, int a, int b) {
      if (a != b) (map[a] ??= {}).add(b);
    }

    void pair(int a, int b) {
      link(partners, a, b);
      link(partners, b, a);
    }

    final roles = <int, List<String>>{};
    final confirmed = <int>{};
    final siblings = <(int, int)>[];
    for (final row in rows) {
      final a = normalize(row.relativeToUserId),
          b = row.person.id,
          t = row.type.toLowerCase();
      link(connections, a, b);
      link(connections, b, a);
      if (const ['wife', 'husband', 'spouse'].contains(t)) {
        pair(a, b);
        explicitPairs.add(pairKey([a, b]));
      } else if (const [
        'son',
        'daughter',
        'child',
        'father',
        'mother',
        'parent'
      ].contains(t)) {
        final child = const ['father', 'mother', 'parent'].contains(t) ? a : b;
        final parent = child == a ? b : a;
        link(parents, child, parent);
        if (child == a) (roles[child] ??= []).add(t);
        final second = row.coParentUserId ?? row.displayCoParentUserId;
        if (second != null) {
          link(connections, normalize(second), child);
          link(connections, child, normalize(second));
          link(parents, child, normalize(second));
          confirmed.add(child);
        }
      } else if (const ['brother', 'sister', 'sibling'].contains(t)) {
        siblings.add((a, b));
        siblingLinks.add((a, b));
      }
    }
    for (final row in rows) {
      final t = row.type.toLowerCase(),
          a = normalize(row.relativeToUserId),
          b = row.person.id;
      if (['grandfather', 'grandmother', 'grandparent'].contains(t)) {
        ancestorLinks.add((b, a));
      }
      if (['grandson', 'granddaughter', 'grandchild'].contains(t)) {
        ancestorLinks.add((a, b));
      }
    }
    spousePairs.addAll(explicitPairs);
    for (final entry in roles.entries) {
      if (entry.value.length == 2 &&
          entry.value.contains('father') &&
          entry.value.contains('mother')) {
        final pair = parents[entry.key];
        if (pair != null && pair.length == 2) {
          confirmed.add(entry.key);
          spousePairs.add(pairKey(pair.toList()));
        }
      }
    }
    for (final recorded in parents.values) {
      if (recorded.length == 2) {
        final ids = recorded.toList();
        pair(ids[0], ids[1]);
      }
    }
    for (final (anchor, person) in siblings) {
      if (!parents.containsKey(person) &&
          confirmed.contains(anchor) &&
          parents[anchor]?.length == 2 &&
          !parents[anchor]!.any((id) => (partners[id]?.length ?? 0) > 1)) {
        parents[person] = {...parents[anchor]!};
      }
    }
    for (final entry in parents.entries) {
      final ids = entry.value.toList()..sort();
      for (final parent in ids) {
        link(children, parent, entry.key);
      }
      final key = pairKey(ids);
      (groups[key] ??= FamilyParentGroup(ids, [])).children.add(entry.key);
      if (ids.length == 2) pair(ids[0], ids[1]);
    }
  }
  static String pairKey(List<int> ids) => (ids.toList()..sort()).join(':');
  final siblingLinks = <(int, int)>[], ancestorLinks = <(int, int)>[];
  final parents = <int, Set<int>>{},
      children = <int, Set<int>>{},
      partners = <int, Set<int>>{};
  final groups = <String, FamilyParentGroup>{};
  final explicitPairs = <String>{};
  final spousePairs = <String>{};
  final known = <int>{};
  final connections = <int, Set<int>>{};
  Set<int> visible(Set<int> expanded,
      {int? focus, Iterable<int> recent = const <int>[]}) {
    final result = <int>{-1};
    for (final id in recent) {
      result.addAll(visible(expanded, focus: id));
    }
    if (focus != null && known.contains(focus)) {
      final previous = <int, int>{}, seen = <int>{-1}, queue = <int>[-1];
      for (var i = 0; i < queue.length && !seen.contains(focus); i++) {
        for (final next in connections[queue[i]] ?? <int>{}) {
          if (known.contains(next) && seen.add(next)) {
            previous[next] = queue[i];
            queue.add(next);
          }
        }
      }
      result.add(focus);
      if (seen.contains(focus)) {
        var next = focus;
        while (next != -1) {
          next = previous[next]!;
          result.add(next);
        }
      }
    }
    final queue = result.toList();
    for (var i = 0; i < queue.length; i++) {
      final id = queue[i];
      for (final next in [
        ...?parents[id],
        ...?partners[id],
        if (expanded.contains(id)) ...?children[id]
      ]) {
        if (known.contains(next) && result.add(next)) queue.add(next);
      }
    }
    return parents.isEmpty && partners.isEmpty ? {...known} : result;
  }
}

class FamilyParentGroup {
  FamilyParentGroup(this.parents, this.children);
  final List<int> parents, children;
}
