# Relationship Tree acceptance record, 26 December 2026

Launch task `T-a02043ac-b2d6-441a-b0b0-5aaf62f4e7d6` covers generations, zoom, kinship labels, missing details and keyword search.

## How to verify

1. Open the family tree in desktop and mobile layouts. Zoom at a person using the mouse wheel and use the zoom controls to restore the view. Compare both sets of parents, spouses, siblings and children in the owner and shared views.
2. Select a reference person, then switch relationship labels to Telugu. More specific kinship terms depend on the available family links and dates. Confirm that changing labels leaves positions unchanged.
3. Search for a name, surname, gender, relationship, location, profession or age range. Try `profession:engineer location:hyderabad age:20-60` with matching synthetic data. Confirm highlights and navigate between matches.
4. Open a shared tree as a member. Review missing birth dates and move to the next flagged person. Save a date through Quick edit and verify the refreshed results. Reopen Calendar to verify the occasion. A failed read must offer retry without marking unknown dates as missing.
5. Open a public-only tree. Confirm that the member metadata call is absent. As an unrelated account, verify that direct access to the endpoint is denied. Check that hidden nodes and owner contacts are absent from responses.
6. On Flutter, open the shared tree owner's memory action. Confirm that it uses the owner's account ID. Check that pending accounts remain separate from managed profiles and missing-date warnings.

## Data boundaries

The new read-only endpoint is `GET /api/network/shared-trees/{ownerId}/search-metadata`. It checks active membership and tree visibility. Birth dates come from visible relationship rows already accessible through shared date editing. Occupation and location are limited to existing search fields available to the viewer. The response is marked no-store. No database migration or historical edits are required.

## Evidence

Local checks covered 52 backend tests, 90 browser scenarios across desktop and mobile including shared-tree reruns, and 28 Flutter tests. Browser fixtures use synthetic accounts. These checks do not establish app-store distribution, SMS provider delivery or production capacity at a million users.
