/// Presentation only: keep API, export and date-input values in ISO format.
DateTime? _displayDate(Object? value) {
  final date = value is DateTime ? value : DateTime.tryParse('$value');
  if (value is String &&
      RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(value) &&
      date != null) {
    if (date.year != int.parse(value.substring(0, 4)) ||
        date.month != int.parse(value.substring(5, 7)) ||
        date.day != int.parse(value.substring(8, 10))) {
      return null;
    }
  }
  return date?.toLocal();
}

String _two(int value) => value.toString().padLeft(2, '0');

String formatDate(Object? value) {
  final date = _displayDate(value);
  if (date == null) return '';
  return '${_two(date.day)}-${_two(date.month)}-${date.year.toString().padLeft(4, '0')}';
}

String formatTime(Object? value) {
  if (value is String && RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(value)) {
    return '';
  }
  final date = _displayDate(value);
  return date == null ? '' : '${_two(date.hour)}:${_two(date.minute)}';
}

String formatDateTime(Object? value) {
  final date = formatDate(value);
  final time = formatTime(value);
  return date.isEmpty || time.isEmpty ? date : '$date $time';
}

String formatMonth(Object? value) {
  final date = _displayDate(value);
  return date == null ? '' : '${_two(date.month)}-${date.year}';
}

String formatReportPeriod(Object? value) {
  final label = value?.toString() ?? '';
  final range = RegExp(
    r'^(\d{4}-\d{2}(?:-\d{2})?)\s+(?:[?–—-]|to)\s+(\d{4}-\d{2}(?:-\d{2})?)$',
    caseSensitive: false,
  ).firstMatch(label);
  if (range != null) {
    return '${formatPartialDate(range[1]!)} – ${formatPartialDate(range[2]!)}';
  }
  return RegExp(r'^\d{4}-\d{2}(-\d{2})?$').hasMatch(label)
      ? formatPartialDate(label)
      : label;
}

String formatPartialDate(String value) {
  if (RegExp(r'^\d{4}$').hasMatch(value)) return value;
  if (RegExp(r'^\d{4}-\d{2}$').hasMatch(value)) {
    return formatMonth('$value-01');
  }
  final date = formatDate(value);
  return date.isEmpty ? value : date;
}
