# ADR 0010: Dashboards: view specs and read-only SQL

Status: accepted, 2026-11-04 (stage 0 architecture interview).

## Decision
- Dashboards and views are **view specs** rendered by our shadcn/chart components. Extensions never ship UI.
- Widgets query with **read-only SQL** over generated `crm.*` views. The host enforces:
  - a SQL parser allowlist: a single `SELECT` / `WITH`, with no PRAGMA, ATTACH or writes
  - bound params for filters
  - row and time limits
- On schema changes, saved queries are re-validated and broken widgets are flagged.
- Computed widgets are extension code returning data. A sandboxed HTML widget may come later.

## Consequences
- D1 has no read-only users, so the parser and the views are the boundary. They need thorough tests.
- `crm.*` views are also where record-level permission filters will go.

## Amendment, 2026-11-24 (stage 47, ADR 0660)
Dashboards stay specs. A shipped pack's staff screens are its blocks, built into the admin, not
specs (a runtime extension still ships none): [ADR 0660](0660-pack-screens-in-the-admin.md).

## Amendment, 2026-11-24 (stage 60 step 2, [ADR 0870](0870-todays-items-and-the-today-items-declaration.md))
A shipped pack may also declare **Today items** (`todayItems`): read-only SQL under the same
guards, checked by the host at install, each returning one `value` (and rows returning only the
columns they declare). They are not widgets: no spec, no chart, a gate of the pack's own tools. A
runtime extension declares none.

## Amended 2026-12-10 (stage 67, ADR 1101): Postgres, not D1

Postgres has read-only users, and the host uses one: query SQL runs as a role made for each client
schema that may read only its `rec_*` views, in a `READ ONLY` transaction with a statement timeout
(`@composable-os/db/query-sql`, stage 67 step 8). The validator and the views are now the first
fence, not the only one.
