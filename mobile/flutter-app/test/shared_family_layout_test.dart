import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/core/models/shared_family_layout.dart';

Map<String, dynamic> person(int id) => {
      'id': id,
      'displayName': 'Person $id',
      'accountStatus': 'ACTIVE',
      'identityType': 'ACCOUNT',
      'gender': 'MALE'
    };
Map<String, dynamic> node(int id, String type, {int anchor = 1, int? co}) => {
      'relationshipId': id,
      'relationship': type,
      'anchorId': anchor,
      'anchorVisible': true,
      'coParentId': co,
      'visibilityScope': 'RELATIVES',
      'person': person(id)
    };
void main() {
  test('shared spouse and both families keep the correct generations', () {
    final layout = SharedFamilyLayout({
      'owner': person(1),
      'nodes': [
        node(2, 'Father'),
        node(3, 'Mother'),
        node(4, 'Father', anchor: 2),
        node(5, 'Wife'),
        node(6, 'Father', anchor: 5),
        node(7, 'Mother', anchor: 5),
        node(8, 'Brother'),
        node(9, 'Wife', anchor: 8),
        node(10, 'Son', co: 5)
      ]
    });
    for (final id in [-1, 5, 8, 9]) {
      expect(layout.levels[id], 0);
      expect(layout.positions[id]!.dy, layout.positions[-1]!.dy);
    }
    for (final id in [2, 3, 6, 7]) {
      expect(layout.levels[id], -1);
      expect(layout.positions[id]!.dy, layout.positions[2]!.dy);
    }
    expect(layout.levels[4], -2);
    expect(layout.levels[10], 1);
    expect(layout.family.groups['-1:5']!.children, [10]);
    expect(layout.family.explicitPairs, contains('-1:5'));
  });
  test(
      'children of separate spouse pairs stay separate and hidden anchors stay unlinked',
      () {
    final hidden = node(6, 'Father')
      ..['anchorVisible'] = false
      ..['anchorId'] = null;
    final layout = SharedFamilyLayout({
      'owner': person(1),
      'nodes': [
        node(2, 'Wife'),
        node(3, 'Wife'),
        node(4, 'Son', co: 2),
        node(5, 'Daughter', co: 3),
        hidden
      ]
    });
    expect(layout.family.groups['-1:2']!.children, [4]);
    expect(layout.family.groups['-1:3']!.children, [5]);
    expect(layout.family.parents[-1]?.contains(6), isNot(true));
    expect(layout.positions.containsKey(6), isTrue);
  });
}
