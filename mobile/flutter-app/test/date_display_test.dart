import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/core/models/date_display.dart';

void main() {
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
