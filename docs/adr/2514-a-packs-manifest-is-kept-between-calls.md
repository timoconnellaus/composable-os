# ADR 2514: A pack's manifest is kept between calls

Status: accepted, 2027-01-02 (stage 191). Builds on [ADR 0023](0023-extension-contract.md) and
[ADR 1400](1400-a-products-own-words.md).

## Context

Every call of a pack's tool needs the pack's manifest, and so does every call that one makes in turn. A
large pack's is about a megabyte of `jsonb`. The gym's timetable read it some forty times to draw one day,
and spent most of its time there.

## Decision

1. **A manifest is kept in the process, by the row it was read from** (`extensions/installed.ts`). Each read
   asks Postgres for the row's address and writer (`ctid`, `xmin`) and nothing else. Any write changes them,
   so an upgrade, a changed word or a rolled back install is never answered with another's manifest.
2. **Each client keeps its own** (`clientState`), one for each extension: the newest. A removed extension's goes
   the next time it is asked for.
3. **It is frozen.** Whoever reads one shares it, so nobody may change it.
4. **The same goes for a manifest in the product's words:** it is worded once for a glossary.

There is no time limit and nothing to clear: the question is asked on every read, and it is a small one.

## Consequences

A day of the gym's timetable went from 1.1 to 0.4 seconds on the machine it was measured on. Code that used
to change a manifest it had read now throws, and copies it first.
