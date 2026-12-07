# Household financial planning

Finance now contains an **Income, expenses & household planning** section above actual transactions. On Flutter, open the matching household planning card from Finance.

1. Add income sources such as salary, business, rent, FD returns, pension or other income. Give each a name, amount, frequency, start/end dates and optional annual increase.
2. Add rent, EMIs, fees, groceries, healthcare, insurance, utilities and other expenses. Monthly, quarterly, yearly and one-time schedules are supported. Future start dates and separate end/start-dated entries model future sources and changes.
3. Review relationship suggestions or add dependants manually. Confirm dates and budgets; the relationship tree is never edited automatically. Unknown dates are flagged instead of inventing ages or costs. The editable child support-age suggestion is 21; other people default to 120 so the owner explicitly chooses their support period.
4. Set starting cash, currency, inflation, assumed cash returns, scenario adjustments and savings goals. Save the plan to sync it across devices. Create any number of separate household plans.
5. Calculate 5/10/15/20/25/30-year projections. Review monthly, quarterly or yearly tables, category summaries, cash-flow milestones, scenario comparisons and savings gaps. Web also provides an accessible cash-balance chart and printable summary/PDF; both clients export projection CSV.

## Calculation contract

Planned payments occur in their start month and then at their selected interval, with end months inclusive. Amounts are amounts at the entry's start date. Annual increases apply at yearly anniversaries; a blank expense increase inherits plan inflation, while a blank income increase is zero. Planning uses calendar months, not bank settlement dates. Reports group those months into calendar quarters/years; a plan starting mid-year has partial first/last calendar-year groups.

Dependant education and healthcare are monthly budgets. Age transitions occur in the birthday month, including leap-year birthdays. College costs replace school costs at the chosen age; support ends at the selected support age. Healthcare has its own editable annual increase and optional age-based multiplier. These are owner-provided budgets, not inferred diagnoses or predictions about an individual. Avoid duplicating those costs as separate recurring items.

Assumed annual cash returns are converted to an equivalent compounded monthly rate and applied to positive opening cash only. Negative cash does not accrue borrowing interest. Cash balance is not net worth, portfolio value, loan amortization or a tax calculation. Inflation-adjusted balance is discounted to plan-start purchasing power. Calculations round monthly currency movements to two decimals.

All default base rates are zero; the two named comparison scenarios have visible, editable illustrative percentage-point changes. Combined scenario rates are bounded to −100% through +100%. They are assumptions, not live market data, recommendations or guaranteed returns. Goals independently compare a target with the same future cash balance; they do not reserve or deduct money. Actual transactions and imports are never automatically mixed into forecasts or created from planned items.

Insights are grounded in the calculation: first-year cash flow, the largest planned cost category, cash-shortfall timing and missing dates. No external AI provider or user-specific provider setup is required. Optional external model explanations are outside this implementation; existing provider/budget/consent gates remain separate.

## API and privacy

Completed entries and edits now save automatically to the authenticated account, including removals and plan settings. Web saves are serialized after a short typing pause; native completed-form edits save immediately. A visible status distinguishes pending/failed writes from confirmed database saves. The final Save plan button remains available for an explicit retry but is not required after each entry.

Web unfinished entries and failed-save plans are kept in account-scoped session storage in the current browser tab. Returning to Finance or refreshing recovers that draft after the session identity is checked. It is not a permanent backup, is not shared across devices, and is cleared on explicit sign-out. Private browsing, storage restrictions or closing the tab may remove it; a storage failure is shown. In-flight saves never replace newer edits. Cross-device version conflicts require review rather than silent overwriting. Navigation waits for a pending save or asks before leaving an unfinished/failed draft.

Migration V91 adds a nullable owner-scoped creation request UUID with a unique index. New web/native clients reuse it when retrying an initial create after a lost response. Creation retries return the original plan without overwriting it; newer local edits then use a version-checked update. Older clients remain compatible. This prevents duplicate plans on retries and keeps encryption and ownership rules intact.

`/api/finance/plans` provides account-owned list/create; `/{id}` provides get/update/delete with version checks; `/people` provides only owned relationship suggestions; `/preview` calculates an unsaved plan; `/export` provides CSV. Web cookie sessions and native bearer sessions share these contracts. Save conflicts retain drafts; explicit reload/new-plan controls prevent silent overwrites. Deletes require the reviewed version.

Migration V89 adds `household_financial_plans`. The complete plan payload, including amounts, names and dependant dates, uses the existing authenticated field encryption and key-rotation tooling. Ownership is derived from the authenticated principal, never from submitted IDs. Known deceased relationship records are excluded from suggestions; managed birth dates are reused only for their actual guardian. Plans do not alter relationships, contacts, actual transactions, provider credentials or administrator permissions.

Per-request safety bounds apply to item/person/scenario payload sizes; there is no fixed number-of-plans business restriction. Very large plans can be split into independent plans. No mixed-currency conversion is implied.

## Verification

Backend checks cover scheduled/future payments, annual increases, age transitions, inflation and returns, horizons/goals, encrypted storage, account isolation, stale saves/deletes, invalid/null input, exports and existing statement imports. The isolated production-profile smoke check additionally exercises household create/update/forecast/delete and cross-account/version denial using a disposable database.

Desktop/mobile browser checks exercise entry, save/reload, reviewed dependant suggestions, conflicts, projections, CSV and WCAG AA. Native widget checks exercise entry, preserved failed-save drafts, dialog lifetimes and reviewed dependant forms. Physical-device and provider/store launch gates remain independent; no real customer financial data is used in tests.
