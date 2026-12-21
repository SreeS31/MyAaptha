# MyAaptha member agent permissions

Applies to web and native clients. The birthday interface is currently web only. A client cannot grant tool access. Each new capability requires a separate server entry point, tests and policy review. There is no model-callable dispatch endpoint. All operations outside this allowlist are unavailable to the pilot, including approved writes from other products.

| Area | Permitted in the pilot | Future review required |
| --- | --- | --- |
| Calendar and dashboard | Read the member's upcoming birthday suggestions for today through day six. | Other dates, meetings, invitations, reminders and delivery |
| Messages and notifications | Local greeting template, edit and discard | Preview recipient and exact text, reauthorize, deduplicate and confirm delivery |
| People, managed profiles, contacts and tree | Only calendar-derived names and occurrences for permitted birthday entries | Search, imports, introductions and relationship changes |
| Circles, followers and discovery | None | Visibility, current membership and mutual consent |
| Timeline, diary, media, feed and stories | None | Source consent and audience confirmation |
| Profile, interests, advisors and career | None | Opt-in scoped planning, confirm profile edits |
| Health, finance and trust | None | Separate sensitive-source consent. Never delegate prescriptions, transfers or emergency access. |
| Authentication, settings, recovery, security, moderation, reports, launch board and work chat | None | Manual administration only |

## Contract

POST `/api/ai/companion/birthdays` uses the authenticated principal, explicit consent and an IANA time zone. Require AI, sensitive processing and personalization at every lookup. Read owner-scoped calendar suggestions only. Exclude either direction of blocking including customized sources. No circle or friend graph traversal. Return name, occurrence date and source with no-store. Never return account IDs, birth year fields, contact fields or other calendar records. Treat values as plain text. Do not persist drafts, add to chat context, send to a model or execute instructions in names.

## Pilot review

Compare the existing calendar and assistant with volunteers in English and Telugu. Record aggregate completion time, successful drafts, edits and language feedback without names or message bodies. Test empty results, identical names, local midnight, leap days, year boundaries, revoked preferences, both block directions and a customized blocked source. Close the panel or clear chat to discard. Stop on a disclosure. Revert the pilot release if necessary. M12.5 remains a prerequisite for external processing and M15.5 for broad scale claims.
