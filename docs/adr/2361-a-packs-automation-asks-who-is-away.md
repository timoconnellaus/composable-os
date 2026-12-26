# ADR 2361: A pack's automation asks who is away

Status: accepted, 2026-12-26 (stage 176). Builds on
[ADR 0889](0889-a-pack-role-limited-to-the-people-its-holder-looks-after.md) and the leave of
`packages/core/src/operations/staffing-leave.ts`.

## Context

A week does not count as missed while the client's coach is on leave. Leave belongs to the host and is
read by the person themselves and whoever approves it. A pack's automation could read neither the leave
nor the coach's name.

## Decision

`staffing.now` takes staff accounts, up to 200, and a moment. It answers each one's name and whether they
are on leave then. It never says the kind of leave, its note or its dates. Only an automation of a pack
that ships with the platform may call it: no person, assistant, MCP client or pack an organisation wrote
itself.

It counts approved leave. A day someone says they can't work is not leave, and still counts.

## Considered

- **Writing leave on the pack's own record.** It would be a copy of why somebody is away, and out of date
  when the leave changes.
- **Opening the leave list to automations.** It says far more than "away".

## Consequences

- Anything else that waits for a person (a review, an approval) can ask the same question.
