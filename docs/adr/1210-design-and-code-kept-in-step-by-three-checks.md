# ADR 1210: The design library and the code are kept in step by three checks

Status: accepted, 2026-12-09. Agreed with the owner that day; the stage is
[95](../stages/95-the-shared-parts-from-the-design-library.md). Builds on the design library
(`design/README.md`, U33 in [`docs/ui-rules.md`](../ui-rules.md)) and on
[ADR 1120](1120-declared-screen-patterns-and-bindings.md) (each declared pattern a shared part with
typed slots), and makes the rule in [`packages/ui/README.md`](../../packages/ui/README.md), "a part
in `packages/ui` and its component change together", a check.

## Context

Every screen is now drawn in FigCraft before it is built, from one library
(`design/library.figcraft`): 366 parts on 2026-12-09, web and phone. A reading by eye that day
found 107 that match their code, 14 that differ, 34 whose code sits in the app or a pack, and 113
with no code at all, among them the Tradies queue and schedule, the gym's builder, the charts, the
slice shell and most of the phone's rows.

FigCraft keeps a code link on 251 of the parts, 90 of them icons (its code connect: a source file,
an export, a template and, for some, which design value is which prop value), exported to
`design/figcraft.connect.json`. Nothing reads it: a link to an export that is gone, a variant the
code has no prop for, or a size the code draws 4 pixels smaller is found by the owner, on a screen,
after it is built. A part drawn twice, once in the design and once in code, drifts; reading by eye
does not keep up with 366 parts and 900 variants.

## Decision

1. **Every library part names its code part,** as `path#Export`, or is marked `design-only` with
   why (the phone's status bar and home indicator, which the system draws; a map's tiles; a page or
   story frame). The link is FigCraft's Code Connect (`codeConnect.set`: source, export, and a values
   map from design value to code value), kept in the library and exported to the repository as
   `design/figcraft.connect.json` and `design/figcraft.native.connect.json`. Until the design files
   are free to edit, the repository's files hold the links a part does not carry itself;
   `codeConnect.import` loads them into the library in the stage's last step. A library link and
   a repository link that disagree fail. Design-only parts are listed with why in
   `design/parts-checks.json`.
2. **A variant property is a prop.** Each variant property maps to the code part's prop of the same
   name (or the one `parts-checks.json` names) and each value, through the link's values map, to one of
   that prop's values, read
   from its TypeScript type (a union of literals); each value the prop takes must be drawn by a
   variant. The ways a variant reaches the code other than a prop are declared, not guessed: the
   frame's width (`breakpoint`), the part's words (`content`), a browser state (`state` hover
   and focus), other data, a prop of the part it sits in, the part it sits inside, or a method of
   the export (`toast.success`).
3. **Three checks prove code and design match:**
   - **Links** (`design/tools/parts-links.mjs`), exact, in `pnpm lint`: an unlinked part, a link
     to nothing, two links that disagree, a variant value with no prop value or a prop value with
     no variant, a general part whose code is in `apps/`, and a component `packages/ui` or
     `blocks/native-base` exports that no part links to.
   - **Styles** (`design/tools/parts-styles.mjs`), exact: each variant drawn in Chromium (a native
     part through react-native-web) with the props it maps to, and its fill, stroke, corners,
     padding, gap, fixed width and height and its font's family, size, weight and line height
     compared with the design's. A value the design binds to a variable is compared with that
     variable in `packages/ui`'s theme, by name; any other by value.
   - **Pictures** (`design/tools/parts-pictures.mjs`), within a tolerance: the code part
     photographed at 2x and compared with its variant by FigCraft's `inspect.compare`, which
     gives the share of the picture that changed and the layers that differ (position, colour,
     content); each failure's photograph is kept. It is run in the
     stage, and gates once both sides draw from one font file.
4. **What differs today is listed, and the list only shrinks.** `design/parts-known.json` holds
   each check's known problems; a check fails on a problem the list does not hold and on a listed
   one that is gone. The stage is done when the list is empty and deleted.

   *Amended 2026-12-10 (stage 95, step 9):* the list is empty and deleted, and the `--known`
   switch with it: each check now fails on anything it finds. A difference that is truly meant is
   recorded with its reason in `design/parts-checks.json` (a part's `intended`, for the styles
   and pictures checks only; a link is never intended), and the run counts it apart.
5. **Where a part lives:** a general part in `packages/ui` (web) or `blocks/native-base` (phone).
   A part only one pack uses may stay in that pack, and the link names it there. The app
   (`apps/app`) holds no part the library draws: its general parts move to `packages/ui`, and
   what reads the host stays in the app and passes data to them. A component `packages/ui` or
   `blocks/native-base` exports with no part of its own is listed in `parts-checks.json` as
   code-only, with why: it has no look of its own (a Radix root, trigger or portal), or it is drawn
   inside another part (`CardTitle` inside `Card`).

6. **Parts are generated from the design, in the house style** (amended 2026-12-09, for the
   owner). A generator reads FigCraft's `inspect.designContext` and `inspect.componentCode` and
   each part's Code Connect link and writes the part in `packages/ui`'s or `blocks/native-base`'s
   own style, between generated-region markers, with a `--check` that fails on drift. FigCraft's
   generated React is a draft, never committed as it comes; a part that draws rather than lays out
   (a chart, a map) is written by hand from it.

## Consequences

- A new library component is linked when it is drawn, and a new or changed shared part changes its
  component in the same PR, as before; now `pnpm lint` fails when one is missing.
- `pnpm lint` reads the library and runs the TypeScript compiler over the linked files: about 8
  seconds more, less once the app's parts have moved.
- A part whose variants need more than props to draw (a menu item inside its open menu, a picker
  with many options) has a preview of its own in `apps/screens/parts/`, which the styles and
  pictures checks use.
- Checks 2 and 3 need the install (Vite and Playwright's Chromium), and check 3 needs FigCraft, so
  both run on a Mac in the stage and are not in `pnpm lint`.
- The parts checks compare the default look (Composable OS, light). A brand's or dark's values are
  compared as variables, not drawn.

## Amended 2026-12-09: how the pictures are measured

The pictures check measures the change itself: the design's picture (FigCraft's `file.export` of
the variant's own box) and the photograph are differenced, the pixels over 24 of 255 kept, and the
result worn down by one pixel before it is counted; a variant fails over 5%. `inspect.compare`
still says whether the sizes match and names the layers. The reason is in stage 95's spec ("The
pictures"): both sides draw the same Inter, but a line of words sits a device pixel apart and
Chrome's ink is heavier, which no font file changes. The gate no longer waits on one font file.

## Amended 2026-12-23 (ADR 1770)

A new shared part needs no library component: it is listed as `codeOnly` in
`design/parts-checks.json` with the mock-up it was agreed in. The three checks still hold every
part that has a library component.

## Superseded 2026-12-23 (ADR 1830)

FigCraft is retired. The three checks and their records are gone. A shared part's variants are
listed in `design/parts.json`, for the accessibility check: [ADR 1830](1830-figcraft-is-retired-and-every-view-is-hand-owned.md).
