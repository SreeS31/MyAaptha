import 'dart:convert';
import 'dart:async';
import 'dart:math';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import '../../../core/models/date_display.dart';
import '../../../core/network/myaaptha_api.dart';
import 'finance_dictation.dart';

Map<String, dynamic> newHouseholdPlan() => {
      'name': 'My household plan',
      'currency': 'INR',
      'startDate': DateTime.now().toIso8601String().substring(0, 10),
      'openingBalance': 0,
      'inflationPct': 0,
      'annualReturnPct': 0,
      'items': <dynamic>[],
      'dependants': <dynamic>[],
      'goals': <dynamic>[],
      'scenarios': [
        {
          'name': 'Cautious',
          'incomeDeltaPct': -2,
          'expenseDeltaPct': 2,
          'returnDeltaPct': -2
        },
        {
          'name': 'Optimistic',
          'incomeDeltaPct': 2,
          'expenseDeltaPct': -1,
          'returnDeltaPct': 2
        },
      ],
    };

class HouseholdFinanceScreen extends StatefulWidget {
  const HouseholdFinanceScreen({super.key, required this.api});
  final MyAapthaApi api;
  @override
  State<HouseholdFinanceScreen> createState() => _HouseholdFinanceState();
}

class _Field {
  const _Field(this.key, this.label,
      {this.kind = 'text',
      this.optional = false,
      this.min,
      this.max,
      this.options});
  final String key, label, kind;
  final bool optional;
  final num? min, max;
  final List<String>? options;
}

class _HouseholdFinanceState extends State<HouseholdFinanceScreen> {
  Map<String, dynamic> plan = newHouseholdPlan();
  List<Map<String, dynamic>> plans = [], people = [];
  Map<String, dynamic>? selected, projection;
  int budgetChoice = 0;
  bool busy = false, loaded = false, dirty = false, saving = false;
  int revision = 0;
  Future<void>? saveOperation;
  static String requestKey() {
    final random = Random.secure();
    final bytes = List.generate(16, (_) => random.nextInt(256));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
    return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
  }

  String creationKey = requestKey();
  Future<void> saveChanges({bool manual = false}) async {
    if (saveOperation != null) {
      await saveOperation;
      return;
    }
    if (!loaded) return;
    final completion = Completer<void>();
    saveOperation = completion.future;
    if (mounted) {
      setState(() {
        saving = true;
        error = null;
      });
    }
    try {
      do {
        final snapshot =
            Map<String, dynamic>.from(jsonDecode(jsonEncode(plan)) as Map);
        final atRevision = revision, current = selected;
        final saved = await widget.api.saveHouseholdPlan(snapshot,
            id: current?['id'] as int?,
            version: current?['version'] as int? ?? 0,
            clientRequestId: creationKey);
        selected = saved;
        plans = [saved, ...plans.where((p) => p['id'] != saved['id'])];
        final replay =
            current == null && !mapEqualsDeep(saved['data'], snapshot);
        if (atRevision == revision && !replay) {
          dirty = false;
          notice =
              manual ? 'Household plan saved.' : 'Changes saved automatically.';
        }
        if (mounted) setState(() {});
      } while (dirty);
      if (manual && mounted && notice != null) {
        ScaffoldMessenger.maybeOf(context)?.hideCurrentSnackBar();
        ScaffoldMessenger.maybeOf(context)
            ?.showSnackBar(SnackBar(content: Text(notice!)));
      }
    } catch (e) {
      if (mounted) {
        setState(() => error =
            '$e. Changes are not saved yet. Stay on this page and retry Save plan.');
        ScaffoldMessenger.maybeOf(context)?.hideCurrentSnackBar();
        ScaffoldMessenger.maybeOf(context)
            ?.showSnackBar(SnackBar(content: Text(error!)));
      }
    } finally {
      saveOperation = null;
      completion.complete();
      if (mounted) setState(() => saving = false);
    }
  }

  bool mapEqualsDeep(dynamic first, dynamic second) {
    if (first is Map && second is Map) {
      return first.length == second.length &&
          first.keys.every((key) =>
              second.containsKey(key) &&
              mapEqualsDeep(first[key], second[key]));
    }
    if (first is List && second is List) {
      return first.length == second.length &&
          List.generate(first.length, (i) => i)
              .every((i) => mapEqualsDeep(first[i], second[i]));
    }
    return first == second;
  }

