import 'family_structure.dart';
import 'network_models.dart';

class FamilyLevels {
  FamilyLevels(this.levels, this.conflicts);
  final Map<int, int> levels;
  final Set<String> conflicts;
}

FamilyLevels familyGenerations(FamilyStructure tree) {
  final links = <int, List<(int, int)>>{},
      levels = <int, int>{},
      conflicts = <String>{};
  void link(int a, int b, int delta) {
    if (!tree.known.contains(a) || !tree.known.contains(b)) return;
    (links[a] ??= []).add((b, delta));
    (links[b] ??= []).add((a, -delta));
  }

  for (final entry in tree.partners.entries) {
    for (final b in entry.value) {
      if (entry.key < b) link(entry.key, b, 0);
    }
  }
  for (final (a, b) in tree.siblingLinks) {
    link(a, b, 0);
  }
  for (final entry in tree.parents.entries) {
    for (final parent in entry.value) {
      link(parent, entry.key, 1);
    }
  }
  for (final (a, b) in tree.ancestorLinks) {
    link(a, b, 2);
  }
  final seeds = tree.known.toList()..sort();
  for (final seed in [-1, ...seeds]) {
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
          conflicts.add(FamilyStructure.pairKey([queue[i], id]));
        }
      }
    }
  }
  return FamilyLevels(levels, conflicts);
}

int? familyAge(String? birth, {DateTime? today}) {
  if (birth == null || !RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(birth)) {
    return null;
  }
  final date = DateTime.tryParse(birth);
  if (date == null || date.toIso8601String().substring(0, 10) != birth) {
    return null;
  }
  final now = (today ?? DateTime.now()).toLocal();
  var years = now.year - date.year;
  if (now.month < date.month || (now.month == date.month && now.day < date.day)) {
    years--;
  }
  return years >= 0 && years <= 130 ? years : null;
}

bool familySearchMatches(
    Relationship row, String query, Map<String, dynamic>? detail,
    {DateTime? today, String? label}) {
  final gender = (row.person.gender ?? '').toLowerCase(),
      age = familyAge(row.dateOfBirth ?? detail?['dateOfBirth'] as String?,
          today: today);
  final fields = <String, String>{
    'name': row.person.displayName,
    'surname': row.person.surname ?? row.person.displayName,
    'location': '${row.person.location ?? ''} ${detail?['location'] ?? ''}',
    'profession': detail?['occupation'] as String? ?? '',
    'gender': gender,
    'relation': label ?? row.type
  };
  final normalized = query.toLowerCase().trim(),
      tokens = RegExp(r'(?:[a-z]+:)?"[^"]+"|\S+')
          .allMatches(normalized)
          .map((m) => m[0]!.replaceAll('"', ''));
  return tokens.every((token) {
    final m = RegExp(r'^age(?::|\s*)(>=|<=|>|<|=)?(\d+)(?:-(\d+))?$')
        .firstMatch(token);
    if (m != null) {
      if (age == null) return false;
      final a = int.parse(m[2]!), b = int.tryParse(m[3] ?? '');
      if (b != null) return age >= a && age <= b;
      return switch (m[1]) {
        '>' => age > a,
        '<' => age < a,
        '>=' => age >= a,
        '<=' => age <= a,
        _ => age == a
      };
    }
    if (RegExp(r'^\d{1,3}$').hasMatch(token) && age == int.parse(token)) {
      return true;
    }
    final field =
        RegExp(r'^([a-z]+):(.+)$').firstMatch(token);
    if (field != null) {
      const aliases = {
        'place': 'location',
        'city': 'location',
        'occupation': 'profession',
        'relationship': 'relation',
      };
      final key = aliases[field[1]] ?? field[1];
      final value = fields[key]?.toLowerCase();
      return key == 'gender'
          ? gender == field[2]
          : value?.contains(field[2]!) ?? false;
    }
    if (['male', 'female', 'other'].contains(token)) return gender == token;
    return fields.values.join(' ').toLowerCase().contains(token);
  });
}

List<String> missingFamilyDetails(
        Relationship row, Map<String, dynamic>? detail) =>
    [
      if (row.person.displayName.trim().isEmpty) 'Name',
      if (row.person.gender == null ||
          row.person.gender!.isEmpty ||
          row.person.gender!.toLowerCase() == 'unspecified')
        'Gender',
      if ((row.dateOfBirth ?? detail?['dateOfBirth'] as String? ?? '').isEmpty)
        'Date of birth',
      if (detail != null &&
          (detail['location'] as String? ?? row.person.location ?? '').isEmpty)
        'Location',
      if (detail != null && (detail['occupation'] as String? ?? '').isEmpty)
        'Profession'
    ];

Map<int, String> indianFamilyLabels(
    FamilyStructure tree,
    List<Relationship> rows,
    int reference,
    Map<int, String> english,
    Map<int, Map<String, dynamic>> details,
    {String? selfGender}) {
  final labels = {...english}, byId = {for (final r in rows) r.person.id: r};
  String gender(int id) {
    if (id == -1) return (selfGender ?? '').toLowerCase();
    final r = byId[id], v = r?.person.gender?.toLowerCase();
    if (v != null && v.isNotEmpty && v != 'unspecified') return v;
    return ['father', 'brother', 'husband', 'son', 'grandfather']
            .contains(r?.type.toLowerCase())
        ? 'male'
        : ['mother', 'sister', 'wife', 'daughter', 'grandmother']
                .contains(r?.type.toLowerCase())
            ? 'female'
            : '';
  }

  String? birth(int id) =>
      byId[id]?.dateOfBirth ?? details[id]?['dateOfBirth'] as String?;
  bool valid(String? v) =>
      v != null &&
      RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(v) &&
      DateTime.tryParse(v)?.toIso8601String().substring(0, 10) == v;
  for (final parent in tree.parents[reference] ?? <int>{}) {
    final side = gender(parent);
    if (side == 'male') labels[parent] = 'Nanna';
    if (side == 'female') labels[parent] = 'Amma';
    for (final grand in tree.parents[parent] ?? <int>{}) {
      if (gender(grand) == 'female') {
        if (side == 'male') labels[grand] = 'Nannamma';
        if (side == 'female') labels[grand] = 'Ammamma';
      }
    }
    final siblings = <int>{};
    for (final (a, b) in tree.siblingLinks) {
      if (a == parent) siblings.add(b);
      if (b == parent) siblings.add(a);
    }
    for (final grand in tree.parents[parent] ?? <int>{}) {
      siblings.addAll(
          (tree.children[grand] ?? <int>{}).where((id) => id != parent));
    }
    for (final sibling in siblings) {
      final sex = gender(sibling);
      if (side == 'male' && sex == 'female') {
        labels[sibling] = 'Attamma';
      } else if (side == 'female' && sex == 'male') {
        labels[sibling] = 'Mamaiah';
      } else if (side == 'male' && sex == 'male') {
        final a = birth(sibling), b = birth(parent);
        if (valid(a) && valid(b) && a != b) {
          labels[sibling] =
              a!.compareTo(b!) < 0 ? 'Pedda Nanna' : 'Chinna Nanna';
        }
      }
    }
  }
  return labels;
}
