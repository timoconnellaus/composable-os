# ADR 2073: A set-up list opens the screen made for it

Status: accepted, 2026-12-25 (stage 147). Adds to
[ADR 1260](1260-a-screen-as-a-records-page.md) and
[ADR 1000](1000-places-and-presets-how-a-business-sees-the-admin.md).

## Context

Settings → Your business lists set-up lists (class types, rooms), and each opens the generic list
of its records. A set of levels is set up on a screen of its own, where one page holds the levels,
their skills and what each takes. ADR 1260 already lets a pack say that a screen is the page of an
object's records, but the way in from Settings still led to the generic list.

## Decision

A set-up list whose object has a screen as its page (`screens.<name>.page`) opens that screen from
Settings, for whoever may open it. Anyone else gets the generic list. The screen opened with no
record shows the list and the way to add one.

## Consequences

- No product file changes: the menu still names the list (`levels.set`).
- No other set-up list has such a screen today, so nothing else moves.
