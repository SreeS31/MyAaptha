import 'package:flutter/material.dart';
import 'package:myaaptha_mobile/core/models/form_options.dart';

const structuredProfileFields = {
  'gender',
  'location',
  'city',
  'state',
  'country',
  'highestQualification',
  'fieldOfStudy',
  'graduationYear',
  'employmentStatus',
  'employer',
  'jobTitle',
  'industry',
  'workLocation',
  'institution',
  'occupation',
  'metricName',
  'unit'
};

class StructuredProfileField extends StatelessWidget {
  const StructuredProfileField(
      {super.key,
      required this.field,
      required this.label,
      required this.controller,
      this.enabled = true});
  final String field, label;
  final bool enabled;
  final TextEditingController controller;
  @override
  Widget build(BuildContext context) {
    final raw = field == 'graduationYear'
        ? List.generate(101, (i) => '${DateTime.now().year + 10 - i}')
        : formChoiceOptions[field] ?? <String>[];
    final options =
        {if (controller.text.isNotEmpty) controller.text, ...raw}.toList();
    if (['gender', 'employmentStatus', 'highestQualification', 'graduationYear']
        .contains(field)) {
      return DropdownButtonFormField<String>(
          initialValue: controller.text.isEmpty ? null : controller.text,
          isExpanded: true,
          decoration: InputDecoration(labelText: label),
          items: options
              .map((v) => DropdownMenuItem(
                  value: v, child: Text(v, overflow: TextOverflow.ellipsis)))
              .toList(),
          onChanged: enabled ? (v) => controller.text = v ?? '' : null);
    }
    return LayoutBuilder(
        builder: (context, constraints) => DropdownMenu<String>(
            controller: controller,
            enabled: enabled,
            width: constraints.maxWidth,
            label: Text(label),
            enableFilter: true,
            enableSearch: true,
            requestFocusOnTap: true,
            menuHeight: 260,
            dropdownMenuEntries: options
                .map((v) => DropdownMenuEntry(value: v, label: v))
                .toList(),
            onSelected: (v) {
              if (v != null) controller.text = v;
            }));
  }
}
