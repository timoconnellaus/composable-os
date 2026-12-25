# ADR 2071: A pack's screen may be on another pack's record

Status: accepted, 2026-12-25 (stage 147). Amends
[ADR 0660](0660-pack-screens-in-the-admin.md).

## Context

A record screen could only be on its own pack's objects, a person or an organisation. A coach
opens a class from the timetable and needs the class's levels beside who is on it. Levels is a
pack of its own, and Bookings must not know it exists.

## Decision

1. **`record.object` may be an object of a pack the screen names in `uses`** (ADR 1385). A screen
   is listed only where every pack in `uses` is installed, so it never points at a record that is
   not there. The contract check refuses any other pack's object.
2. **Screens on the same kind of record are shown together.** On a screen's own page
   (`/s/<pack>/<screen>?record=<id>`), the other record screens the account may open on that kind
   of record are links across the top, in the order `screens.mine` gives them. They stand where the
   place's tabs were, never under them, and the page is in the place that holds any one of them, so
   the menu keeps Classes marked while a class's levels are open. A record page shows
   them as its tabs, as before. An account with no record pages (a coach) needs this to reach the
   second one.
3. **Nothing is opened by it.** Each screen is still gated by its own pack's tools, and each tool
   decides what it answers.

## Consequences

- Any pack can add a view to a class, a job or an order without the owning pack changing.
- The timetable's side sheet on a desk shows Bookings' own list only. The class's page has both.
