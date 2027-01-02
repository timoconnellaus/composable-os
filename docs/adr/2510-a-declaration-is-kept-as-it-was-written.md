# ADR 2510: A declaration is kept as it was written

Status: accepted, 2027-01-02 (stage 191). Builds on [ADR 0023](0023-extension-contract.md).

## Context

A pack with a part that turns on beside another pack is built again from what was stored when it was
installed. `core_extensions.declared` is `jsonb`, and `jsonb` puts an object's keys in its own order, the
shortest first. So the forms, lists and menus of those packs came out in that order: a coach's form asked
for a short bio before a name.

## Decision

1. `core_extensions.declared_as_written` keeps the same declaration as `json`, which leaves the text alone
   (migration 2710). A pack is built again from it where it is there, and from `declared` where it isn't.
2. `declared` stays, for an older release to read. Nothing searches inside the new column.

## Consequences

A host that upgrades has the right order for a pack the next time that pack is installed or updated.
