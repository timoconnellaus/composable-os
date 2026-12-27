# ADR 2031: A pack's own settings in a customer's call

Status: accepted, 2026-12-25 (stage 143). Builds on ADRs
[0058](0058-record-tabs-panels-and-extension-settings.md), [0402](0402-staff-and-customers.md) and
[0414](0414-pack-tools-run-as-the-customer.md).

## Context

A pack's tool called by a customer reaches `my.*` and a few more operations. Its pack's settings were
staff's to read (`extensionSettings.list`), so a tool could not follow one: whether members may make
their own workouts, or the weekly goal they begin with. The host's behaviours read settings
themselves, but these two are the pack's own rules and no behaviour's.

## Decision

`extensionSettings.mine` answers the calling pack's own settings, with their defaults. It is open to
`staff` and `customer`, and only from inside a tool (`toolOnly`): the host names the pack from the run,
never from the input, so there is no way to ask for another pack's. What a customer hears of a setting
is what the pack's reviewed tool answers.

A setting's value is never a secret (secrets are environment only), so no setting is marked as readable.

*Note, 2026-12-26 (stage 172):* a coach's tool call reads its own pack's settings the same way. A
second operation only a tool may call sits beside it, `record.adultMayKeep`
([ADR 2320](2320-a-private-record-their-coach-may-write.md)).

## Amended 2026-12-26 (stage 186, ADR 2462): a visitor's call too

`extensionSettings.mine` is open to `public` as well: anybody may open a coach's page on the website, and
the tool that answers it asks whether the business shows such pages. The rest stands. It runs only inside
a tool, the host names the pack, and a visitor hears what the tool answers.
