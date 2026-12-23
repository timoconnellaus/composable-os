# ADR 1830: FigCraft is retired, and every view is hand-owned code

Status: accepted, 2026-12-23 (the owner, asked to clear out what was left of FigCraft: "ok start
all five"). Finishes [ADR 1770](1770-a-screen-is-built-from-the-mock-up-the-owner-agreed.md), whose
points 3 to 5 kept the generated views, the design files and their checks until this decision.
Supersedes [ADR 1220](1220-screens-generated-from-their-frames.md) and
[ADR 1210](1210-design-and-code-kept-in-step-by-three-checks.md).

## Context

ADR 1770 took FigCraft out of the way a screen is designed and deleted nothing. About 300 files
still carried `@generated` markers, and `pnpm lint` failed when one differed from a frame nobody
draws any more. An agent changing a screen had to learn the generator to be allowed to edit it, and
an agent adding a shared part had to list it in the design library's records.

## Decision

1. **Every view is ordinary code.** The markers are gone, and a view that was generated is edited
   by hand like any other file. Nothing about what the screens look like or do changed.
2. **The generator is deleted,** with its command, its tests and its proof page. `pnpm lint` no
   longer reads a design file.
3. **The design files and what only they need go next,** in pull requests of their own: the
   FigCraft files and their exported pictures, the frames list, the parts records and the tools
   that read them.
4. **What the design files protected and is still wanted stays,** and a tool below that
   still reads a design file is moved off it before the files go:
   - the tokens (`design/tokens`), and the check that the phone's brands match them
     (`design/tools/native-brands.mjs`);
   - every designed screen drawn from the code into mock-ups (`design/tools/mockups.mjs`);
   - axe-core over every shared part's variants (`design/tools/parts-a11y.mjs`);
   - the checks that already read code: element ids (`scripts/check-test-ids.mjs`), shared parts
     (`scripts/check-shared-parts.mjs`), dates and money (`scripts/check-display.mjs`) and page
     widths (`scripts/check-page-widths.mjs`).
5. **A new shared part is listed nowhere but in the code.** Its file says which mock-up it was
   agreed in.

## Consequences

- Nothing compares a screen with a design file. The review does: the pull request shows the built
  screen beside the agreed mock-up, and the owner passes every screen (ADR 1770).
- Older ADRs, stage specs and research notes still say FigCraft. They are records of their time and
  stay as written, with a dated note where this decision replaces them.
- The deleted files stay in the git history.
