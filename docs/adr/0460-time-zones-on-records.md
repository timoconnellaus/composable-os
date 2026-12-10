# ADR 0460: A record's own time zone, and date triggers counted in it

Status: accepted, 2026-11-21 (stage 27 follow-up, from the first client's build). Builds on ADRs
[0023](0023-extension-contract.md) (the extension contract and its field types), [0130](0130-automation-runtime.md)
(date-relative triggers) and [0167](0167-first-run-setup-wizard.md) (the
organisation's time zone).

## Context
The first event the gym sells may be held in another country: a camp in Thailand sold by a gym in
New South Wales. A datetime field holds an instant (UTC) and nothing says where the event's clock
is, so a client showed its times in the site's own zone, and the date-relative triggers counted
days in the automation zone against the UTC date of the stored value. A camp starting at 06:30 on
2 March in Bangkok is 23:30 UTC on 1 March: its "day before" reminder fired on 28 February, a day
early, and "the day after it ends" could be a day off the other way.

## Decision
- **A `timezone` field type** (SDK `FIELD_TYPES`, the host's field-type registry): text, but only
  an IANA name the runtime knows (`Intl.supportedValuesOf("timeZone")`, or `UTC`), refused
  otherwise on every write, the import and seeds. It reads as text in formulas and filters.
- **Its default is the deployment's zone.** A `timezone` field left empty on a new record, with
  no default of its own, gets the organisation's zone (Settings → General, `timezone`, stage 8) in
  `record.create`, so an event created in Sydney is in Sydney until someone says otherwise.
- **A date-relative trigger may name a `zoneField`** (a `timezone` field of its object, checked by
  the automation check). Its days are then counted in each record's own zone: a record matches
  when its date field, as a day in its zone, is that zone's today minus `offsetDays`. Such
  triggers are scanned once an hour (`runZonedDateRelative`, from five past the hour UTC, marked
  per hour in `core_automation_counters`), so a record is matched in the first hour of its own
  local day; the idempotency key is the record and that local day, so each matches once a day.
  The rows read are those within two days of the target in UTC; the local day is worked out per
  row. A trigger without `zoneField` is unchanged (once a day, in the automation zone).
- **Ticketing:** an event has a required `timezone`, which the public and holders read; the tools
  (`eventsOnSale`, `myTickets`) return it as `timeZone` beside the start and end; the emails write
  the start in the event's zone and name the zone; the reminder (the day before) and "event ended"
  (the day after) triggers name `zoneField: "timezone"`. The hooks' `eventTime` formats in the
  event's zone and says the zone (`(Bangkok time)`) when the viewer's zone shows another time;
  `eventDay` is the event's local day.

## Why
- An instant plus the zone it belongs to is the least that says both "when" and "which day there";
  a field type, rather than a pack's text field, makes the zone checked and lets the platform's
  triggers rely on it.
- Hourly scans for zoned triggers are the least that fires on the record's own day everywhere;
  a once-a-day scan in one zone cannot, for zones a day apart.

## Proof
`apps/runner/test/ticketing.test.ts`, "an event's own time zone": with the deployment in
`Australia/Sydney`, an event created without a zone is in `Australia/Sydney`; a made-up zone is
refused; a camp in `Asia/Bangkok` starting 23:30 UTC on 1 March is shown as 2 March, 06:30, Bangkok
time, to a viewer in Sydney, and its emails say so; its reminder is due at 01:00 Bangkok time on 1
March and not on 28 February or 2 March; the real "event ended" automation leaves it on sale at
23:30 on 5 March Bangkok time and ends it at 00:30 on 6 March. `packages/sdk/test/automation.test.ts`:
a `zoneField` that is not a timezone field is refused.

## Consequences
- **Records that already exist get the deployment's zone.** When the reconciler adds a
  `timezone` field (with no default of its own) to an object that has records, it fills the new
  column with the deployment's zone in the same batch (`UPDATE … SET <zone> = <org_timezone, or
  UTC> WHERE <zone> IS NULL`), as `record.create` does for a new record. So Ticketing's required
  zone is never empty on an event that existed before it. A required field is checked when it is
  set, not on every save, so even a record left with none (written past the record code) takes an
  unrelated edit; clearing it, or setting a name that is not a zone, is refused. Should a row still
  have none, the tools return `timeZone: null`, the hooks fall back to the viewer's zone and the
  zoned triggers to the automation zone. Test: `packages/core/test/customer-via.test.ts`, "a time
  zone added to records that already exist" (without the reconciler's fill it fails).
- Zoned triggers read their candidate rows once an hour instead of once a day.
- The admin edits a zone as text (the field's validation names the format); a picker is for later.

## Amended 2026-11-26: a located record's zone is its location's

Stage 64 step 2 (ADR [0911](0911-located-and-agree-and-the-located-zone-default.md)): on an object
that declares `located`, an empty `timezone` takes the zone of the record's location instead of the
organisation's, in `record.create`, in a series' rule (`recurring`) and in the reconciler's fill of
a zone added to records that exist. What is not located keeps the organisation's zone, as above.

## Amended 2026-12-01: picked, not typed

The last consequence above ("the admin edits a zone as text") no longer holds. A `timezone` field
is picked in the admin from the runtime's list of zones (`TimeZonePicker` in `packages/ui`),
searched by its city or its country, each zone shown with its country and its offset now, the
business's zone first; an empty one says what it means ("Same as the business: Australia/Sydney").
The same picker sets a person's zone, the organisation's in the setup wizard and the automation
zone. A text field may become a `timezone` field without losing its values (ADR 0023, note of
2026-12-01).

## Amended 2026-12-08: the record form and page are in the record's zone (COS-59)

The generic record form (the New dialog and a record's Edit) read and wrote a datetime on the
device's clock, and the record page showed it there: 06:30 typed for a camp in Bangkok, by someone
in Los Angeles, was 06:30 in Los Angeles. Now a datetime is entered and shown in the record's zone:

- **Which zone.** An object with exactly one `timezone` field: its datetimes are in it. With none:
  the business's zone (Settings → General). With two or more: the business's, unless the datetime
  names its own with the field option `zoneField`, checked like a trigger's (`cos ext check`
  refuses one that is not a `timezone` field of the same object, or on a field that is not a
  datetime). An empty zone is the location's for a located record (ADR 0911), else the
  business's, as `record.create` fills it; `schema.objects` gives each object's `located` path for
  this. The device's zone is never used.
- **Changing the zone keeps the clock time**, on a new record and on a saved one: 06:30 in Bangkok
  moved to Perth is 06:30 in Perth, and saving moves the stored moment.
- **The zone is said only when it differs** from the business's: a quiet line under the input,
  "Bangkok time" (the place the time zone picker shows), and the same words beside the time on the
  record page, "2 Mar 2027, 6:30 am (Bangkok time)". The owner chose this (mockup A) over saying
  nothing: here the zone is the point, and most forms, in the business's zone, are unchanged.
- The wall-clock helpers (`clockIn`, `momentAt`) do the arithmetic, so daylight saving is right on
  both sides of a change of clocks.
- Ticketing's New event form asks for the zone, before the times.
- Out of scope: lists and tables, packs' own time inputs and customer screens, which keep theirs.

Proof: `apps/app/test-node/record-zone.test.ts` (the agreed examples with the device in Los Angeles,
Sydney and UTC), `packages/sdk/test/field-display.test.ts` (a datetime's zone field),
`packages/core/test/located.test.ts` ("what the record form reads") and
`apps/app/e2e/record-zone.spec.ts` (an event in Bangkok, moved to Perth and back, from a browser
in Los Angeles).
