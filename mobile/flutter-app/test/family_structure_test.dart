import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/core/models/family_structure.dart';
import 'package:myaaptha_mobile/core/models/network_models.dart';

Relationship row(int id, String type, {int? anchor, int? co}) => Relationship(
    id: id,
    type: type,
    person: Person(id: id, displayName: 'Person $id', accountStatus: 'MANAGED'),
    visibilityScope: 'RELATIVES',
    relativeToUserId: anchor,
    coParentUserId: co);
void main() {
  test('siblings do not inherit a mother from a multi-partner parent', () {
    final family = FamilyStructure([
      row(2, 'Father', co: 3),
      row(3, 'Mother'),
      row(4, 'Wife', anchor: 2),
      row(5, 'Brother'),
      row(6, 'Son', anchor: 2, co: 4)
    ]);
    expect(family.parents[-1], {2, 3});
    expect(family.parents.containsKey(5), isFalse);
    expect(family.parents[6], {2, 4});
  });

  test('recent people in different collapsed branches remain visible together',
      () {
    final graph = FamilyStructure([
      row(2, 'Father'),
      row(3, 'Father', anchor: 2),
      row(4, 'Daughter', anchor: 3),
      row(5, 'Wife'),
      row(6, 'Mother', anchor: 5),
      row(7, 'Father', anchor: 5)
    ]);
    expect(graph.visible({-1, 2}, focus: 4, recent: [4, 6, 7]),
        containsAll([4, 6, 7]));
    expect(graph.visible({-1, 2}), containsAll([5, 6, 7]));
    expect(graph.visible({-1, 2}), isNot(contains(4)));
  });
  test('a hidden daughter is revealed in the recorded two-spouse branch', () {
    final rows = [
          row(2, 'Father'),
          row(3, 'Father', anchor: 2),
          row(4, 'Father', anchor: 3),
          row(5, 'Wife', anchor: 4),
          row(6, 'Wife', anchor: 4),
          row(7, 'Daughter', anchor: 4, co: 5)
        ],
        graph = FamilyStructure(rows);
    expect(graph.visible({-1, 2}).contains(7), false);
    expect(graph.visible({-1, 2}, focus: 7).contains(7), true);
    expect(graph.groups['4:5']!.children, [7]);
    expect(rows.last.coParentUserId, 5);
  });
  test('a spouse parent remains reachable while other branches stay collapsed',
      () {
    final graph = FamilyStructure([
      row(2, 'Wife'),
      row(3, 'Mother', anchor: 2),
      row(4, 'Father', anchor: 2)
    ]);
    expect(graph.visible({}), containsAll([-1, 2, 3, 4]));
    expect(graph.visible({-1}, focus: 3), containsAll([-1, 2, 3, 4]));
  });
  test('four siblings share confirmed parents and keep individual spouses', () {
    final graph = FamilyStructure([
      row(1, 'Father'),
      row(2, 'Mother'),
      row(3, 'Brother'),
      row(4, 'Sister'),
      row(5, 'Brother'),
      row(6, 'Wife', anchor: 3),
      row(7, 'Husband', anchor: 4),
      row(8, 'Wife', anchor: 5)
    ]);
    expect(graph.groups['1:2']!.children.toSet(), {-1, 3, 4, 5});
    expect(graph.partners[3], {6});
    expect(graph.children[-1], isNull);
  });
  test('two spouses keep separate children; unknown parent stays unassigned',
      () {
    final graph = FamilyStructure([
      row(1, 'Wife'),
      row(2, 'Wife'),
      row(3, 'Son', co: 1),
      row(4, 'Daughter', co: 2),
      row(5, 'Son')
    ]);
    expect(graph.groups['-1:1']!.children, [3]);
    expect(graph.groups['-1:2']!.children, [4]);
    expect(graph.groups['-1']!.children, [5]);
  });
  test('multiple parent roles never guess sibling parentage', () {
    final graph = FamilyStructure([
      row(1, 'Father'),
      row(2, 'Mother'),
      row(3, 'Mother'),
      row(4, 'Brother')
    ]);
    expect(graph.parents[4], isNull);
  });
  test('500 children are retained without duplicate membership', () {
    final graph = FamilyStructure([
      row(1, 'Wife'),
      for (var id = 2; id < 502; id++) row(id, 'Son', co: 1)
    ]);
    expect(graph.groups['-1:1']!.children.length, 500);
  });
}
