# Generic components: workbench and first fixes

Stock take: https://claude.ai/artifact/NWdtWHRDS4GDTeFGV8qXQn

## Decided
- Workbench is its own dev server, `apps/workbench`, built only for looking at components.
- Each component has a fingerprint: its file, the local files it imports, the theme tokens, its scenarios and its package versions.
- Approvals are committed in `approvals.json` (approved hash, by, date, note).
- `pnpm workbench check` lists stale and unapproved components. In CI it **warns**, it doesn't fail.
- The agent writes approvals, but only after the owner says it's approved, in any words ("yep", "approve them all").
- Scope: three layers. Web primitives (`packages/ui`, 37), native base (`blocks/native-base`, 8), and the app's generic parts (about 30).

- Layout: a grid, every width side by side. Wide parts are scaled down, with a click to open one frame at full size.
- Widths: 390, 768, 1280, and a narrow container inside a desktop page.
- Looks: light and dark; the app's look and the client template's look; a dark brand for native.
- One approval covers the whole component and all its scenarios.

- Stage 88: an agreed spec in `docs/stages/88-…`, then build sessions.
- Comments are built into the workbench and work like kim: pinned to an element (recording part, scenario, width and look), threads with replies, resolve and reopen, stored in files. `pnpm workbench wait` works like `kim wait`, and Claude Code hooks deliver new comments to the session.

- All three layers from the start, because a fix to a component shows up in every app part built on it. An app part's fingerprint includes the components it imports, so those parts go stale too. The first build includes the fake operations layer and a memory router with the app's context.

- Two records per component, both tied to its hash:
  - **Standards met.** A checklist recorded by the agent, with no approval needed. Any change resets it.
  - **Approved.** The owner has looked and it's right. The agent writes it only on the owner's word.
- Drift: when a change leaves every picture of every scenario, width and look pixel-identical to the approved ones, the component is approved automatically ("auto, no visual change").

- Fixes: all ten from the stock take are in scope.
  - touch targets
  - scrolling dialogs and sheets
  - button busy state
  - a failed load is never shown as empty
  - no raw ids, codes or error text
  - Field's required marker and linked error
  - tables and tabs at 390
  - native dark theme
  - the product's words instead of fixed English
  - a phone layout for lists

  Most of these become standards on the checklist, so each fix is locked in once it's met.
- New parts: all thirteen.
  - SectionHeader, DescriptionList, ConfirmDialog
  - Badge tones, ErrorState in ui, PageHeader for blocks
  - Collapsible, SearchInput, PersonAvatar, Progress
  - LineItems, FileDrop, Stat

  Each is added to the workbench and reviewed before screens move onto it.

- The overlap and little-used proposals are accepted:
  - delete scroll-area
  - keep label and empty for internal use only
  - SearchSelect and Picker replace the app's option pickers
  - DataTable for list pages
  - Item for list rows
  - one RecordLink
- The lint check is tightened as each fix lands.
- Comment files are committed (`apps/workbench/review/<part>.json`). Resolved threads are cleared when the part is approved.
- Hooks hold a session only while it has a review open (`pnpm workbench review start` / `review stop`).
- Standards: one checklist in the workbench, drawn from ui-rules and screen-standards. Each item is either measured in the browser or judged by the agent, and a part can mark an item "doesn't apply", with the reason. Items are tagged by category, so a primitive, a native part and an app part each get the rules for their kind. An app part also takes the screen-standards for the screen kinds it serves, for example a library part must handle no matches and a phone layout.

- Pictures: a pixel hash per picture is committed. The approved version is drawn from its commit (in a temporary worktree) when you want it side by side.
- Pictures are drawn in a pinned Playwright container, the same locally and in CI. The live workbench runs in your own browser.

- CI fails when a component that met a standard no longer does, and warns for standards not met yet. Visual approval warns only.
- Release gate: once stage 88 is done (every part reviewed and approved once), a release is refused while a component is unapproved or failing a standard. Until then the release lists what's outstanding.

## Decided by me (shout if wrong)
- Scenarios live in the workbench (`apps/workbench/scenarios/<part>.tsx`), not next to the component, so `packages/ui` stays what client apps copy.
- `apps/screens` keeps drawing blocks for the docs. Its `ui-*` previews will draw the workbench's default scenario, so there's one source.
- Native parts are drawn through react-native-web inside the same workbench.
- The clock and time zone are fixed, and `Math.random` is removed from drawn parts, so pictures are stable.


## Next
1. Stage 88 spec (`docs/stages/88-component-workbench.md`, block CT, ADR 1110) → build the workbench skeleton with fingerprints and approvals.
2. Scenarios for all three layers, with the fake operations layer and router.
3. Review round 1 → fixes.
