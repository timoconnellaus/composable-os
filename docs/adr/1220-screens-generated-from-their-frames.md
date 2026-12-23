# ADR 1220: Screens are generated from their frames and checked against them

Status: accepted, 2026-12-10. The stage is [96](../stages/96-the-screens-from-the-designs.md); the
owner asked for every designed screen to be built (2026-12-09). Builds on
[ADR 1210](1210-design-and-code-kept-in-step-by-three-checks.md) (the parts and the three checks),
[ADR 1120](1120-declared-screen-patterns-and-bindings.md) (patterns and bindings) and U33 in
[`docs/ui-rules.md`](../ui-rules.md) (a screen is built from a frame the owner agreed).

## Context

Stage 95 gave every library part its code part, checked by links, styles and pictures, and a
generator that writes a part or a screen from a FigCraft frame. The two product files hold
593 chosen frames, which draw 49 screens in their states (a sheet open, a refusal, an undo,
empty, dark, phone). Built by hand, a screen drifts from its frame the way the parts did; generated
as the frame draws it, it shows the design's sample rows as fixed words and its shell as part of the
page, and it cannot be wired to data.

## Decision

1. **A screen is generated from its frame and kept in step.** Its view is a generated region in its
   block (`design/tools/gen.mjs`), never edited by hand; `gen.mjs --check` fails when it differs from
   its frame. What a frame cannot say (the pack's hooks, the operations, presses, state) is hand code
   outside the region, in the same file.
2. **The block is the frame's page.** A staff screen is generated from what its shell's `page` slot
   holds, a phone screen from what its app's shell holds for the tab; the shell is the app's.
3. **Data is named in the design by the operation's field.** A text layer showing data is named
   `{field}`, the key of the operation's row; a list of one part's instances is one row mapped over an
   array. A build session names its screens' data layers and records them in the product's
   `keys.json`; it changes nothing else in a design file and never the library.
4. **A frame is a state of its screen, and each frame is checked.** The block is drawn in the frame's
   state, width and theme and compared with the frame's page by the parts pictures check's measure;
   it passes at 5% or less. A frame that cannot match for a stated reason is listed with why.
5. **A screen whose operations do not exist waits, drawn.** It is generated with fixture data into
   `apps/screens/waiting/`, checked the same way, and moves into its pack with the stage that builds
   its operations. A screen stage never adds an operation.

## Consequences

- The design is the source of a screen's markup: a change to what a screen shows is made in its frame
  and regenerated, as for a part.
- Product files are edited by build sessions only through `keys.json` names, which merge as text; the
  binary file is rebuilt from it (`design/tools/keys.mjs`).
- Until stage 94's words files exist, screens are generated with `--literal` and regenerated with
  keys after.
- The slices' frame (stage 86 step 1) is checked once against the shells' frames, not per screen.

## Amended 2026-12-23 (ADR 1770)

The owner took FigCraft out of the flow. Decision 1 now holds only for a view that still carries
its `@generated` markers: a PR that changes the screen removes them and writes the view by hand
from the shared parts, to match the mock-up the owner agreed, and removes the screen from
`design/frames.json`. Decisions 3 to 5 apply to no new screen.

## Superseded 2026-12-23 (ADR 1830)

The generator is deleted, no file carries `@generated` markers, and every view is edited by hand:
[ADR 1830](1830-figcraft-is-retired-and-every-view-is-hand-owned.md).
