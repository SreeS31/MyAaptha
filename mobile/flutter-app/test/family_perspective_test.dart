import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/core/models/family_perspective.dart';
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
  test('distant relatives and in-law paths have specific names', () {
    final rows = [
      row(2, 'Father'),
      row(3, 'Father', anchor: 2),
      row(4, 'Father', anchor: 3),
      row(5, 'Wife', anchor: 4),
      row(6, 'Sister', anchor: 3),
      row(7, 'Son', anchor: 6),
      row(8, 'Daughter', anchor: 7),
      row(9, 'Son', anchor: 8),
      row(10, 'Husband', anchor: 6),
      row(11, 'Father', anchor: 10),
      row(12, 'Wife'),
      row(13, 'Father', anchor: 12),
      row(14, 'Father', anchor: 13),
      row(15, 'Brother', anchor: 12),
      row(16, 'Wife', anchor: 15),
      row(17, 'Sister')
    ];
    final labels = familyPerspective(rows, selfGender: 'MALE');
    expect(labels[4], 'Great-grandfather');
    expect(labels[5], 'Great-grandfather’s wife');
    expect(labels[6], 'Great-aunt');
    expect(labels[7], 'Cousin once removed');
    expect(labels[8], 'Second cousin');
    expect(labels[9], 'Second cousin once removed');
    expect(labels[14], 'Grandfather-in-law');
    expect(labels[16], 'Brother-in-law’s wife');
    expect(labels[11], 'Great-aunt’s father-in-law');
    expect(labels.values, isNot(contains('Extended family')));
    expect(familyPerspective(rows, reference: 17, selfGender: 'MALE')[-1],
        'Brother');
  });
  test('wife and child perspectives preserve recorded family connections', () {
    final rows = [
      row(2, 'Father'),
      row(3, 'Mother'),
      row(4, 'Brother'),
      row(5, 'Sister'),
      row(6, 'Wife'),
      row(7, 'Son', co: 6),
      row(8, 'Daughter', anchor: 4)
    ];
    final wife = familyPerspective(rows, reference: 6, selfGender: 'MALE');
    expect(wife[-1], 'Husband');
    expect(wife[2], 'Father-in-law');
    expect(wife[3], 'Mother-in-law');
    expect(wife[4], 'Brother-in-law');
    expect(wife[7], 'Son');
    final child = familyPerspective(rows, reference: 7, selfGender: 'MALE');
    expect(child[-1], 'Father');
    expect(child[6], 'Mother');
    expect(child[2], 'Grandfather');
    expect(child[4], 'Uncle');
    expect(child[8], 'Cousin');
    expect(familyPerspective(rows, reference: 2)[3], 'Wife');
    expect(familyPerspective(rows, reference: 3)[2], 'Husband');
    expect(FamilyStructure(rows).explicitPairs.contains('2:3'), false);
    expect(rows.first.type, 'Father');
  });
  test('multiple spouses do not reassign unknown or other-spouse children', () {
    final rows = [
      row(2, 'Wife'),
      row(3, 'Wife'),
      row(4, 'Son', co: 2),
      row(5, 'Daughter', co: 3),
      row(6, 'Son')
    ];
    final labels = familyPerspective(rows, reference: 2);
    expect(labels[4], 'Son');
    expect(labels[5], 'Spouse’s daughter');
    expect(labels[6], 'Spouse’s son');
    expect(FamilyStructure(rows).parents[6], {-1});
  });
  test('large trees, cycles, unknown genders and saved grandparents are safe',
      () {
    final rows = [
      row(2, 'Parent'),
      row(3, 'Friend'),
      row(4, 'Grandfather'),
      row(5, 'Son', anchor: 6),
      row(6, 'Son', anchor: 5)
    ];
    final labels = familyPerspective(rows);
    expect(labels[2], 'Parent');
    expect(labels[3], 'Connection');
    expect(labels[4], 'Grandfather');
    expect(labels.length, 6);
    final many = List.generate(
        600, (i) => row(i + 2, 'Son', anchor: i < 10 ? null : (i ~/ 10) + 2));
    expect(familyPerspective(many, reference: 333).length, 601);
  });
}
