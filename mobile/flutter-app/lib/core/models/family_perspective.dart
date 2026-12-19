import 'family_structure.dart';
import 'network_models.dart';

/// View-only kinship; a unique father and mother share spouse labels.
Map<int, String> familyPerspective(List<Relationship> rows,
    {int reference = -1, int? selfId, String? selfGender}) {
  final family = FamilyStructure(rows, selfId: selfId),
      links = <int, List<(int, String)>>{},
      gender = <int, String>{-1: (selfGender ?? '').toUpperCase()};
  void link(int a, int b, String step) {
    if (a != b && family.known.contains(a) && family.known.contains(b)) {
      (links[a] ??= []).add((b, step));
    }
  }

  for (final row in rows) {
    var g = (row.person.gender ?? '').toUpperCase();
    if (g.isEmpty || g == 'UNSPECIFIED') {
      final role = row.type.toLowerCase();
      g = ['father', 'brother', 'husband', 'son', 'grandfather'].contains(role)
          ? 'MALE'
          : ['mother', 'sister', 'wife', 'daughter', 'grandmother']
                  .contains(role)
              ? 'FEMALE'
              : '';
    }
    gender[row.person.id] = g;
  }
  for (final entry in family.parents.entries) {
    for (final parent in entry.value) {
      link(entry.key, parent, 'U');
      link(parent, entry.key, 'D');
    }
  }
  for (final key in family.spousePairs) {
    final ids = key.split(':').map(int.parse).toList();
    link(ids[0], ids[1], 'S');
    link(ids[1], ids[0], 'S');
  }
  for (final row in rows) {
    final anchor =
        row.relativeToUserId == null || row.relativeToUserId == selfId
            ? -1
            : row.relativeToUserId!;
    if (['grandfather', 'grandmother', 'grandparent']
        .contains(row.type.toLowerCase())) {
      link(anchor, row.person.id, 'UU');
      link(row.person.id, anchor, 'DD');
    }
    if (['grandson', 'granddaughter', 'grandchild']
        .contains(row.type.toLowerCase())) {
      link(anchor, row.person.id, 'DD');
      link(row.person.id, anchor, 'UU');
    }
    if (['brother', 'sister', 'sibling'].contains(row.type.toLowerCase())) {
      final a = row.relativeToUserId == null || row.relativeToUserId == selfId
          ? -1
          : row.relativeToUserId!;
      link(a, row.person.id, 'B');
      link(row.person.id, a, 'B');
    }
  }
  String choose(int id, String male, String female, String neutral) =>
      gender[id] == 'MALE'
          ? male
          : gender[id] == 'FEMALE'
              ? female
              : neutral;
  String great(int count, String word) => count == 0
      ? word
      : count > 3
          ? '$count× great-${word.toLowerCase()}'
          : 'Great-${List.filled(count - 1, 'great-').join()}${word.toLowerCase()}';
  String ancestor(int id, int count) => count == 1
      ? choose(id, 'Father', 'Mother', 'Parent')
      : great(
          count - 2, choose(id, 'Grandfather', 'Grandmother', 'Grandparent'));
  String descendant(int id, int count) => count == 1
      ? choose(id, 'Son', 'Daughter', 'Child')
      : great(count - 2, choose(id, 'Grandson', 'Granddaughter', 'Grandchild'));
  String ordinal(int n) =>
      {2: 'Second', 3: 'Third', 4: 'Fourth', 5: 'Fifth'}[n] ??
      '$n${n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 == 1 ? 'st' : n % 10 == 2 ? 'nd' : n % 10 == 3 ? 'rd' : 'th'}';
  String? blood(int id, String path) {
    if (path.isEmpty || !RegExp(r'^U*B?D*$').hasMatch(path)) return null;
    final across = path.contains('B') ? 1 : 0,
        up = 'U'.allMatches(path).length + across,
        down = 'D'.allMatches(path).length + across;
    if (down == 0) return ancestor(id, up);
    if (up == 0) return descendant(id, down);
    if (up == 1 && down == 1) return choose(id, 'Brother', 'Sister', 'Sibling');
    if (down == 1) {
      return great(up - 2, choose(id, 'Uncle', 'Aunt', 'Parent’s sibling'));
    }
    if (up == 1) {
      return great(down - 2, choose(id, 'Nephew', 'Niece', 'Sibling’s child'));
    }
    final degree = (up < down ? up : down) - 1, removed = (up - down).abs();
    return (degree == 1 ? 'Cousin' : '${ordinal(degree)} cousin') +
        (removed == 0
            ? ''
            : removed == 1
                ? ' once removed'
                : removed == 2
                    ? ' twice removed'
                    : ' $removed times removed');
  }

  String? named(int id, String path) {
    final relative = blood(id, path);
    if (relative != null) return relative;
    if (path == 'S') return choose(id, 'Husband', 'Wife', 'Spouse');
    if (path == 'DU') return 'Co-parent';
    if (RegExp(r'^SU+$').hasMatch(path)) {
      return '${ancestor(id, path.length - 1)}-in-law';
    }
    if (RegExp(r'^D+S$').hasMatch(path)) {
      return '${descendant(id, path.length - 1)}-in-law';
    }
    if (['BS', 'SB', 'UDS', 'SUD'].contains(path)) {
      return choose(id, 'Brother-in-law', 'Sister-in-law', 'Sibling-in-law');
    }
    if (RegExp(r'^SD+$').hasMatch(path)) {
      return 'Spouse’s ${descendant(id, path.length - 1).toLowerCase()}';
    }
    if (path.startsWith('S')) {
      final kin = blood(id, path.substring(1));
      if (kin != null) return '$kin (by marriage)';
    }
    if (['UBS', 'UUDS'].contains(path)) {
      return choose(id, 'Uncle (by marriage)', 'Aunt (by marriage)',
          'Parent’s sibling’s spouse');
    }
    return null;
  }

  String describe(List<(int, String)> hops) {
    final exact = named(hops.last.$1, hops.map((hop) => hop.$2).join());
    if (exact != null) return exact;
    for (var end = hops.length - 1; end > 0; end--) {
      final first =
          named(hops[end - 1].$1, hops.take(end).map((hop) => hop.$2).join());
      if (first != null) {
        return '$first’s ${describe(hops.sublist(end)).toLowerCase()}';
      }
    }
    return 'Relationship not linked';
  }

  final labels = <int, String>{},
      bloodSeen = <String>{'$reference:up'},
      relatives = <(int, String)>[(reference, '')];
  for (var i = 0; i < relatives.length; i++) {
    for (final next in links[relatives[i].$1] ?? <(int, String)>[]) {
      final path = relatives[i].$2 + next.$2;
      if (next.$1 == reference || !RegExp(r'^U*B?D*$').hasMatch(path)) continue;
      final phase = path.contains('D')
              ? 'down'
              : path.contains('B')
                  ? 'across'
                  : 'up',
          key = '${next.$1}:$phase';
      if (!bloodSeen.add(key)) continue;
      relatives.add((next.$1, path));
      labels.putIfAbsent(next.$1, () => blood(next.$1, path)!);
    }
  }
  final seen = <int>{reference},
      queue = <(int, List<(int, String)>)>[(reference, [])];
  for (var i = 0; i < queue.length; i++) {
    for (final next in links[queue[i].$1] ?? <(int, String)>[]) {
      if (!seen.add(next.$1)) continue;
      final hops = [...queue[i].$2, next];
      queue.add((next.$1, hops));
      labels.putIfAbsent(next.$1, () => describe(hops));
    }
  }
  for (final partner in family.partners[reference] ?? <int>{}) {
    final spouse = family.spousePairs
        .contains(FamilyStructure.pairKey([reference, partner]));
    if (spouse) {
      labels[partner] = choose(partner, 'Husband', 'Wife', 'Spouse');
    } else if (!['up', 'down', 'across']
        .any((phase) => bloodSeen.contains('$partner:$phase'))) {
      labels[partner] = 'Co-parent';
    }
  }
  labels[reference] = reference == -1 ? 'You' : 'Selected person';
  for (final id in family.known) {
    labels.putIfAbsent(id, () => 'Connection');
  }
  return labels;
}