  String? error, notice;
  int years = 30;
  String period = 'YEAR';
  List<Map<String, dynamic>> rows(String key) => (plan[key] as List)
      .map((v) => Map<String, dynamic>.from(v as Map))
      .toList();
  String money(dynamic amount) =>
      '${plan['currency']} ${((amount as num?) ?? 0).toStringAsFixed(2)}';
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) run(load);
    });
  }

  Future<void> run(Future<void> Function() action) async {
    setState(() {
      busy = true;
      error = null;
      notice = null;
    });
    ScaffoldMessenger.maybeOf(context)?.hideCurrentSnackBar();
    try {
      await action();
      if (mounted && notice != null) {
        ScaffoldMessenger.maybeOf(context)
            ?.showSnackBar(SnackBar(content: Text(notice!)));
      }
    } catch (e) {
      if (mounted) {
        setState(() => error = '$e');
        ScaffoldMessenger.maybeOf(context)
            ?.showSnackBar(SnackBar(content: Text('$e')));
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> load() async {
    final saved = await widget.api.householdPlans();
    List<Map<String, dynamic>> suggestions = [];
    try {
      suggestions = await widget.api.householdPeople();
    } catch (_) {
      if (mounted) {
        setState(() => notice =
            'Relationship suggestions unavailable. You can add dependants manually.');
      }
    }
    if (!mounted) return;
    setState(() {
      plans = saved;
      people = suggestions;
      loaded = true;
      if (saved.isNotEmpty) {
        selected = saved.first;
        plan = Map<String, dynamic>.from(
            jsonDecode(jsonEncode(saved.first['data'])) as Map);
      }
    });
  }

  void change(Map<String, dynamic> values) {
    revision++;
    setState(() {
      plan = {...plan, ...values};
      dirty = true;
      projection = null;
      notice = null;
    });
    unawaited(saveChanges());
  }

  Future<bool> confirm(String title) async =>
      await showDialog<bool>(
          context: context,
          builder: (context) => AlertDialog(title: Text(title), actions: [
                TextButton(
                    onPressed: () => Navigator.pop(context, false),
                    child: const Text('Cancel')),
                FilledButton(
                    onPressed: () => Navigator.pop(context, true),
                    child: const Text('Continue'))
              ])) ??
      false;
  Future<void> choose(Map<String, dynamic>? saved) async {
    if (saving) return;
    if (dirty && !await confirm('Discard unsaved changes?')) return;
    creationKey = requestKey();
    if (!mounted) return;
    setState(() {
      selected = saved;
      plan = saved == null
          ? newHouseholdPlan()
          : Map<String, dynamic>.from(
              jsonDecode(jsonEncode(saved['data'])) as Map);
      dirty = false;
      projection = null;
      error = null;
      notice = null;
    });
  }

  Future<Map<String, dynamic>?> form(
      String title, Map<String, dynamic> value, List<_Field> fields) async {
    final controllers = {
      for (final field in fields)
        field.key: TextEditingController(text: '${value[field.key] ?? ''}')
    };
    final formKey = GlobalKey<FormState>();
    final route = DialogRoute<Map<String, dynamic>>(
        context: context,
        builder: (context) => AlertDialog(
                title: Text(title),
                content: SizedBox(
                    width: 560,
                    child: SingleChildScrollView(
                        child: Form(
                            key: formKey,
                            child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  for (final field in fields)
                                    Padding(
                                        padding:
                                            const EdgeInsets.only(bottom: 12),
                                        child: field.options != null
                                            ? DropdownButtonFormField<String>(
                                                initialValue: controllers[field.key]!
                                                    .text,
                                                isExpanded: true,
                                                decoration: InputDecoration(
                                                    labelText: field.label),
                                                items: {
                                                  ...field.options!,
                                                  controllers[field.key]!.text
                                                }
                                                    .map((v) => DropdownMenuItem(
                                                        value: v,
                                                        child: Text(v)))
                                                    .toList(),
                                                onChanged: (v) =>
                                                    controllers[field.key]!.text =
                                                        v ?? '')
                                            : TextFormField(
                                                controller:
                                                    controllers[field.key],
                                                maxLength: field.kind == 'text'
                                                    ? field.max?.toInt() ?? 100
                                                    : null,
                                                keyboardType: field.kind == 'number' ||
                                                        field.kind == 'int'
                                                    ? const TextInputType.numberWithOptions(
                                                        decimal: true,
                                                        signed: true)
                                                    : field.kind == 'date'
                                                        ? TextInputType.datetime
                                                        : TextInputType.text,
                                                decoration: InputDecoration(labelText: field.label, hintText: field.kind == 'date' ? 'YYYY-MM-DD' : null),
                                                validator: (text) {
                                                  final input =
                                                      text?.trim() ?? '';
                                                  if (input.isEmpty) {
                                                    return field.optional
                                                        ? null
                                                        : 'Required';
                                                  }
                                                  if (field.kind == 'date') {
                                                    final date =
                                                        DateTime.tryParse(
                                                            input);
                                                    if (!RegExp(r'^\d{4}-\d{2}-\d{2}$')
                                                            .hasMatch(input) ||
                                                        date == null ||
                                                        date
                                                                .toIso8601String()
                                                                .substring(
                                                                    0, 10) !=
                                                            input) {
                                                      return 'Use a valid YYYY-MM-DD date';
                                                    }
                                                  }
                                                  if (field.kind == 'number' ||
                                                      field.kind == 'int') {
                                                    final n =
                                                        num.tryParse(input);
                                                    if (n == null ||
                                                        !n.isFinite ||
                                                        (field.kind == 'int' &&
                                                            n != n.round())) {
                                                      return 'Enter a valid number';
                                                    }
                                                    if (field.min != null &&
                                                        n < field.min!) {
                                                      return 'Minimum ${field.min}';
                                                    }
                                                    if (field.max != null &&
                                                        n > field.max!) {
                                                      return 'Maximum ${field.max}';
                                                    }
                                                  }
                                                  return null;
                                                })),
                                ])))),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(context),
                      child: const Text('Cancel')),
                  FilledButton(
                      onPressed: () {
                        if (!formKey.currentState!.validate()) return;
                        final output = Map<String, dynamic>.of(value);
                        for (final field in fields) {
                          final input = controllers[field.key]!.text.trim();
                          output[field.key] = input.isEmpty && field.optional
                              ? null
                              : field.kind == 'number' || field.kind == 'int'
                                  ? num.parse(input)
                                  : input;
                        }
                        Navigator.pop(context, output);
                      },
                      child: const Text('Apply'))
                ]));
    final result = await Navigator.of(context).push(route);
    await route.completed;
    for (final controller in controllers.values) {
      controller.dispose();
    }
    return result;
  }

  Future<void> dictate(String direction) async {
    final draft = await showDialog<Map<String, dynamic>>(
        context: context,
        builder: (_) => FinanceDictation(direction: direction));
    if (mounted && draft != null) await editItem(direction, null, draft);
  }

  Future<void> editItem(String direction,
      [int? index, Map<String, dynamic>? draft]) async {
    final initial = index == null
        ? {
            'name': '',
            'direction': direction,
            'category': direction == 'INCOME' ? 'SALARY' : 'RENT',
            'amount': 0,
            'frequency': 'MONTHLY',
            'startDate': plan['startDate'],
            'endDate': null,
            'annualGrowthPct': null,
            ...?draft
          }
        : rows('items')[index];
    final result = await form(
        direction == 'INCOME' ? 'Income source' : 'Expense', initial, [
      const _Field('name', 'Name'),
      _Field('category', 'Category',
          options: direction == 'INCOME'
              ? [
                  'SALARY',
                  'BUSINESS',
                  'RENT',
                  'FD RETURNS',
                  'PENSION',
                  'FREELANCE',
                  'OTHER INCOME'
                ]
              : [
                  'RENT',
                  'EMI / LOAN',
                  'GROCERIES',
                  'FOOD',
                  'EDUCATION',
                  'CLOTHING',
                  'HOUSEHOLD',
                  'MAINTENANCE',
                  'HEALTH',
                  'INSURANCE',
                  'UTILITIES',
                  'TRANSPORT',
                  'TRAVEL',
                  'TAX',
                  'OTHER EXPENSE'
                ]),
      const _Field('amount', 'Amount at start date',
          kind: 'number', min: 0.01, max: 1000000000000),
      const _Field('frequency', 'Frequency',
          options: ['MONTHLY', 'QUARTERLY', 'YEARLY', 'ONCE']),
      const _Field('startDate', 'Start date', kind: 'date'),
      const _Field('endDate', 'End date (optional)',
          kind: 'date', optional: true),
      const _Field('annualGrowthPct',
          'Annual increase % (blank: inflation for costs, 0 for income)',
          kind: 'number', optional: true, min: -100, max: 100),
    ]);
    if (result != null && mounted) {
      final items = rows('items');
      if (index == null) {
        items.add(result);
      } else {
        items[index] = result;
      }
      change({'items': items});
    }
  }

  Future<void> editDependant({Map<String, dynamic>? person, int? index}) async {
    final initial = index == null
        ? {
            'name': person?['name'] ?? '',
            'relationshipId': person?['relationshipId'],
            'birthDate': person?['birthDate'],
            'supportUntilAge': person?['suggestedSupportUntilAge'] ?? 21,
            'collegeStartAge': 18,
            'schoolMonthly': 0,
            'collegeMonthly': 0,
            'medicalMonthly': 0,
            'medicalAnnualGrowthPct': 0,
            'medicalStepAge': 60,
            'medicalStepMultiplier': 1
          }
        : rows('dependants')[index];
    final result = await form('Dependant costs', initial, const [
      _Field('name', 'Name'),
      _Field('birthDate', 'Birth date (needed for age-based costs)',
          kind: 'date', optional: true),
      _Field('supportUntilAge', 'Support until age',
          kind: 'int', min: 1, max: 150),
      _Field('collegeStartAge', 'College starts at age',
          kind: 'int', min: 1, max: 100),
      _Field('schoolMonthly', 'School costs / month',
          kind: 'number', min: 0, max: 1000000000000),
      _Field('collegeMonthly', 'College costs / month',
          kind: 'number', min: 0, max: 1000000000000),
      _Field('medicalMonthly', 'Healthcare / month',
          kind: 'number', min: 0, max: 1000000000000),
      _Field('medicalAnnualGrowthPct', 'Healthcare annual increase %',
          kind: 'number', min: -100, max: 100),
      _Field('medicalStepAge', 'Healthcare change at age',
          kind: 'int', min: 0, max: 150),
      _Field('medicalStepMultiplier', 'Healthcare multiplier from that age',
          kind: 'number', min: 1, max: 10),
    ]);
    if (result != null && mounted) {
      final values = rows('dependants');
      if (index == null) {
        values.add(result);
      } else {
        values[index] = result;
      }
      change({'dependants': values});
    }
  }

  Future<void> editSettings() async {
    final result = await form('Plan assumptions', plan, const [
      _Field('name', 'Plan name'),
      _Field('currency', 'Currency', options: [
        'INR',
        'USD',
        'EUR',
        'GBP',
        'AED',
        'AUD',
        'CAD',
        'SGD',
        'JPY'
      ]),
      _Field('startDate', 'Plan start', kind: 'date'),
      _Field('openingBalance', 'Opening cash balance',
          kind: 'number', min: -1000000000000000, max: 1000000000000000),
      _Field('inflationPct', 'Annual cost inflation %',
          kind: 'number', min: -50, max: 100),
      _Field('annualReturnPct', 'Assumed annual cash return %',
          kind: 'number', min: -100, max: 100)
    ]);
    if (result != null && mounted) change(result);
  }

  Future<void> editGoal([int? index]) async {
    final result = await form(
        'Savings goal',
        index == null
            ? {'name': '', 'amount': 0, 'years': 5}
            : rows('goals')[index],
        const [
          _Field('name', 'Goal name'),
          _Field('amount', 'Target amount',
              kind: 'number', min: 0.01, max: 1000000000000000),
          _Field('years', 'Years from plan start', kind: 'int', min: 1, max: 30)
        ]);
    if (result != null && mounted) {
      final values = rows('goals');
      if (index == null) {
        values.add(result);
      } else {
        values[index] = result;
      }
      change({'goals': values});
    }
  }

  Future<void> editScenario(int index) async {
    final result = await form('Scenario adjustments (percentage points)',
        rows('scenarios')[index], const [
      _Field('name', 'Scenario name'),
      _Field('incomeDeltaPct', 'Income growth change (pp)',
          kind: 'number', min: -20, max: 20),
      _Field('expenseDeltaPct', 'Expense growth change (pp)',
          kind: 'number', min: -20, max: 20),
      _Field('returnDeltaPct', 'Return change (pp)',
          kind: 'number', min: -20, max: 20)
    ]);
    if (result != null && mounted) {
      final values = rows('scenarios');
      values[index] = result;
      change({'scenarios': values});
    }
  }

  Future<void> remove(String key, int index) async {
    if (await confirm('Remove this entry from the plan?') && mounted) {
      change({key: rows(key)..removeAt(index)});
    }
  }

  Widget actions(VoidCallback edit, VoidCallback remove) =>
      PopupMenuButton<String>(
          tooltip: 'Entry actions',
          onSelected: (value) => value == 'edit' ? edit() : remove(),
          itemBuilder: (_) => const [
                PopupMenuItem(value: 'edit', child: Text('Edit')),
                PopupMenuItem(value: 'remove', child: Text('Remove'))
              ]);
  Widget entries(String direction) {
    final items = rows('items');
    return Card(
        child: Padding(
            padding: const EdgeInsets.all(14),
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(
                  direction == 'INCOME'
                      ? 'Income sources'
                      : 'Expenditure details',
                  style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: direction == 'INCOME'
                          ? Colors.green.shade800
                          : Colors.deepOrange.shade800)),
              const SizedBox(height: 8),
              OutlinedButton.icon(
                  onPressed: busy || !loaded ? null : () => editItem(direction),
                  icon: const Icon(Icons.add),
                  label: Text(direction == 'INCOME'
                      ? 'Add income source'
                      : 'Add expense')),
              TextButton.icon(
                  onPressed: busy || !loaded ? null : () => dictate(direction),
                  icon: const Icon(Icons.mic_outlined),
                  label: Text(direction == 'INCOME'
                      ? 'Dictate income'
                      : 'Dictate expense')),
              if (!items.any((item) => item['direction'] == direction))
                Text(
                    direction == 'INCOME'
                        ? 'Salary, business, rent, FD returns, pension…'
                        : 'Rent, EMIs, fees, groceries, bills, healthcare…',
                    style: const TextStyle(fontSize: 12)),
              for (var index = 0; index < items.length; index++)
                if (items[index]['direction'] == direction)
                  ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text('${items[index]['name']}'),
                      subtitle: Text(
                          '${money(items[index]['amount'])} · ${items[index]['frequency']}\nFrom ${formatDate(items[index]['startDate'])}${items[index]['endDate'] == null ? '' : ' to ${formatDate(items[index]['endDate'])}'}'),
                      isThreeLine: true,
                      trailing: busy
                          ? null
                          : actions(() => editItem(direction, index),
                              () => remove('items', index))),
            ])));
  }

  Widget budgetOptions() {
    final result = projection!;
    final options = result['budgetOptions'] as List? ?? [];
    final selected = options.isEmpty ? null : options[budgetChoice] as Map;
    final years = (selected?['years'] ?? result['years']) as List;
    final savings = selected?['firstYearSavings'] as Map? ?? {};
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Compare budget plans',
              style: Theme.of(context).textTheme.titleMedium),
          if (selected != null) ...[
            DropdownButton<int>(
              isExpanded: true,
              value: budgetChoice,
              items: [
                for (var index = 0; index < options.length; index++)
                  DropdownMenuItem(
                      value: index,
                      child: Text(
                        "${options[index]['name']} ? ${money((options[index]['years'] as List).last['balance'])} ending cash",
                        overflow: TextOverflow.ellipsis,
                      )),
              ],
              onChanged: (value) {
                if (value != null) setState(() => budgetChoice = value);
              },
            ),
            Text('${selected['action']}'),
            Text(
                'First-year surplus or deficit ${money(selected['firstYearNet'])}'),
            Text(selected['firstCashShortfall'] == null
                ? 'Cash stays nonnegative throughout this projection.'
                : 'First projected cash shortfall in ${selected['firstCashShortfall']}.'),
            for (final entry in savings.entries)
              Text(
                  '${entry.key} ? ${money(entry.value)} less spending in year 1'),
            const Text(
                'Review shortfalls first. Consider saving part of any surplus for emergencies and upcoming family goals. Selecting a plan previews its assumptions.'),
          ],
          for (var index = 0; index < years.length; index++)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(selected == null
                  ? formatReportPeriod(years[index]['period'])
                  : "Year ${index + 1} · ${formatReportPeriod(years[index]['period'])}"),
              subtitle: Text(
                "Income ${money(years[index]['income'])} ? Expenses ${money(years[index]['spending'])}\n"
                "Surplus or deficit ${money(years[index]['net'])}\n"
                "Ending cash ${money(years[index]['balance'])} ? Inflation-adjusted ${money(years[index]['realBalance'])}",
              ),
            ),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final points = projection == null
        ? <dynamic>[]
        : (projection![period == 'MONTH'
            ? 'months'
            : period == 'QUARTER'
                ? 'quarters'
                : 'years'] as List);
    return PopScope(
        canPop: !dirty && !saving,
        onPopInvokedWithResult: (didPop, result) async {
          if (didPop) return;
          await saveChanges();
          if (!mounted) return;
          if ((!dirty ||
                  await confirm(
                      'Saving failed. Leave and discard the unsaved changes?')) &&
              context.mounted) {
            setState(() => dirty = false);
            if (context.mounted) Navigator.pop(context);
          }
        },
        child: Scaffold(
            appBar: AppBar(title: const Text('Household planning')),
            body: ListView(padding: const EdgeInsets.all(16), children: [
              if (busy) const LinearProgressIndicator(),
              if (error != null)
                Text(error!, style: TextStyle(color: Colors.red.shade800)),
              if (notice != null) Text(notice!),
              if (error != null && selected != null)
                Wrap(spacing: 8, children: [
                  OutlinedButton(
                      onPressed: busy
                          ? null
                          : () => run(() async {
                                final values =
                                    await widget.api.householdPlans();
                                final latest = values.firstWhere(
                                    (p) => p['id'] == selected!['id']);
                                if (!mounted) return;
                                await choose(latest);
                                if (mounted) setState(() => plans = values);
                              }),
                      child: const Text('Reload saved plan')),
                  TextButton(
                      onPressed: busy
                          ? null
                          : () => setState(() {
                                selected = null;
                                dirty = true;
                                notice =
                                    'Draft kept. Save plan to create a new copy.';
                              }),
                      child: const Text('Keep draft as new plan')),
                ]),
              if (!loaded && !busy)
                OutlinedButton(
                    onPressed: () => run(load),
                    child: const Text('Retry loading plans')),
              const Text(
                  'Plan future income and costs. Actual transactions stay separate.',
                  style: TextStyle(fontSize: 12)),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                  key: ValueKey('${selected?['id']}-${selected?['version']}'),
                  initialValue: selected?['id'] as int? ?? 0,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Saved plan'),
                  items: [
                    const DropdownMenuItem(
                        value: 0, child: Text('New unsaved plan')),
                    for (final saved in plans)
                      DropdownMenuItem(
                          value: saved['id'] as int,
                          child: Text('${(saved['data'] as Map)['name']}'))
                  ],
                  onChanged: busy || saving || !loaded
                      ? null
                      : (value) => choose(value == 0
                          ? null
                          : plans.firstWhere((p) => p['id'] == value))),
              const SizedBox(height: 12),
              Wrap(spacing: 8, runSpacing: 8, children: [
                FilledButton(
                    onPressed: busy || !loaded
                        ? null
                        : () => saveChanges(manual: true),
                    child: const Text('Save plan')),
                OutlinedButton(
                    onPressed:
                        busy || saving || !loaded ? null : () => choose(null),
                    child: const Text('New plan')),
                OutlinedButton(
                    onPressed: busy || !loaded ? null : editSettings,
                    child: const Text('Assumptions'))
              ]),
              Padding(
                  padding: const EdgeInsets.symmetric(vertical: 10),
                  child: Text(
                      '${plan['name']} · ${plan['currency']} · starts ${formatDate(plan['startDate'])}\n${saving ? 'Saving to your account…' : dirty ? 'Changes not saved yet — retry Save plan.' : 'Each completed entry saves automatically.'}',
                      style: const TextStyle(fontSize: 12))),
              entries('INCOME'),
              entries('EXPENSE'),
              Card(
                  child: ExpansionTile(
                      title: Text(
                          'Family & dependants (${rows('dependants').length})'),
                      children: [
                    Padding(
                        padding: const EdgeInsets.all(12),
                        child: Wrap(spacing: 8, children: [
                          OutlinedButton(
                              onPressed: busy ? null : () => editDependant(),
                              child: const Text('Add dependant')),
                          OutlinedButton(
                              onPressed: busy
                                  ? null
                                  : () async {
                                      final picked = await showModalBottomSheet<
                                              Map<String, dynamic>>(
                                          context: context,
                                          isScrollControlled: true,
                                          builder: (context) => SafeArea(
                                              child: SizedBox(
                                                  height:
                                                      MediaQuery.sizeOf(context)
                                                              .height *
                                                          .7,
                                                  child: ListView(children: [
                                                    const ListTile(
                                                        title: Text(
                                                            'Review relationship suggestions')),
                                                    for (final person
                                                        in people.where((p) => !rows(
                                                                'dependants')
                                                            .any((d) =>
                                                                d['relationshipId'] ==
                                                                p[
                                                                    'relationshipId'])))
                                                      ListTile(
                                                          title: Text(
                                                              '${person['name']}'),
                                                          subtitle: Text(
                                                              '${person['relationship']} · ${person['birthDate'] == null ? 'Birth date needed' : formatDate(person['birthDate'])}'),
                                                          onTap: () =>
                                                              Navigator.pop(
                                                                  context,
                                                                  person)),
                                                    if (people.isEmpty)
                                                      const ListTile(
                                                          title: Text(
                                                              'No suggestions. Add a dependant manually.'))
                                                  ]))));
                                      if (picked != null && mounted) {
                                        await editDependant(person: picked);
                                      }
                                    },
                              child: const Text('Choose relationships'))
                        ])),
                    const Padding(
                        padding: EdgeInsets.all(12),
                        child: Text(
                            'Review names and birth dates. Age-based costs stop at the chosen support age; missing dates are flagged. No tree records are changed.',
                            style: TextStyle(fontSize: 12))),
                    for (var index = 0;
                        index < rows('dependants').length;
                        index++)
                      ListTile(
                          title: Text('${rows('dependants')[index]['name']}'),
                          subtitle: Text(
                              'Support until ${rows('dependants')[index]['supportUntilAge']} · school ${money(rows('dependants')[index]['schoolMonthly'])} · college ${money(rows('dependants')[index]['collegeMonthly'])} · healthcare ${money(rows('dependants')[index]['medicalMonthly'])} / month'),
                          trailing: busy
                              ? null
                              : actions(() => editDependant(index: index),
                                  () => remove('dependants', index))),
                  ])),
              Card(
                  child: ExpansionTile(
                      title: const Text('Scenarios & savings goals'),
                      children: [
                    const Padding(
                        padding: EdgeInsets.all(12),
                        child: Text(
                            'Illustrative percentage-point changes, not predictions. Edit every rate to match your assumptions.',
                            style: TextStyle(fontSize: 12))),
                    for (var index = 0;
                        index < rows('scenarios').length;
                        index++)
                      ListTile(
                          title: Text('${rows('scenarios')[index]['name']}'),
                          subtitle: Text(
                              'Income ${rows('scenarios')[index]['incomeDeltaPct']} pp · costs ${rows('scenarios')[index]['expenseDeltaPct']} pp · return ${rows('scenarios')[index]['returnDeltaPct']} pp'),
                          trailing: IconButton(
                              tooltip: 'Edit scenario',
                              onPressed:
                                  busy ? null : () => editScenario(index),
                              icon: const Icon(Icons.edit_outlined))),
                    OutlinedButton(
                        onPressed: busy ? null : () => editGoal(),
                        child: const Text('Add savings goal')),
                    for (var index = 0; index < rows('goals').length; index++)
                      ListTile(
                          title: Text('${rows('goals')[index]['name']}'),
                          subtitle: Text(
                              '${money(rows('goals')[index]['amount'])} in ${rows('goals')[index]['years']} years'),
                          trailing: busy
                              ? null
                              : actions(() => editGoal(index),
                                  () => remove('goals', index)))
                  ])),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                  initialValue: years,
                  decoration:
                      const InputDecoration(labelText: 'Projection horizon'),
                  items: [
                    for (final value in [5, 10, 15, 20, 25, 30])
                      DropdownMenuItem(
                          value: value, child: Text('$value years'))
                  ],
                  onChanged: busy
                      ? null
                      : (value) => setState(() {
                            years = value!;
                            projection = null;
                          })),
              const SizedBox(height: 10),
              FilledButton(
                  onPressed: busy || !loaded
                      ? null
                      : () => run(() async {
                            final result = await widget.api
                                .previewHouseholdPlan(plan, years);
                            if (mounted) {
                              setState(() {
                                projection = result;
                                budgetChoice = 0;
                              });
                            }
                          }),
                  child: const Text('Calculate projections')),
              if (projection != null) ...[
                Card(
                    child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('$years-year outlook',
                                  style: const TextStyle(
                                      fontSize: 20,
                                      fontWeight: FontWeight.bold)),
                              Text(
                                  'First 12 months income: ${money(projection!['firstYearIncome'])}'),
                              Text(
                                  'First 12 months expenses: ${money(projection!['firstYearSpending'])}'),
                            ]))),
                budgetOptions(),
                for (final category in [
                  'incomeCategories',
                  'expenseCategories'
                ])
                  Card(
                      child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                    category == 'incomeCategories'
                                        ? 'Income by source · first 12 months'
                                        : 'Planned expenditure · first 12 months',
                                    style: const TextStyle(
                                        fontWeight: FontWeight.bold)),
                                for (final entry
                                    in (projection![category] as Map).entries)
                                  Padding(
                                      padding: const EdgeInsets.symmetric(
                                          vertical: 7),
                                      child: Text(
                                          '${entry.key}: ${money(entry.value)}'))
                              ]))),
                ExpansionTile(
                    title: const Text('Scenario comparison & goals'),
                    children: [
                      for (final value in projection!['scenarios'] as List)
                        ListTile(
                            title: Text(
                                '${value['name']}: ${money(value['balance'])}'),
                            subtitle: Text(
                                'Inflation-adjusted ${money(value['realBalance'])}')),
                      for (final value in projection!['goals'] as List)
                        ListTile(
                            title: Text(
                                '${value['name']} · ${value['years']} years'),
                            subtitle: Text(
                                'Target ${money(value['target'])} · projected gap ${money(value['shortfall'])}'))
                    ]),
                DropdownButtonFormField<String>(
                    initialValue: period,
                    decoration:
                        const InputDecoration(labelText: 'Report period'),
                    items: const [
                      DropdownMenuItem(value: 'MONTH', child: Text('Monthly')),
                      DropdownMenuItem(
                          value: 'QUARTER', child: Text('Quarterly')),
                      DropdownMenuItem(value: 'YEAR', child: Text('Yearly'))
                    ],
                    onChanged: busy
                        ? null
                        : (value) => setState(() => period = value!)),
                ExpansionTile(title: const Text('Projection table'), children: [
                  SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: DataTable(columns: const [
                        DataColumn(label: Text('Period')),
                        DataColumn(label: Text('Income')),
                        DataColumn(label: Text('Expenses')),
                        DataColumn(label: Text('Surplus')),
                        DataColumn(label: Text('Cash balance')),
                        DataColumn(label: Text('Inflation-adjusted'))
                      ], rows: [
                        for (final point in points)
                          DataRow(cells: [
                            DataCell(Text(formatReportPeriod(point['period']))),
                            for (final key in [
                              'income',
                              'spending',
                              'net',
                              'balance',
                              'realBalance'
                            ])
                              DataCell(Text(money(point[key])))
                          ])
                      ]))
                ]),
                OutlinedButton.icon(
                    onPressed: busy
                        ? null
                        : () => run(() async {
                              final bytes = await widget.api
                                  .exportHouseholdPlan(plan, years, period);
                              await FilePicker.platform.saveFile(
                                  dialogTitle: 'Save household projection',
                                  fileName: 'household-projection.csv',
                                  bytes: bytes);
                            }),
                    icon: const Icon(Icons.download_outlined),
                    label: const Text('Export projection CSV')),
                Card(
                    child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              for (final insight
                                  in projection!['insights'] as List)
                                Padding(
                                    padding: const EdgeInsets.only(bottom: 8),
                                    child: Text('$insight')),
                              ExpansionTile(
                                  title: const Text(
                                      'Calculation assumptions & limits'),
                                  children: [Text('${projection!['notice']}')])
                            ]))),
              ],
              if (selected != null)
                TextButton(
                    onPressed: busy
                        ? null
                        : () async {
                            if (await confirm(
                                'Delete saved plan? Actual transactions are not affected.')) {
                              await run(() async {
                                await widget.api.deleteHouseholdPlan(
                                    selected!['id'] as int,
                                    selected!['version'] as int);
                                if (mounted) {
                                  setState(() {
                                    plans.removeWhere(
                                        (p) => p['id'] == selected!['id']);
                                    selected = null;
                                    creationKey = requestKey();
                                    plan = newHouseholdPlan();
                                    dirty = false;
                                    projection = null;
                                    notice = 'Plan deleted.';
                                  });
                                }
                              });
                            }
                          },
                    child: const Text('Delete plan')),
            ])));
  }
}
