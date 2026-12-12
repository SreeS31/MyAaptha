import 'package:myaaptha_mobile/core/models/date_display.dart';
import 'package:flutter/material.dart';

class RelationshipPersonalFields extends StatelessWidget {
  const RelationshipPersonalFields(
      {super.key,
      this.gender,
      this.dateOfBirth,
      required this.onGenderChanged,
      required this.onDateOfBirthChanged});
  final String? gender, dateOfBirth;
  final ValueChanged<String?> onGenderChanged, onDateOfBirthChanged;
  @override
  Widget build(BuildContext context) => Column(children: [
        DropdownButtonFormField<String>(
            initialValue: gender,
            decoration: const InputDecoration(labelText: 'Gender (optional)'),
            items: const [
              DropdownMenuItem(value: 'MALE', child: Text('Male')),
              DropdownMenuItem(value: 'FEMALE', child: Text('Female')),
              DropdownMenuItem(value: 'OTHER', child: Text('Other')),
              DropdownMenuItem(
                  value: 'UNSPECIFIED', child: Text('Prefer not to say'))
            ],
            onChanged: onGenderChanged),
        const SizedBox(height: 10),
        TextFormField(
            key: ValueKey(dateOfBirth),
            initialValue: formatDate(dateOfBirth),
            readOnly: true,
            decoration: InputDecoration(
                labelText: 'Date of birth (optional)',
                suffixIcon: dateOfBirth == null
                    ? const Icon(Icons.calendar_today_outlined)
                    : IconButton(
                        tooltip: 'Clear date of birth',
                        icon: const Icon(Icons.close),
                        onPressed: () => onDateOfBirthChanged(null))),
            onTap: () async {
              final today = DateTime.now();
              final selected = await showDatePicker(
                  context: context,
                  initialDate: DateTime.tryParse(dateOfBirth ?? '') ??
                      DateTime(today.year - 25),
                  firstDate: DateTime(1000),
                  lastDate: today);
              if (selected != null) {
                onDateOfBirthChanged(
                    '${selected.year.toString().padLeft(4, '0')}-${selected.month.toString().padLeft(2, '0')}-${selected.day.toString().padLeft(2, '0')}');
              }
            })
      ]);
}
