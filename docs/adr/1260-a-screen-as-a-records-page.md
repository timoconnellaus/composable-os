# ADR 1260: A pack's screen can be the page of an object's records

Status: accepted, 2026-12-12.

## Context

A coach opened a program in four steps. Programs listed `programs.program` as a generic table. A
row opened the generic record page, which showed the layout as a field with an "Open in Program
builder" link. That link went to the builder's own list (`/s/programs/builder`), where the coach
chose the program a second time. Search results, an assignment's relation and a session's link all
ended on the same generic page.

The cause is in the platform, not the pack. A screen could be a tab on a record page
(`ScreenSpec.record`, ADR 0708) or a page in the menu, but nothing let a screen say "I am where a
record of this object is opened". `recordHref` sends every extension record to `/x/<object>/<id>`,
and the generic page only knew that some screen writes the object (`useEditingScreen`), so it could
link to that screen's front door and no further.

## Decision

1. **`ScreenSpec.page: { object }`.** A screen may declare that it is the page of one object's
   records. The object is one the screen `writes`, so the page a person lands on is the one they
   change the record in. An object has at most one such screen, and a record screen (`record`) is
   never one. `cos ext check` refuses a manifest that breaks either rule (`screenIssues`).
2. **`screens.mine` returns it** (`page: { object } | null`), for the screens the person may open.
3. **The admin's record route follows it.** `/x/<object>/<id>` opens the screen on the record
   (`/s/<pack>/<screen>?record=<id>`, the screen's `recordId` prop) when `screens.mine` lists a
   built screen with `page.object` equal to the object. Every link to a record goes through
   `recordHref`, so search, relations, Today's items and the assistant's cards all land in the
   screen. Nothing else changes: a person who may not open the screen (a viewer, who cannot write
   the object) still gets the generic record page, read-only as before.
4. **The gate fingerprint includes `page` only when it is set,** so a pack that declares none keeps
   its fingerprint and its screens stay listed on a host that has not been redeployed.

Programs declares it on the builder (`page: { object: "programs.program" }`), and the Gym product
puts the builder first in Programs in place of the generic list.

## Consequences

- One click from the list or from any link to the editor.
- What the generic page offered and the screen does not must be in the screen. The builder gained
  "Move to Trash" (the host's `record.delete`) in its more menu for that reason; a program's
  versions were already there.
- The generic list of the object (`/x/<object>`) still exists by its address. A product that wants
  the screen as the door leaves the list out of its menu, as Gym does.
- A screen that is an object's page must open on `?record=<id>` for any record the person may
  read. The block decides what a record it cannot change shows.
