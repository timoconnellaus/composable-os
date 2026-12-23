# ADR 1770: A screen is built from the mock-up the owner agreed, with no FigCraft frame

Status: accepted, 2026-12-23 (the owner: "Yes stop using figcraft"). Amends U33 in
[`docs/ui-rules.md`](../ui-rules.md), [ADR 1220](1220-screens-generated-from-their-frames.md)
(screens generated from their frames) and
[ADR 1210](1210-design-and-code-kept-in-step-by-three-checks.md) (the parts checks) by dated notes.

## Context

Since 2026-12-08 a screen was drawn as a FigCraft frame before it was built, and since stage 96 a
screen's view was generated from that frame and `pnpm lint` failed when the two differed
(`design/tools/gen.mjs --check`). From stage 105 on, screens were designed as HTML mock-ups drawn
from the shared parts with no frame (`design/mockups.json`; the deviation note in
[stage 105](../stages/105-review-on-the-real-screen.md)).

The rules and the lint check still said FigCraft. A screen whose mock-up the owner had agreed
could not be changed: its view was a generated region, the region had to match a frame nobody was
drawing any more, and a new shared part needed a component in the FigCraft library. The gym's
phone app stopped on this on 2026-12-23.

## Decision

1. **The design a screen is built from is the mock-up the owner agreed** (a click-through or
   pictures, drawn from the shared parts in the real theme). No FigCraft frame is drawn for a new
   or changed screen.
2. **A new or changed view is written by hand from the shared parts** (`packages/ui`,
   `blocks/native-base`), to match the agreed mock-up. Its file says which mock-up it was agreed
   in. Every other screen rule stands: the shared primitives, the theme's tokens, the display
   helpers, the words files, the screen standards and the owner's review of the built screen.
3. **A view generated from a frame stays generated until its screen changes.** While it carries
   its `@generated` marker, `gen.mjs --check` still holds it to its frame. A PR that changes the
   screen takes the view over: it removes the markers from that file, removes the screen's entry
   in `design/frames.json`, and says so. A region is never edited with its marker left on.
4. **A new shared part needs no library component.** It is listed in
   `design/parts-checks.json` under `codeOnly`, with the mock-up it was agreed in. The parts
   checks still hold every part that has a library component; a change to one keeps them
   passing, and its library component is not redrawn.
5. **Nothing is deleted here.** The FigCraft files, the generator, the frames check and the
   parts checks stay, and every `pnpm lint` check stays. Retiring them is a later decision of
   the owner's.

## Consequences

- A hand-written view has no drift check against a design file. What holds it to the agreed
  design is the review: the PR shows the built screen beside the agreed mock-up, and the owner
  passes every screen.
- Generated views and hand-written ones live side by side for a while. A file is one or the
  other, told by its markers.
- The library falls behind the code for parts added from now on. That is accepted.

## Amended 2026-12-23 (ADR 1830)

The later decision points 3 to 5 waited for is taken. No view is generated, a new shared part is
listed nowhere but in the code, and the FigCraft files go: [ADR 1830](1830-figcraft-is-retired-and-every-view-is-hand-owned.md). Points 1 and 2 stand.
