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
3. **The design files and what only they need are deleted:** the FigCraft files, their code links,
   the frames list, the parts records, the token exports and the tools that read them. The pictures
   the owner agreed stay in `design/apps`, as records, with each product's sample story, options
   and guesses.
4. **What the design files protected and is still wanted stays,** and reads no design file:
   - the tokens (`design/tokens`), and the check that the phone's brands match them
     (`design/tools/native-brands.mjs`);
   - every designed screen drawn from the code into mock-ups (`design/tools/mockups.mjs`), from
     the list in `design/mockups.json`;
   - axe-core over every shared part's variants (`design/tools/parts-a11y.mjs`), from the
     list in `design/parts.json`;
   - the checks that already read code: element ids (`scripts/check-test-ids.mjs`), shared parts
     (`scripts/check-shared-parts.mjs`), dates and money (`scripts/check-display.mjs`) and page
     widths (`scripts/check-page-widths.mjs`);
   - a new one, `scripts/check-design-lists.mjs`: every entry of the two lists names a view, a state
     and a part that exist.
5. **A new shared part needs no design record.** Its file says which mock-up it was agreed in, and
   its variants are added to `design/parts.json` so the accessibility check reads them.

## Consequences

- Nothing compares a screen with a design file. The review does: the pull request shows the built
  screen beside the agreed mock-up, and the owner passes every screen (ADR 1770).
- Nothing checks the sample story either: that a mock-up shows its product's people, places, times
  and numbers (U13) is for the review.
- These checks read the design files and went with them, so they are for the review too: contrast on
  a whole screen (axe-core reads single parts), phone targets of 44 by 44, text that is cut off or
  runs over its box, a dark drawing for each staff area, the wording of a design, and the equal
  cards and group counts of U50 and U51.
- Nothing checks that a new shared part is added to `design/parts.json`.
- Older ADRs, stage specs and research notes still say FigCraft. They are records of their time and
  stay as written, with a dated note where this decision replaces them.
- The deleted files stay in the git history.

## Note (2026-12-24): three of the checks are back

The owner asked for simple versions of three checks that went with the design files: contrast on a
whole screen in light and dark, controls too small to press on a phone, and text that is cut off or
runs out of its box. `design/tools/screens-check.mjs` reads them off every screen in
`design/mockups.json` as the code draws it, contrast with axe-core. Nothing reads a design file.

- The faults there were on that day, and the shared parts' axe findings, are in
  `design/known-faults.json`. A new one fails, and the list only shrinks. No screen was changed.
- CI's Screens job runs both ([ADR 1170](1170-a-quick-check-on-pull-requests-the-full-suite-nightly.md),
  note of the same day).
- Still for the review: the wording and sample story of a design, a dark drawing for each staff area,
  the equal cards and group counts of U50 and U51, and what `design/README.md` (Checking the screens)
  says these checks cannot see.
