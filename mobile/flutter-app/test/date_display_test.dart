import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/core/models/date_display.dart';
import 'package:myaaptha_mobile/core/models/family_explorer.dart';

void main() {
  test('age changes at local midnight and calendar dates have no clock', () {
    expect(familyAge('2000-01-01', today: DateTime(2026, 12, 31, 23, 59)), 26);
    expect(familyAge('2000-01-01', today: DateTime(2027, 1, 1)), 27);
    expect(formatTime('2024-02-29'), '');
    expect(formatDateTime('2024-02-29'), '29-02-2024');
    expect(formatReportPeriod('2026-12-31 to 2027-01-02'),
        '31-12-2026 – 02-01-2027');
    expect(formatReportPeriod('2026-12 – 2027-01'), '12-2026 – 01-2027');
  });
  test('finance reports distinguish month ranges and preserve quarters', () {
    expect(formatReportPeriod('2026-12 ? 2027-11'), '12-2026 – 11-2027');
    expect(formatReportPeriod('2026-12'), '12-2026');
    expect(formatReportPeriod('2026-12-19'), '19-12-2026');
    expect(formatReportPeriod('2026 Q4'), '2026 Q4');
  });
  test('Indian display order, 24-hour midnight and afternoon', () {
    expect(formatDateTime(DateTime(2026, 12, 5, 0, 5)), '05-12-2026 00:05');
    expect(formatTime(DateTime(2026, 12, 5, 13, 4)), '13:04');
    expect(formatDate('2024-02-29'), '29-02-2024');
    expect(formatMonth('2026-12-05'), '12-2026');
    expect(formatPartialDate('1944'), '1944');
    expect(formatPartialDate('1944-05'), '05-1944');
  });
  test('calendar days remain local and API source values stay ISO', () {
    const value = '1983-10-31';
    expect(formatDate(value), '31-10-1983');
    expect(value, '1983-10-31');
    expect(formatDate(null), '');
    expect(formatDate('invalid'), '');
    expect(formatDate('2026-02-30'), '');
  });
}
