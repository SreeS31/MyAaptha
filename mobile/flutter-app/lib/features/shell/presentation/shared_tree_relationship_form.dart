import 'package:flutter/material.dart';
import 'package:myaaptha_mobile/core/models/date_display.dart';

class SharedTreeRelationshipForm extends StatefulWidget {
  const SharedTreeRelationshipForm(
      {super.key,
      required this.tree,
      this.anchorId,
      required this.viewerId,
      required this.onSave});
  final Map<String, dynamic> tree;
  final int viewerId;
  final int? anchorId;
  final Future<void> Function(Map<String, dynamic>) onSave;
  @override
  State<SharedTreeRelationshipForm> createState() => _SharedAddState();
}

class _SharedAddState extends State<SharedTreeRelationshipForm> {
  final form = GlobalKey<FormState>();
  final name = TextEditingController(),
      phone = TextEditingController(),
      email = TextEditingController();
  late int anchor = widget.anchorId ?? widget.viewerId;
  String type = '',
      identity = 'ACCOUNT',
      contactPrivacy = 'PRIVATE',
      category = 'OTHER',
      gender = '',
      scope = 'FRIENDS_RELATIVES',
      error = '';
  DateTime? birth;
  int? parent;
  bool unknown = false, busy = false;
  List<Map<String, dynamic>> get people {
    final values = <int, Map<String, dynamic>>{};
    for (final value in [
      widget.tree['owner'],
      ...[for (final node in widget.tree['nodes'] as List) node['person']]
    ]) {
      final p = Map<String, dynamic>.from(value as Map);
      values[(p['id'] as num).toInt()] = p;
    }
    return values.values.toList();
  }

  List<int> get partners {
    final options = widget.tree['parentOptions'];
    if (options is Map) {
      return ((options['$anchor'] as List?) ?? [])
          .map((id) => (id as num).toInt())
          .toList();
    }
    return {
      for (final e in widget.tree['edges'] as List)
        if (e['kind'] == 'PARTNER' &&
            (e['from'] == anchor || e['to'] == anchor))
          ((e['from'] == anchor ? e['to'] : e['from']) as num).toInt()
    }.toList();
  }

  bool get child => type == 'Son' || type == 'Daughter';
  @override
  void dispose() {
    name.dispose();
    phone.dispose();
    email.dispose();
    super.dispose();
  }

