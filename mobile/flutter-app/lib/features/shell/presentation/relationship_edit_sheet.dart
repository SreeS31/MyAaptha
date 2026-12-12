import 'package:myaaptha_mobile/core/models/date_display.dart';
import 'package:flutter/material.dart';
import '../../../core/models/network_models.dart';
import '../../../core/network/myaaptha_api.dart';
import 'family_parent_choice.dart';
import 'relationship_choices.dart';
import 'relationship_personal_fields.dart';

class RelationshipEditSheet extends StatefulWidget {
  const RelationshipEditSheet(
      {super.key, required this.api, required this.relationship});
  final MyAapthaApi api;
  final Relationship relationship;
  @override
  State<RelationshipEditSheet> createState() => _RelationshipEditSheetState();
}

class _RelationshipEditSheetState extends State<RelationshipEditSheet> {
  final form = GlobalKey<FormState>();
  late final TextEditingController name, phone, email, notes, company;
  late String type, visibility, category;
  String? gender, birth, death, milestone, otherParent, error, parentError;
  int? anchor;
  int version = 0;
  bool deceased = false, busy = false, loading = false;
  List<Person> options = [];
  List<Relationship> people = [];
  int? ownParentEdgeId;
  String ownOtherParent = 'unknown';
  List<Person> ownOptions = [];
  bool ownLoading = false;
  String? ownError;
  int ownVersion = 0;
  List<Relationship> get ownCandidates {
    final parents = people
        .where((r) =>
            r.relativeToUserId == widget.relationship.person.id &&
            isFamilyParent(r.type))
        .toList();
    final fathers =
        parents.where((r) => r.type.toLowerCase() == 'father').toList();
    return fathers.isNotEmpty ? fathers : parents;
  }

  Relationship? get ownEdge {
    for (final r in ownCandidates) {
      if (r.id == ownParentEdgeId) return r;
    }
    return null;
  }

  String ownInitialOtherParent(Relationship edge) {
    final other = people
        .where((r) =>
            r.relativeToUserId == widget.relationship.person.id &&
            isFamilyParent(r.type) &&
            r.person.id != edge.person.id)
        .toList();
    return (edge.coParentUserId ??
                (other.length == 1 ? other.single.person.id : null))
            ?.toString() ??
        'unknown';
  }

  Future<void> loadOwnParentOptions() async {
    final revision = ++ownVersion, edge = ownEdge;
    if (edge == null) {
      setState(() {
        ownLoading = false;
        ownOptions = [];
        ownError = null;
      });
      return;
    }
    setState(() {
      ownLoading = true;
      ownError = null;
      ownOptions = [];
      ownOtherParent = ownInitialOtherParent(edge);
    });
    try {
      final values = await widget.api
          .relationshipParentOptions(parentUserId: edge.person.id);
      if (mounted && revision == ownVersion) {
        setState(() => ownOptions = values);
      }
    } catch (e) {
      if (mounted && revision == ownVersion) setState(() => ownError = '$e');
    } finally {
      if (mounted && revision == ownVersion) setState(() => ownLoading = false);
    }
  }

