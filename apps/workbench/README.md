# Workbench

Every shared part (the web primitives in `packages/ui`, the native base in `blocks/native-base`,
and the app's generic parts in `apps/app/src/components`) drawn in every scenario that can go
wrong, at 320, 390, 768 and 1280 pixels, light and dark, with comments pinned to what is drawn
(stage 88, `docs/stages/88-component-workbench.md`).

```sh
pnpm workbench start          # the dev server, in the background; prints its url
pnpm workbench review start   # and a review: the owner's comments reach the agent's session
pnpm workbench verify         # draw every scenario headless; report what failed to draw
pnpm workbench status         # approved, stale or unapproved, by fingerprint
pnpm workbench help
```

## Writing scenarios

One file per part: `scenarios/<layer>/<file>.tsx` (`ui`, `native` or `app`), its default export a
`definePart({ name, source, category, scenarios })` (`src/define.ts`). A scenario is a state worth
seeing, never a width or a theme (every scenario is drawn at every width and in every look):
empty, one, many, long text, invalid, disabled, busy, loading, failed, a dialog open.

- Draw open what opens: a dialog, sheet, menu or popover with `open` / `defaultOpen`, and give the
  scenario a `height` (it draws over the page, so the frame can't measure it).
- App parts call operations through `#/server/call-operation`, which the workbench answers from the
  scenario's `answers` (by operation name: a value, a function of the input, `pending()` for a load
  that never finishes, or `new OperationError(code, message)` for a failure;
  `src/fake/call-operation.ts`). An operation not answered fails as the server would.
- App parts get the `/_app` route context of a signed-in admin (`src/frame/context.ts`) and a memory
  router at the scenario's `path`.
- The clock is fixed at Monday 2 March 2026, 09:30.
- Native parts are drawn by react-native-web in a phone-height frame (`height`, default 640) on a
  light and a dark brand (`src/fake/brand.ts`).

## Records

`records/<layer>/<file>.json` holds a part's approval: the fingerprint (`server/store.mjs`: the
scenario file and every file of ours it imports, transitively, with the looks' CSS) the owner
approved, when, and what the owner said. An agent writes one with
`pnpm workbench approve <part> --words "…"` only when the owner has said so. A part whose
fingerprint has moved on since is stale.

## Comments

`review/<layer>/<file>.json` holds the threads. States: open → seen (the agent has it) → fixed (the
agent says done) → closed (the owner agrees), or reopened. The hooks in `.claude/settings.json`
hand a session with the review open the owner's new comments as they arrive, and keep it waiting
for more when it ends its turn, as kim's do.
