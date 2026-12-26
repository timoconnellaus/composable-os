# ADR 0023: Extension contract

Status: accepted, 2026-11-04 (stage 3 interview).

## Decision
- An extension is one entry file whose default export is `defineExtension({ id, version, contractVersion, permissions, objects, fields, views, automations, tools })`. It may import other files in the extension.
- **Field types:** text, long text, number, currency, percent, date, datetime, boolean, single/multi select, relation (one or many, to core or extension objects), user, email, phone, url, and **formula**.
- **Formula fields** use a small, safe, typed expression language over the same record's fields. They are compiled to SQLite expressions in `crm_*` views, or to virtual generated columns, so they can be filtered and sorted. Cross-record rollups are deferred.
- **Extension tools** become operations named `x.<ext>.<tool>`, and therefore MCP tools.
- The host supports the current and previous `contractVersion`.
- Runtime extensions may **extend** shipped extensions' objects but cannot modify them. `eject` copies a shipped extension into the workspace and gives up upstream updates.

## Why
A single typed entry point is easy for a model to write and for the host to validate and diff. Compiling formulas to SQL keeps them queryable without running code per row.

## Note, 2026-11-04 (stage 3b build)
"Extend, don't modify" is enforced on the extension's id: a shipped extension cannot be written,
checked or proposed in place until it is ejected, while other extensions may add fields to its
objects, views over them and tools that write them within their permissions. See ADR 0041.

## Note, 2026-11-30 (U14, never show the machinery)
Two optional field settings say how a field reads to a person, without a new field type: storage,
validation, filters and the API value stay the type's.