  Widget select(String label, String value, Map<String, String> choices,
          ValueChanged<String> change) =>
      DropdownButtonFormField<String>(
          initialValue: value,
          isExpanded: true,
          decoration: InputDecoration(labelText: label),
          items: [
            for (final e in choices.entries)
              DropdownMenuItem(
                  value: e.key,
                  child: Text(e.value, overflow: TextOverflow.ellipsis))
          ],
          onChanged: busy ? null : (v) => setState(() => change(v!)),
          validator: (v) => label != 'Gender' && (v == null || v.isEmpty)
              ? 'Choose $label'
              : null);
  Future<void> save() async {
    if (!form.currentState!.validate()) return;
    if (identity == 'ACCOUNT' &&
        phone.text.trim().isEmpty &&
        email.text.trim().isEmpty) {
      setState(() => error = 'Enter a mobile number or email.');
      return;
    }
    if (child && partners.length > 1 && !unknown && parent == null) {
      setState(() => error = 'Choose the other parent.');
      return;
    }
    setState(() {
      busy = true;
      error = '';
    });
    try {
      await widget.onSave({
        'fullName': name.text.trim(),
        'type': type,
        'relativeToUserId': anchor,
        'visibilityScope': scope,
        'identityType': identity,
        if (identity == 'ACCOUNT') 'invitationOnly': contactPrivacy == 'INVITE',
        if (identity == 'MANAGED') 'managedCategory': category,
        if (phone.text.trim().isNotEmpty && identity == 'ACCOUNT')
          'phoneNumber': phone.text.trim(),
        if (email.text.trim().isNotEmpty && identity == 'ACCOUNT')
          'email': email.text.trim(),
        if (gender.isNotEmpty) 'gender': gender,
        if (birth != null)
          'dateOfBirth': birth!.toIso8601String().substring(0, 10),
        if (child && !unknown && (parent != null || partners.length == 1))
          'coParentUserId': parent ?? partners.single,
        if (child) 'otherParentUnknown': unknown
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
          title: const Text('Add relationship'),
          content: SizedBox(
              width: 520,
              child: SingleChildScrollView(
                  child: Form(
                      key: form,
                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                        const Text(
                            'Add to this shared tree. Existing relationships stay unchanged; contact details remain private.'),
                        DropdownButtonFormField<int>(
                            initialValue: anchor,
                            isExpanded: true,
                            decoration: const InputDecoration(
                                labelText: 'Relationship to'),
                            items: [
                              for (final p in people)
                                DropdownMenuItem(
                                    value: (p['id'] as num).toInt(),
                                    child: Text(
                                        '${p['displayName']}${p['id'] == widget.viewerId ? ' (You)' : ''}',
                                        overflow: TextOverflow.ellipsis))
                            ],
                            onChanged: busy
                                ? null
                                : (v) => setState(() {
                                      anchor = v!;
                                      parent = null;
                                      unknown = false;
                                    })),
                        select('Relationship', type, {
                          '': 'Choose relationship',
                          for (final t in [
                            'Father',
                            'Mother',
                            'Brother',
                            'Sister',
                            'Wife',
                            'Husband',
                            'Son',
                            'Daughter'
                          ])
                            t: t
                        }, (v) {
                          type = v;
                          parent = null;
                          unknown = false;
                        }),
                        TextFormField(
                            controller: name,
                            enabled: !busy,
                            maxLength: 200,
                            decoration:
                                const InputDecoration(labelText: 'Full name'),
                            validator: (v) => v == null || v.trim().isEmpty
                                ? 'Enter a name'
                                : null),
                        select(
                            'Person type',
                            identity,
                            {
                              'ACCOUNT': 'MyAaptha account / invite',
                              'MANAGED': 'Managed person'
                            },
                            (v) => identity = v),
                        if (identity == 'MANAGED')
                          select(
                              'Category',
                              category,
                              {
                                'OTHER': 'Other managed person',
                                'CHILD': 'Child / dependent',
                                'MEMORIAL': 'Memorial person'
                              },
                              (v) => category = v),
                        select(
                            'Gender',
                            gender,
                            {
                              '': 'Not specified',
                              'MALE': 'Male',
                              'FEMALE': 'Female',
                              'OTHER': 'Other',
                              'UNSPECIFIED': 'Prefer not to say'
                            },
                            (v) => gender = v),
                        ListTile(
                            contentPadding: EdgeInsets.zero,
                            title: const Text('Date of birth'),
                            subtitle: Text(birth == null
                                ? 'Not specified'
                                : formatDate(birth)),
                            trailing: birth == null
                                ? const Icon(Icons.calendar_today)
                                : IconButton(
                                    tooltip: 'Clear date of birth',
                                    onPressed: busy
                                        ? null
                                        : () => setState(() => birth = null),
                                    icon: const Icon(Icons.close)),
                            onTap: busy
                                ? null
                                : () async {
                                    final selected = await showDatePicker(
                                        context: context,
                                        initialDate: birth ?? DateTime(2000),
                                        firstDate: DateTime(1000),
                                        lastDate: DateTime.now());
                                    if (selected != null && mounted) {
                                      setState(() => birth = selected);
                                    }
                                  }),
                        if (identity == 'ACCOUNT') ...[
                          TextFormField(
                              controller: phone,
                              enabled: !busy,
                              maxLength: 32,
                              keyboardType: TextInputType.phone,
                              decoration: const InputDecoration(
                                  labelText: 'Mobile number',
                                  hintText: '+91 98765 43210')),
                          TextFormField(
                              controller: email,
                              enabled: !busy,
                              maxLength: 254,
                              keyboardType: TextInputType.emailAddress,
                              decoration:
                                  const InputDecoration(labelText: 'Email'),
                              validator: (v) => v != null &&
                                      v.trim().isNotEmpty &&
                                      !RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')
                                          .hasMatch(v.trim())
                                  ? 'Enter a valid email'
                                  : null),
                          select('Phone and email', contactPrivacy, {
                            'PRIVATE': 'Private - only me',
                            'INVITE': 'Matching and invitation only',
                          }, (value) => contactPrivacy = value),
                          const Text(
                              'Enter a mobile number or email to link an existing account or invite someone.')
                        ],
                        select(
                            'View',
                            scope,
                            {
                              'TREE': 'Tree members',
                              'FRIENDS_RELATIVES': 'Friends & relatives',
                              'RELATIVES': 'Relatives',
                              'FRIENDS': 'Friends',
                              'PUBLIC': 'Public'
                            },
                            (v) => scope = v),
                        if (child && partners.length == 1 && !unknown)
                          Text(
                              'Other parent: ${people.firstWhere((p) => p["id"] == partners.single)["displayName"]}'),
                        if (child && partners.length > 1 && !unknown)
                          DropdownButtonFormField<int>(
                              key: ValueKey('parent-$anchor'),
                              initialValue: parent,
                              isExpanded: true,
                              decoration: const InputDecoration(
                                  labelText: 'Other parent'),
                              items: [
                                for (final id in partners)
                                  DropdownMenuItem(
                                      value: id,
                                      child: Text(
                                          '${people.firstWhere((p) => p['id'] == id)['displayName']}'))
                              ],
                              onChanged: busy
                                  ? null
                                  : (v) => setState(() => parent = v)),
                        if (child)
                          CheckboxListTile(
                              contentPadding: EdgeInsets.zero,
                              title: const Text('Other parent not known'),
                              value: unknown,
                              onChanged: busy
                                  ? null
                                  : (v) => setState(() {
                                        unknown = v ?? false;
                                        parent = null;
                                      })),
                        if (error.isNotEmpty)
                          Text(error,
                              style: TextStyle(
                                  color: Theme.of(context).colorScheme.error)),
                        if (busy) const LinearProgressIndicator()
                      ])))),
          actions: [
            TextButton(
                onPressed: busy ? null : () => Navigator.pop(context),
                child: const Text('Cancel')),
            FilledButton(
                onPressed: busy ? null : save,
                child: const Text('Add relationship'))
          ]);
}
