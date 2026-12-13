# Shared-tree additions and date presentation

## Connected members can grow the existing tree

Open **Relationship tree → Shared trees**, expand the relevant tree, then choose **Add relationship**. Select **Relationship to**, choose the relationship and person details, and submit. The new node belongs to the selected tree; creating a separate tree or copying existing people is unnecessary. Expand the relevant branch to view its members.

- The server permits additions only for an active, connected member whose own connection is visible in the tree. Public browsing alone grants no write permission.
- Existing nodes cannot be replaced by an add request. Ordinary ownership checks still protect editing and deletion.
- Existing accounts are linked by their supplied contact details; their account profile is not overwritten. Managed people retain the contributing member as guardian.
- The API records the contributor and notifies the tree owner. Shared responses exclude phone numbers, email, private notes and birth dates.
- Parent choices come from the API's recorded relationships, including known father/mother pairs. Hidden partners are excluded. A selector appears when multiple permitted parents exist; a single known parent is identified, and the unknown-parent checkbox can be checked or unchecked.
- The migration adds contribution records without rewriting existing relationship rows. The approved layout, generation levels, spouse connectors, zoom and keyword highlighting remain unchanged.

## Date presentation

Shared web/native presentation helpers use DD-MM-YYYY dates and 24-hour times. Profile details, relationship date labels, message metadata, reports, calendar labels and other timestamp views use these helpers. Native profile dates use a picker while retaining the underlying ISO editing value. Birth-date bounds use the local calendar day.

API payloads, exports and stored dates retain their existing machine-readable ISO format. Explicit report timezones are preserved. Calendar-only dates are not treated as midnight UTC, avoiding a birth-date shift for users west of UTC. Partial timeline dates retain their original year/month precision. Platform date-picker chrome can follow device conventions.

## Acceptance scope

Focused checks cover contributor and public-viewer permissions, blocked accounts, hidden membership, duplicate protection, transaction rollback, guardian attribution and multiple-spouse/inferred-parent selection. Browser checks cover retries without losing entered details and the existing family layout on desktop, mobile and iPhone. Native checks cover the form, parent choices, checkbox toggling and ISO date-value preservation.

The exact release must pass full CI, production-profile smoke tests and scanned container-image checks before deployment. Runtime verification is retained privately; no backup paths, account-security state or private runtime records are published here.

The wider launch-board requests for local kinship terminology, missing-information markers, AI/event suggestions and provider/device-dependent acceptance remain open. This delivery does not mark those broad tasks complete.

## Verified release

Deployed on 13-12-2026 from `f3e21f8eb51a5735a05fbff8a69ec99013eb36bb`.
Full [CI](https://github.com/SreeS31/MyAaptha/actions/runs/49002076604) and [deployment-image validation](https://github.com/SreeS31/MyAaptha/actions/runs/49002083210) passed. Hosted browser acceptance passed 14 desktop/mobile cases and seven iPhone WebKit cases, using mocked APIs without modifying live user records. Runtime health, authentication gates, contribution eligibility and fresh backup restoration were verified.

Android beta build 8 is available from the existing [download page](https://35-244-31-192.sslip.io/download). Its APK signature and public download were verified, and the signing certificate matches the previous beta for in-place upgrades. Native iOS distribution still requires Apple enrollment and signing.
