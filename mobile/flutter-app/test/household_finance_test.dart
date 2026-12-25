import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myaaptha_mobile/features/shell/presentation/finance_dictation.dart';
import 'package:myaaptha_mobile/core/network/myaaptha_api.dart';
import 'package:myaaptha_mobile/features/auth/models/auth_models.dart';
import 'package:myaaptha_mobile/features/shell/presentation/household_finance_screen.dart';

class HouseholdApi extends MyAapthaApi {
  HouseholdApi()
      : super(AuthTokenBundle(
            tokenType: 'Bearer',
            accessToken: 'test',
            refreshToken: 'test',
            expiresIn: 900));
  Map<String, dynamic>? saved, previewed;
  bool failSave = false;
  @override
  Future<List<Map<String, dynamic>>> householdPlans() async => [];
  @override
  Future<List<Map<String, dynamic>>> householdPeople() async => [
        {
          'relationshipId': 10,
          'name': 'Child example',
          'relationship': 'Son',
          'birthDate': '2015-05-01',
          'suggestedSupportUntilAge': 21
        }
      ];
  @override
  Future<Map<String, dynamic>> saveHouseholdPlan(Map<String, dynamic> data,
      {int? id, int version = 0, String? clientRequestId}) async {
    if (failSave) throw StateError('Plan changed on another device');
    saved = Map.of(data);
    return {'id': 1, 'version': version + 1, 'data': data};
  }

  @override
  Future<Map<String, dynamic>> previewHouseholdPlan(
      Map<String, dynamic> data, int years) async {
    previewed = Map.of(data);
    return {
      'months': [],
      'quarters': [],
      'years': [],
      'horizons': [
        {'years': 5, 'balance': 600000, 'realBalance': 600000}
      ],
      'scenarios': [],
      'goals': [],
      'incomeCategories': {'SALARY': 120000},
      'expenseCategories': {},
      'firstYearIncome': 120000,
      'firstYearSpending': 0,
      'insights': ['First 12 months: planned income 120000 INR.'],
      'notice': 'Assumptions, not guarantees.'
    };
  }
}

void main() {
  test('dictation parses localized amounts and rejects ambiguous payments', () {
    expect(
        financeDraft('ప్రతి మూడు నెలలకు స్కూల్ ఫీజు ౨౫,౦౦౦ రూపాయలు', 'EXPENSE'),
        {
          'name': 'స్కూల్ ఫీజు',
          'category': 'EDUCATION',
          'amount': 25000,
          'frequency': 'QUARTERLY'
        });
    expect(financeDraft('बीमा १२,००० रुपये सालाना।', 'EXPENSE')?['frequency'],
        'YEARLY');
    expect(financeDraft('एक बार बोनस ₹१,५०,०००.२५', 'INCOME')?['amount'],
        150000.25);
    expect(financeDraft('Home rent 15000 monthly', 'EXPENSE')?['category'],
        'RENT');
    for (final text in [
      'Rent 100 monthly yearly',
      'Rent 1,23 monthly',
      'Rent -200 monthly',
      'Rent 0 once',
      'Rent 50 60 monthly',
      'Rent 500'
    ]) {
      expect(financeDraft(text, 'EXPENSE'), isNull);
    }
  });
  testWidgets('dictation saves only corrected details after Apply',
      (tester) async {
    final api = HouseholdApi();
    await tester
        .pumpWidget(MaterialApp(home: HouseholdFinanceScreen(api: api)));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Dictate income'));
    await tester.tap(find.text('Dictate income'));
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextField, 'Review dictation'),
        'నెలకు జీతం ౫౦,౦౦౦');
    await tester.tap(find.text('Review item'));
    await tester.pumpAndSettle();
    expect(api.saved, isNull);
    expect(find.text('50000'), findsOneWidget);
    await tester.enterText(
        find.widgetWithText(TextFormField, 'Amount at start date'), '50500');
    await tester.tap(find.text('Apply'));
    await tester.pumpAndSettle();
    final item = (api.saved!['items'] as List).single;
    expect(item['amount'], 50500);
    expect(item['name'], 'జీతం');
    expect(item['frequency'], 'MONTHLY');
  });
  testWidgets('income entry persists and failed saves keep the draft',
      (tester) async {
    final api = HouseholdApi();
    await tester
        .pumpWidget(MaterialApp(home: HouseholdFinanceScreen(api: api)));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Add income source'));
    await tester.pumpAndSettle();
    await tester.enterText(
        find.widgetWithText(TextFormField, 'Name'), 'Salary');
    await tester.enterText(
        find.widgetWithText(TextFormField, 'Amount at start date'), '10000');
    await tester.tap(find.text('Apply'));
    await tester.pumpAndSettle();
    expect(find.text('Salary'), findsOneWidget);
    expect((api.saved!['items'] as List).single['amount'], 10000);
    api.failSave = true;
    await tester.ensureVisible(find.text('Save plan'));
    await tester.tap(find.text('Save plan'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Plan changed on another device'), findsWidgets);
    expect(find.text('Salary'), findsOneWidget);
    api.failSave = false;
    await tester.tap(find.text('Save plan'));
    await tester.pumpAndSettle();
    expect((api.saved!['items'] as List).single['amount'], 10000);
    expect(find.text('Household plan saved.'), findsWidgets);
    expect(tester.takeException(), isNull);
  });
  testWidgets(
      'relationship suggestions remain reviewable with age and cost fields',
      (tester) async {
    final api = HouseholdApi();
    await tester
        .pumpWidget(MaterialApp(home: HouseholdFinanceScreen(api: api)));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Family & dependants (0)'), 200,
        scrollable: find.byType(Scrollable).first);
    await tester.tap(find.text('Family & dependants (0)'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Choose relationships'));
    await tester.tap(find.text('Choose relationships'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Child example'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(TextFormField, 'Support until age'),
        findsOneWidget);
    expect(find.text('21'), findsOneWidget);
    await tester.tap(find.text('Apply'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Save plan'), -200,
        scrollable: find.byType(Scrollable).first);
    await tester.tap(find.text('Save plan'));
    await tester.pumpAndSettle();
    expect((api.saved!['dependants'] as List).single['relationshipId'], 10);
    expect(tester.takeException(), isNull);
  });
}