- `format`: `timeOfDay` on a number field holding minutes after local midnight (shown as "12:38
  pm", edited with a time input), `weekday` on a number field holding 1 Monday to 7 Sunday (shown as
  the day's name), `order` on a text field holding an order's id (shown as a link to the order).
- `internal: true`: the host's own bookkeeping (a key, a hash, an id it chooses). The admin's
  generic record pages, lists, filters, forms and history never show it; operations, MCP clients
  and a pack's own blocks still read it. It cannot be `required`, since no form asks for it.

A formula field shows its value only, never its expression, and a document field its summary in
words with a link to the screen that edits its object, never its JSON (`docs/ui-rules.md`, U14).

## Note, 2026-11-30 (review of #569)
More display settings, under the same rule (storage, validation and filters stay the type's):

- `format: "timeOfDayEnd"`: an upper bound in minutes after midnight, where 1440 is the end of the
  day. It shows as "End of day" and is chosen with an explicit "End of day" box; 00:00 typed there
  means the end of the day. An editable one declares `min` of at least 1, so 0 (which no class
  starts before) is refused.
- `format: "record"` with `refersTo`: a text field holding the id of a record of one of those
  objects (a booking's membership or pass), shown by that record's name. A form shows it, never
  asks for it.
- `format: "reason"`: a reason code the host wrote (`no_uses_left`), shown in words.
- `snapshotOf: "<field>"`: a text field keeping a user's or a related record's name as it was then.
  The generic pages show it only in that field's place once the user or record is gone, never as
  a second row.

The CSV export writes a time as `HH:MM` (`24:00` for the end of the day) and a weekday by name,
and the import reads them back; the filter builder chooses them as a time or a day.

## Note, 2026-12-01: a value with a known set is picked, not typed

The owner, on staging: an event's time zone, its country for tax, its state and its postcode were
all text boxes. A value that has a known set, or a strict format, is now a type or a checked format
of the contract, so every form, the API, the import and the assistant's tools get the same rule.

- **A `country` field type**: the ISO 3166-1 alpha-2 code in capitals (`AU`), checked against the
  249 assigned codes (`COUNTRY_CODES`, `packages/core/src/fields/places.ts`) on every write. It
  reads as text in formulas and filters. The admin picks it by its name (the browser's
  `Intl.DisplayNames`); no names are kept in the host.
- **Formats `region` and `postcode` on a text field, with `countryField`** naming a `country`
  field of the same object (`cos ext check` refuses one without the other, a `countryField` that is
  not a country field, and either format on another type). Unlike the display formats above these
  are checked: when the field or its country is written, a region must be one of the country's
  ISO 3166-2 codes without the country (`NSW`, `ON`, `AUK`, `CA`) where the host keeps that
  country's list (Australia, Canada, New Zealand and the United States), and a postcode must fit
  the country's format where the host keeps one (about thirty countries: Australia's 4 digits,
  the United States' 5 or 5+4, Canada's and the United Kingdom's letters and digits). Elsewhere
  either is free text. The United Kingdom has no list: a UK address names no region and tax does
  not ask for one. What is wrong is said in words ("A postcode in Australia is 4 digits, like
  2000"), and the screen shows the same line before saving, from the same rule.
- **A name is read as its code, on write, in the host.** A caller (the API, an import, the
  assistant) that writes a country by its English name or a common short form ("Australia", "au",
  "USA", "UK") into a `country` field, or a region by its name or code in any case ("Otago", "New
  South Wales", "nsw", "Manawatu Whanganui") for a country whose list the host keeps, has it stored
  as the code (`countryCodeOf`, `regionCodeOf`); only what matches nothing is refused. A region typed
  before the lists is read the same way when its country is next written. Country names are the
  runtime's (`Intl.DisplayNames`), matched exactly after folding case, accents and punctuation, so
  "Austral" names nothing; the regions' names are kept in the host (about 1.5 KiB) for this.
- **A text field may become a `timezone` or a `country`** (`LOSSLESS_TYPE_CHANGES`): nothing is
  rewritten. A value written before stays and is shown; the screen asks for a proper one ("“New
  South Wales” was typed, not picked. Pick New South Wales from the list to keep it."), and it is
  checked once someone writes it or its country again. Another field still saves around it.
- **The business's country** (Settings → General, `country`, the `org_country` setting; set in the
  setup wizard too, suggested from the business's time zone): a `country` field left empty on a
  new record, with no default of its own, is the business's when one is set, as a `timezone` field
  is the business's zone (ADR 0460). The pickers list the business's zone and country first.
- **Core's own:** an organisation's address is checked the same way (`organisation.create` and
  `.update`), and a person's time zone must be one the runtime knows (`person.create`, `.update`).
- Ticketing's event (ADR 0479) now has `taxCountry` as a `country`, `taxRegion` as a `region` and
  `taxPostcode` as a `postcode` of it. `sellable.tax.place.country` may name a `country` field.

Codes, patterns and the regions' names are in the host (`packages/core/src/fields/places.ts`, the
one source the pickers read too); the country of each time zone (for finding a zone by its
country) is only in the shared parts (`@composable-os/ui/lib/places`), which the host and the
runner never import.

## Note, 2026-12-08 (COS-61): a time of day kept as text

A text field may declare `format: "timeOfDay"` too (other formats keep their types). It holds
`HH:MM`, as a `recurring` rule's `time` must (`packages/sdk/src/recurring.ts`), so a class series'
and a weekly duty's start time are picked with the time picker and read as a clock time ("6:00 am")
without changing what is stored: no migration, and the recurring behaviour is untouched. Unlike a
number's formats this one is checked: every write (record operations, the host's own, the CSV
import, seeds) refuses anything but `00:00` to `23:59` in two-digit `HH:MM` (`"24:00"`, `"6:00"`,
`"noon"` are refused with a field error). The export writes the stored `HH:MM`, and it sorts as text
in time order. Bookings' `series.time` and Rostering's weekly duty `time` declare it.

## Note, 2026-12-16 (stage 105): a field of type `file`

A pack's own object may have a field of type `file`: it holds one record file's id (ADR 0834,
amended the same day), set to the caller's own upload by a person's write or the pack's tool a
person called. It is never `many`, a title, indexed, restricted, given a default or written by a
customer. `agentReads: "testEnvironment"` lets an agent read its picture on a test environment
only (`file.read`). Feedback's comment `screenshot` is the first.

## Note, 2026-12-25 (stage 154): the `web` format

A `url` field people are sent to declares `format: "web"`. Like a text's `timeOfDay` it is checked on
every write: only an http or https address is taken. Bookings' online links declare it (ADR 2141).
