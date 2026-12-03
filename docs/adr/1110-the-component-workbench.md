# ADR 1110: The component workbench

Status: accepted, 2026-12-03 (proposed 2026-12-02). The owner's decisions come from his interview of 2026-12-02
(`.kim/plans/2026-12-02-generic-components-workbench-and-first-fixes.md`), after a stock take of
every shared part. The technical decisions are stage 88's ([spec](../stages/88-component-workbench.md)).
Builds on `docs/ui-rules.md`, `docs/screen-standards.md`, ADR [0424](0424-blocks-as-built.md)
(the blocks' base layer) and ADR [0930](0930-the-docs-site-generated-from-the-code.md) (the docs
pictures, whose fake client and fingerprint the workbench reuses).

## Context

Screens are built from shared parts in three layers: the web primitives (`packages/ui`, which the
blocks' base layer copies), the native base (`blocks/native-base`) and the app's generic parts
(`apps/app/src/components`: DataTable, the views, the field widgets, the record page). Generic
screens look and behave like their parts. The stock take found the parts carry desktop defaults
(36px buttons, 16px checkboxes, dialogs that do not scroll, tables that do not wrap), draw a failed
load as an empty list, show ids and raw errors, have no dark theme on native, and are drawn only
once, at one width, in light, for the docs. Nothing records whether a part has been looked at, or
notices when a change alters how it looks.

## Decision

1. **A workbench,** `apps/workbench`, its own dev server, draws every shared part of all three
   layers in every scenario that can go wrong, in a grid of widths (390, 768, 1280 and a narrow
   container), light and dark, in the app's look and the client template's (native: a light and a
   dark brand), with a fixed clock so a drawing never changes on its own.
2. **Two records per part, both tied to a fingerprint** of everything the part is drawn from (its
   file, what it imports, the theme, its scenarios, its packages' versions), one file per part:
   - **Standards met:** one checklist drawn from the UI rules and screen standards, by category
     (primitive, native, app part, and an app part's screen kinds). Measured items are measured in
     the browser on every frame; judged items are recorded by the agent. No approval is needed;
     any change resets it.
   - **Approved:** the owner has looked and it is right, for the whole part. The agent writes it
     only on the owner's word, in any words.
3. **Drift approves what did not change.** Pictures are drawn in a pinned Playwright container,
   the same locally and in CI, and a pixel hash per picture is kept with the approval. A change
   that leaves every picture identical is approved automatically. The approved version is drawn
   from its commit when it is wanted side by side; pictures are not stored.
4. **CI warns** for parts that are stale, unapproved, or short of a standard not yet met, and
   **fails** when a part no longer meets a standard it met, or when a record's pixel hashes do not
   match what CI draws.
5. **The release gate:** once stage 88 is done, a release is refused while any part is unapproved,
   stale or failing. Until then a release lists what is outstanding.
6. **Comments live in the workbench and work like kim's:** pinned to an element of a frame,
   threads that resolve and reopen, one committed file per part, a `wait` command, and Claude Code
   hooks that deliver new comments and hold a session only while it has a review open.

## Considered and rejected

- **Storybook.** It would need its own copy of the fakes and the router, and it has no notion of
  standards, approvals or drift. The workbench is a small Vite app over the fakes `apps/screens`
  already has.
- **Reviewing through kim on a local page.** It works, but comments would live outside the repo
  and would not carry the part, scenario, width and look. The owner chose comments in the
  workbench.
- **Committing every picture.** About 75 parts × their scenarios × 4 widths × 4 looks is thousands
  of PNGs, rewritten by every theme change. Hashes say whether anything changed; the approved commit
  can always be drawn again.
- **Failing CI on any unmet standard.** Almost no part meets every standard today, so every PR
  would fail until all were fixed. Failing on regression locks in each fix as it lands.
- **One `approvals.json`.** Every PR touching a part would edit the same file (CONTRIBUTING,
  Working in parallel). One record file per part.

## Consequences

- A change to a primitive marks every part built on it stale, so its effect is seen everywhere at
  once; most such changes are approved by drift.
- Upgrading the pinned container or a font changes every pixel and is reviewed as a change of its
  own.
- An agent may record standards freely but may not approve; approvals name the owner's words in the
  commit.
- Releases depend on the parts being right once the gate is on.
