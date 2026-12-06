# Personal calendar and meetings

The Calendar workspace combines private relationship-date suggestions with saved occasions and meetings. Web: `/calendar`, under **My life > Calendar**. Native: **My life > Calendar**. Existing timeline history and circle polls/events remain available.

## Personal dates

- Birthdays, anniversaries and remembrance dates are suggested from the current user's relationship records, private person records and managed-person dates that the user is guardian of. Other people's private profile fields are not read.
- Person records take precedence over derived relationship dates. Repeated tree edges for the same person/date type are deduplicated. Known memorial/deceased records suppress birthday and anniversary greetings. A malformed legacy date is skipped.
- Suggestions appear in the month calendar without writing new tree nodes or saved events. **Customize date** saves a private override; it does not modify the relationship. Removing the override restores the underlying suggestion.
- Yearly occasions are all-day. February 29 is observed on February 28 in non-leap years. The original birth date is preserved. One-off meetings require a time, duration and explicit IANA time zone. Nonexistent times during daylight-saving transitions are rejected; an ambiguous fall-back time uses the earlier offset.
- Greeting drafts use deterministic templates, not an external AI provider. **Review greeting** lets the user choose a registered relationship person and edit the text. **Send greeting** is the explicit direct-message action. Reminder dates do not automatically send messages or initiate calls. Imported/unregistered contacts can use a copied draft; they cannot receive an in-app message before they have an account.
- A transactional receipt prevents retrying the same source/date/recipient from creating a second greeting. The existing direct-message block/access rules still apply. Remembrance drafts do not default to the deceased person as recipient.

## Saved events, invitations and calls

Events support type, title, date, optional time, duration (15–1440 minutes), time zone, annual recurrence, details, location, and an optional person or circle. Saving is private and sends no invitation. Events can be edited or deleted by their owner; optimistic versions reject stale writes/deletes and clients retain failed edit drafts.

**Send invitations** creates in-app invitations for the selected registered person or the circle's current members. The existing notification preference/provider system handles any enabled delivery channels; this feature does not configure or prove external delivery. Repeating the same event-version invitation action does not duplicate notifications. The organizer can save changes and explicitly send an updated invitation. Recipients can respond Going, Maybe or Not going. Changed recipients are removed from access immediately. Invitations never override current circle membership or account blocks.

Meeting actions reuse existing audio/video calling. The calendar validates access and returns a target; the call client obtains media permission before starting the call. Circle calls currently support **eight participants**, not unlimited conference attendance. Declined invitations do not show calendar call actions. Nothing starts automatically at the scheduled time. Physical-device, mobile-network, background and provider acceptance remain separate launch gates.

**Save to device calendar / Export event** downloads an authenticated `.ics` file with escaped/folded UTF-8 content, UTC timed boundaries, annual recurrence for all-day occasions, stable event UID and update sequence. The February 29 recurrence observes the last day of February. Export is a user-initiated file; there is no background Google/Outlook calendar synchronization. No calendar provider credentials are required.

## API and storage

| Endpoint | Behavior |
| --- | --- |
| `GET /api/calendar/events?from=YYYY-MM-DD&to=YYYY-MM-DD` | Own and explicitly invited occurrences; maximum 370-day query window. Revoked memberships are filtered. |
| `POST /api/calendar/events` | Create `{version: 0, data: {...}}`. |
| `GET /api/calendar/events/{id}` | Authorized saved event. |
| `PUT /api/calendar/events/{id}` | Owner-only `{version, data}`; stale version returns 409. |
| `DELETE /api/calendar/events/{id}?version=N` | Owner-only delete with version check. |
| `GET /api/calendar/options` | Registered relationship people and current circles; no global user directory. |
| `GET /api/calendar/suggestions?from=...&to=...` | Owner-private occasions and editable greeting text. |
| `POST /api/calendar/events/{id}/invite?version=N` | Organizer's explicit, version-deduplicated invitations. |
| `POST /api/calendar/events/{id}/response` | Invited user's `{response: "GOING"|"MAYBE"|"DECLINED"}`. |
| `GET /api/calendar/events/{id}/call-options` | Authorized meeting `{scope, targetId}`; does not start a call. |
| `POST /api/calendar/greetings` | Explicit `{key, date, recipientId, message}`; source checked against own occasions. Returns `sent` / `alreadySent`. |
| `GET /api/calendar/events/{id}/export` | Owner/invitee `.ics` download with `Cache-Control: no-store`. |

The event data contract is `{title, kind, date, time, durationMinutes, zone, yearly, details, location, personId, circleId, sourceKey}`. Kinds: `BIRTHDAY`, `ANNIVERSARY`, `REMEMBRANCE`, `MEETING`, `OTHER`. Choose a person or circle, not both. `sourceKey` links an optional private suggestion override. Event views include version, owner, edit permission, own RSVP, occurrence dates and response counts.

Migration V90 adds `calendar_events`, `calendar_invitations` and `calendar_greetings`, all with user/event foreign-key cleanup. Event payloads use the existing field-encryption converter and key-rotation registry. Invitation/receipt routing metadata is stored separately. The service derives identity from the authenticated principal. Unrelated users get 404; membership/target validation occurs server-side. Only the narrow calendar edit/delete endpoints are added to member-level security rules.

## Validation

Focused backend tests cover ownership, removed-member access, stale versions, DST/leap dates, memorial suppression, source overrides, safe export and invitation/greeting retry deduplication. Desktop/mobile browser tests cover private save, explicit invitations, conflict draft retention, repeated greetings, RSVP, checkbox toggling, responsive layout and WCAG AA checks. Native widget tests cover retained failed drafts, save-without-invites and explicit personalized greetings. The disposable production-profile TLS database/Redis smoke validates actual V90 migrations, calendar CRUD/isolation/conflicts and encrypted payload storage.

Live synthetic-account tests from the separate pending-acceptance runner still require explicit owner approval. Passing these calendar checks does not close independent security, physical device, full capacity or external-provider launch requirements.