  Widget ownParentFields() {
    if (ownCandidates.isEmpty) {
      return const ['brother', 'sister', 'sibling']
              .contains(widget.relationship.type.toLowerCase())
          ? const Text(
              'To record this person parents, choose their parent in Relationship to, select Son or Daughter, then choose the other parent.',
              style: TextStyle(fontSize: 12))
          : const SizedBox.shrink();
    }
    final edge = ownEdge, name = widget.relationship.person.displayName;
    final label = edge?.type.toLowerCase() == 'father'
        ? 'Mother'
        : edge?.type.toLowerCase() == 'mother'
            ? 'Father'
            : 'Other parent';
    return Card(
        child: Padding(
            padding: const EdgeInsets.all(12),
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Parents of $name',
                  style: const TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 10),
              if (ownCandidates.length > 1)
                DropdownButtonFormField<int>(
                    initialValue: ownParentEdgeId,
                    isExpanded: true,
                    decoration:
                        const InputDecoration(labelText: 'Recorded parent'),
                    items: [
                      for (final r in ownCandidates)
                        DropdownMenuItem(
                            value: r.id, child: Text(r.person.displayName))
                    ],
                    onChanged: (v) {
                      setState(() => ownParentEdgeId = v);
                      loadOwnParentOptions();
                    })
              else
                Text('${edge?.type}: ${edge?.person.displayName}'),
              if (ownLoading) const LinearProgressIndicator(),
              if (ownError != null) ...[
                Text('Parent choices could not be loaded: $ownError'),
                TextButton(
                    onPressed: loadOwnParentOptions,
                    child: const Text('Retry parent choices'))
              ],
              if (edge != null &&
                  !ownLoading &&
                  ownError == null &&
                  ownOptions.length > 1)
                Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: DropdownButtonFormField<String>(
                        key: ValueKey('own-parent-$ownParentEdgeId'),
                        initialValue: ownOtherParent,
                        isExpanded: true,
                        decoration:
                            InputDecoration(labelText: '$label of $name'),
                        items: [
                          const DropdownMenuItem(
                              value: 'unknown',
                              child: Text('Parent not specified')),
                          for (final p in ownOptions)
                            DropdownMenuItem(
                                value: '${p.id}', child: Text(p.displayName))
                        ],
                        onChanged: (v) => setState(() => ownOtherParent = v!)))
              else if (edge != null && !ownLoading && ownError == null)
                Text(
                    '$label: ${ownOptions.where((p) => p.id.toString() == ownOtherParent).map((p) => p.displayName).firstOrNull ?? 'Parent not specified'}'),
              const SizedBox(height: 8),
              const Text('Other children keep their own parent assignments.',
                  style: TextStyle(fontSize: 12)),
            ])));
  }

  @override
  void initState() {
    super.initState();
    final r = widget.relationship;
    name = TextEditingController(text: r.person.displayName);
    phone = TextEditingController(text: r.contactPhone);
    email = TextEditingController(text: r.contactEmail);
    notes = TextEditingController(text: r.notes);
    company = TextEditingController(text: r.visibilityCompany);
    type = r.type;
    visibility = r.visibilityScope;
    category = r.person.managedCategory ?? 'OTHER';
    gender = r.person.gender?.toUpperCase() ?? 'UNSPECIFIED';
    birth = r.dateOfBirth;
    death = r.dateOfDeath;
    milestone = r.milestoneDate;
    anchor = r.relativeToUserId;
    otherParent = r.coParentUserId?.toString() ?? 'unknown';
    deceased =
        r.deceased ?? ((death?.isNotEmpty ?? false) || category == 'MEMORIAL');
    _parents();
    widget.api.relationships().then((rows) {
      if (mounted) {
        setState(() {
          people = rows;
          if (ownCandidates.length == 1) {
            ownParentEdgeId = ownCandidates.first.id;
          }
        });
        loadOwnParentOptions();
      }
    }).catchError((Object e) {
      if (mounted) setState(() => error = e.toString());
    });
  }

  @override
  void dispose() {
    for (final controller in [name, phone, email, notes, company]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _parents() async {
    final current = ++version;
    if (!isFamilyChild(type) && !isFamilyParent(type)) {
      setState(() => loading = false);
      return;
    }
    setState(() {
      loading = true;
      parentError = null;
      options = [];
    });
    try {
      final rows = await widget.api.relationshipParentOptions(
          parentUserId:
              isFamilyParent(type) ? widget.relationship.person.id : anchor);
      if (mounted && version == current) setState(() => options = rows);
    } catch (e) {
      if (mounted && version == current) {
        setState(() => parentError = e.toString());
      }
    } finally {
      if (mounted && version == current) setState(() => loading = false);
    }
  }

  Future<void> _save() async {
    if (!form.currentState!.validate()) return;
    if (birth != null &&
        birth!.isNotEmpty &&
        death != null &&
        death!.isNotEmpty &&
        deceased &&
        death!.compareTo(birth!) < 0) {
      setState(() => error = 'Date of death must follow date of birth.');
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await widget.api
          .updateRelationship(widget.relationship, type, visibility, details: {
        'contactName': name.text.trim(),
        'contactPhone': phone.text.trim(),
        'contactEmail': email.text.trim(),
        'gender': gender ?? 'UNSPECIFIED',
        'dateOfBirth': birth ?? '',
        'dateOfDeath': deceased ? death ?? '' : '',
        'milestoneDate': milestone ?? '',
        'deceased': deceased,
        'notes': notes.text,
        'visibilityCompany':
            visibility == 'COLLEAGUES' ? company.text.trim() : null,
        'relativeToUserId': anchor,
        'changeRelativeTo': true,
        if (ownEdge != null &&
            ownOtherParent != ownInitialOtherParent(ownEdge!))
          'parentage': {
            'relationshipId': ownEdge!.id,
            'expectedCoParentUserId': ownEdge!.coParentUserId,
            'otherParentUnknown': ownOtherParent == 'unknown',
            if (ownOtherParent != 'unknown')
              'coParentUserId': int.parse(ownOtherParent),
          },
        if (widget.relationship.canEditManagedProfile)
          'managedCategory': category,
        if (options.length > 1 && otherParent == 'unknown')
          'otherParentUnknown': true,
        if (options.length > 1 &&
            otherParent != null &&
            otherParent != 'unknown')
          'coParentUserId': int.parse(otherParent!)
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final choiceReady = (!isFamilyChild(type) && !isFamilyParent(type)) ||
        (!loading &&
            parentError == null &&
            (options.length < 2 ||
                otherParent == 'unknown' ||
                options.any((p) => p.id.toString() == otherParent)));
    return PopScope(
        canPop: !busy,
        child: SizedBox(
            height: MediaQuery.sizeOf(context).height * .9,
            child: Padding(
                padding: EdgeInsets.only(
                    bottom: MediaQuery.viewInsetsOf(context).bottom),
                child: Column(children: [
                  Padding(
                      padding: const EdgeInsets.fromLTRB(20, 0, 12, 10),
                      child: Row(children: [
                        const Expanded(
                            child: Text('Edit relationship',
                                style: TextStyle(
                                    fontSize: 20,
                                    fontWeight: FontWeight.w600))),
                        IconButton(
                            tooltip: 'Close relationship editor',
                            onPressed:
                                busy ? null : () => Navigator.pop(context),
                            icon: const Icon(Icons.close))
                      ])),
                  Expanded(
                      child: SingleChildScrollView(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 20, vertical: 10),
                          child: Form(
                              key: form,
                              child: AbsorbPointer(
                                  absorbing: busy,
                                  child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.stretch,
                                      children: [
                                        TextFormField(
                                            controller: name,
                                            maxLength: 200,
                                            decoration: const InputDecoration(
                                                labelText: 'Person name'),
                                            validator: (v) =>
                                                v == null || v.trim().isEmpty
                                                    ? 'Enter a name'
                                                    : null),
                                        const SizedBox(height: 10),
                                        TextFormField(
                                            controller: phone,
                                            keyboardType: TextInputType.phone,
                                            decoration: const InputDecoration(
                                                labelText: 'Mobile number',
                                                hintText: '+91…')),
                                        const SizedBox(height: 10),
                                        TextFormField(
                                            controller: email,
                                            keyboardType:
                                                TextInputType.emailAddress,
                                            decoration: const InputDecoration(
                                                labelText: 'Email address'),
                                            validator: (v) => v != null &&
                                                    v.isNotEmpty &&
                                                    !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
                                                        .hasMatch(v)
                                                ? 'Enter a valid email'
                                                : null),
                                        const SizedBox(height: 10),
                                        DropdownButtonFormField<int>(
                                            initialValue: anchor ?? 0,
                                            isExpanded: true,
                                            decoration: const InputDecoration(
                                                labelText: 'Relationship to'),
                                            items: [
                                              const DropdownMenuItem(
                                                  value: 0, child: Text('You')),
                                              for (final row in people.where(
                                                  (r) =>
                                                      r.person.id !=
                                                      widget.relationship.person
                                                          .id))
                                                DropdownMenuItem(
                                                    value: row.person.id,
                                                    child: Text(
                                                        row.person.displayName,
                                                        overflow: TextOverflow
                                                            .ellipsis)),
                                              if (anchor != null &&
                                                  !people.any((r) =>
                                                      r.person.id == anchor))
                                                DropdownMenuItem(
                                                    value: anchor,
                                                    child: const Text(
                                                        'Current person'))
                                            ],
                                            onChanged: (value) {
                                              setState(() {
                                                anchor =
                                                    value == 0 ? null : value;
                                                otherParent = null;
                                              });
                                              _parents();
                                            }),
                                        const SizedBox(height: 10),
                                        DropdownButtonFormField<String>(
                                            initialValue:
                                                familyRelationshipTypes
                                                        .contains(type)
                                                    ? type
                                                    : null,
                                            hint: Text(type),
                                            decoration: const InputDecoration(
                                                labelText: 'Relationship'),
                                            items: [
                                              for (final value
                                                  in familyRelationshipTypes)
                                                DropdownMenuItem(
                                                    value: value,
                                                    child: Text(value))
                                            ],
                                            onChanged: (v) {
                                              setState(() {
                                                type = v!;
                                                otherParent = null;
                                              });
                                              _parents();
                                            }),
                                        if (loading)
                                          const LinearProgressIndicator(),
                                        if (isFamilyChild(type) ||
                                            isFamilyParent(type))
                                          FamilyParentChoice(
                                              key: ValueKey('$type-$anchor'),
                                              options: options,
                                              value: otherParent,
                                              onChanged: (v) => setState(
                                                  () => otherParent = v)),
                                        const SizedBox(height: 10),
                                        ownParentFields(),
                                        RelationshipPersonalFields(
                                            gender: gender,
                                            dateOfBirth: birth?.isEmpty == true
                                                ? null
                                                : birth,
                                            onGenderChanged: (v) =>
                                                setState(() => gender = v),
                                            onDateOfBirthChanged: (v) =>
                                                setState(() => birth = v)),
                                        const SizedBox(height: 10),
                                        _date(
                                            'Relationship / anniversary date',
                                            milestone,
                                            (v) =>
                                                setState(() => milestone = v)),
                                        const SizedBox(height: 10),
                                        DropdownButtonFormField<String>(
                                            initialValue: visibility,
                                            decoration: const InputDecoration(
                                                labelText: 'View'),
                                            items: relationshipVisibilityScopes
                                                .map((scope) => DropdownMenuItem(
                                                    value: scope,
                                                    child: Text(
                                                        relationshipVisibilityLabel(
                                                            scope))))
                                                .toList(),
                                            onChanged: (v) => setState(
                                                () => visibility = v!)),
                                        if (visibility == 'COLLEAGUES')
                                          Padding(
                                              padding: const EdgeInsets.only(
                                                  top: 10),
                                              child: TextFormField(
                                                  controller: company,
                                                  decoration:
                                                      const InputDecoration(
                                                          labelText: 'Company'),
                                                  validator: (v) => v == null ||
                                                          v.trim().isEmpty
                                                      ? 'Enter a company from your career profile'
                                                      : null)),
                                        if (widget
                                            .relationship.canEditManagedProfile)
                                          Padding(
                                              padding: const EdgeInsets.only(
                                                  top: 10),
                                              child: DropdownButtonFormField<
                                                      String>(
                                                  key: ValueKey(
                                                      'category-$category'),
                                                  initialValue: category,
                                                  decoration: const InputDecoration(
                                                      labelText:
                                                          'Managed person category'),
                                                  items: const [
                                                    DropdownMenuItem(
                                                        value: 'CHILD',
                                                        child: Text(
                                                            'Child / dependent')),
                                                    DropdownMenuItem(
                                                        value: 'MEMORIAL',
                                                        child: Text(
                                                            'Memorial person')),
                                                    DropdownMenuItem(
                                                        value: 'OTHER',
                                                        child: Text(
                                                            'Other managed person'))
                                                  ],
                                                  onChanged: (v) =>
                                                      setState(() {
                                                        category = v!;
                                                        deceased =
                                                            v == 'MEMORIAL';
                                                        if (!deceased) {
                                                          death = null;
                                                        }
                                                      }))),
                                        CheckboxListTile(
                                            contentPadding: EdgeInsets.zero,
                                            controlAffinity:
                                                ListTileControlAffinity.leading,
                                            title: const Text(
                                                'This person is deceased'),
                                            value: deceased,
                                            onChanged: (v) => setState(() {
                                                  deceased = v!;
                                                  if (!deceased) death = null;
                                                  if (widget.relationship
                                                      .canEditManagedProfile) {
                                                    category = deceased
                                                        ? 'MEMORIAL'
                                                        : category == 'MEMORIAL'
                                                            ? 'OTHER'
                                                            : category;
                                                  }
                                                })),
                                        if (deceased)
                                          _date('Date of death', death,
                                              (v) => setState(() => death = v)),
                                        const SizedBox(height: 10),
                                        TextFormField(
                                            controller: notes,
                                            maxLength: 4000,
                                            minLines: 3,
                                            maxLines: 5,
                                            decoration: const InputDecoration(
                                                labelText: 'Notes')),
                                        const Text(
                                            'Contact details and notes are private to you.',
                                            style: TextStyle(
                                                fontSize: 12,
                                                color: Colors.blueGrey)),
                                        if (error != null)
                                          Text(error!,
                                              style: const TextStyle(
                                                  color: Colors.red)),
                                        if (parentError != null) ...[
                                          const SizedBox(height: 10),
                                          Text(parentError!,
                                              style: const TextStyle(
                                                  color: Colors.red)),
                                          TextButton(
                                              onPressed: _parents,
                                              child: const Text(
                                                  'Retry parent choices'))
                                        ],
                                      ]))))),
                  Padding(
                      padding: const EdgeInsets.all(16),
                      child: Row(children: [
                        Expanded(
                            child: OutlinedButton(
                                onPressed:
                                    busy ? null : () => Navigator.pop(context),
                                child: const Text('Cancel'))),
                        const SizedBox(width: 12),
                        Expanded(
                            child: FilledButton(
                                onPressed: busy ||
                                        !choiceReady ||
                                        ownLoading ||
                                        ownError != null
                                    ? null
                                    : _save,
                                child: Text(busy ? 'Saving…' : 'Save changes')))
                      ]))
                ]))));
  }

  Widget _date(String label, String? value, ValueChanged<String?> change) =>
      TextFormField(
          key: ValueKey('$label-$value'),
          initialValue: formatDate(value),
          readOnly: true,
          decoration: InputDecoration(
              labelText: label,
              suffixIcon: value == null || value.isEmpty
                  ? const Icon(Icons.calendar_today_outlined)
                  : IconButton(
                      tooltip: 'Clear $label',
                      onPressed: () => change(null),
                      icon: const Icon(Icons.close))),
          onTap: () async {
            final selected = await showDatePicker(
                context: context,
                initialDate: DateTime.tryParse(value ?? '') ?? DateTime.now(),
                firstDate: DateTime(1000),
                lastDate: label == 'Relationship / anniversary date'
                    ? DateTime(2100)
                    : DateTime.now());
            if (selected != null) {
              change(
                  '${selected.year.toString().padLeft(4, '0')}-${selected.month.toString().padLeft(2, '0')}-${selected.day.toString().padLeft(2, '0')}');
            }
          });
}
