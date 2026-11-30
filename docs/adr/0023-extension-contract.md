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
