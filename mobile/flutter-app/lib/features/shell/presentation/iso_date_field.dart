import 'package:flutter/material.dart';
import 'package:myaaptha_mobile/core/models/date_display.dart';

/// Keeps the editing model in ISO while displaying DD-MM-YYYY.
class IsoDateField extends StatefulWidget {
  const IsoDateField(
      {super.key, required this.controller, required this.label});
  final TextEditingController controller;
  final String label;
  @override
  State<IsoDateField> createState() => _IsoDateState();
}

class _IsoDateState extends State<IsoDateField> {
  final display = TextEditingController();
  void sync() => display.text = formatDate(widget.controller.text);
  @override
  void initState() {
    super.initState();
    sync();
    widget.controller.addListener(sync);
  }

  @override
  void didUpdateWidget(covariant IsoDateField old) {
    super.didUpdateWidget(old);
    if (old.controller != widget.controller) {
      old.controller.removeListener(sync);
      widget.controller.addListener(sync);
      sync();
    }
  }

  @override
  void dispose() {
    widget.controller.removeListener(sync);
    display.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => TextField(
      controller: display,
      readOnly: true,
      decoration: InputDecoration(
          labelText: widget.label,
          hintText: 'DD-MM-YYYY',
          suffixIcon: widget.controller.text.isEmpty
              ? const Icon(Icons.calendar_today)
              : IconButton(
                  tooltip: 'Clear ${widget.label.toLowerCase()}',
                  onPressed: () {
                    widget.controller.clear();
                    setState(() {});
                  },
                  icon: const Icon(Icons.close))),
      onTap: () async {
        final chosen = await showDatePicker(
            context: context,
            initialDate:
                DateTime.tryParse(widget.controller.text) ?? DateTime(2000),
            firstDate: DateTime(1000),
            lastDate: DateTime.now());
        if (chosen != null && mounted) {
          widget.controller.text = chosen.toIso8601String().substring(0, 10);
          setState(() {});
        }
      });
}
