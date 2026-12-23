# design/

The screens of every app, drawn in [FigCraft](https://storyteller.ai) before they are built
(the owner, 2026-12-08; the plan is `.kim/plans/2026-12-07-design-up-front-in-figcraft.md`).
A frame the owner has agreed is the design its screen must match (U33 in
[`docs/ui-rules.md`](../docs/ui-rules.md), ADR 1120).

**Since 2026-12-23 (the owner, ADR 1770) no new frame is drawn.** A new or changed screen is built
from the mock-up the owner agreed, its view written by hand from the shared parts. What is here
stays as the record of the screens drawn before, and still holds the views generated from it:

- A view that carries `@generated` markers is checked against its frame by `pnpm lint`
  (`tools/gen.mjs --check`). A PR that changes such a screen removes the markers from that file
  and the screen's entry in `frames.json`, names the agreed mock-up at the head of the file, and
  writes the view by hand. A region is never edited with its marker left on.
- A new shared part needs no component in the library: list it in `parts-checks.json` under
  `codeOnly`, with the mock-up it was agreed in.

| Here | What it holds |
| --- | --- |
| `library.figcraft` | The one library ("Composable OS library"): the variables, the text styles, every shared part of [`packages/ui`](../packages/ui/README.md), the staff app's own frame and pattern parts, and the phone apps' parts. Web pages: Foundations, Components, App shell, Patterns, Components · Dark. Phone pages, each named `Native · …`: Foundations, Components (`packages/blocks/native-base`: Text, Button, Row, List, Field, DatePickerField, EmptyState, Tab, TabBar, Screen, Sheet), Patterns (the Tradies phone app's designed-not-built parts), Device, Dark, and Map and run (`MapBase`, `VanMarker`, `StopPin`, `DepotMarker`, `PullUpSheet`, `MessageDraft`, `RunStop`, `DriveLeg`, `StripCard`, coloured by the `map/*` roles). A phone component is named `Native / <name>`, since five names are in both (Button, Field, EmptyState, Sheet, MessageDraft) |
| `figcraft.connect.json`, `figcraft.native.connect.json` | Each component's link to its code (code connect), both exported from `library.figcraft`: the web parts in the first, the `Native / …` parts in the second |
| `apps/<product>.figcraft` | One file per product (`apps/trade.figcraft`, `apps/gym.figcraft`), a page per area, every screen drawn from the library |
| `check.mjs` | Fails when two top-level layers on a page overlap, when a layer carries a raw value, when the cards in a row differ in height, when a set's variants are copies of one another, when a product file carries another product's words, when a screen differs from its product's story (a person the story lacks, a phone clock before a time the screen calls today, a group whose count is not its rows), when a phone screen's table or tab strip runs off its side, and when a file has a broken library link or an update it has not accepted. |
| `tools/overlaps.mjs` | Fails when screens or sections on a page overlap, sit closer than 16 with their names, or hang outside their section. Reads the files directly, needs no FigCraft, and runs in `pnpm lint`, so an overlapping page cannot be committed past the lint |
| `tools/cutoff.mjs` | Fails when a screen's content runs past its edge: a desktop or tablet screen grows to its content; a phone may run off at the bottom only. Needs FigCraft to lay the screens out, so `check.mjs` runs it (about a minute a file), not `pnpm lint` |
| `tools/doc.mjs` | What the checks below share: reading a file's document.json from a copy (other sessions write the files), its screens, texts and parts, and running steps in FigCraft on a copy that is never saved |
| `tools/names.mjs` | Fails when a layer in a screen or a part has a name that says nothing: "Frame 12", "Group", "cell-1", "Rectangle", a single letter. Reads the files directly and runs in `pnpm lint` |
| `tools/leftovers.mjs` | Fails on what is left over in a screen: a hidden layer no property shows, a slot's sample content hidden instead of replaced, an empty frame or section, and an instance whose part is gone. Runs in `pnpm lint` |
| `tools/dark.mjs` | Fails when a staff area has no dark screen, desktop and phone, or a "… · dark" screen has lost its light screen or is not set to Theme Dark. Runs in `pnpm lint` |
| `tools/words.mjs` | Fails on dates, times and money written another way than the house: ISO or numeric dates, 24-hour times, and one amount written both "$65" and "$65.00" (a price a week beside an amount charged is allowed). Runs in `pnpm lint` |
| `tools/pictures.mjs` | Fails when a screen has no picture or a picture has no screen (`pnpm lint`); with `--stale` (`check.mjs`) it renders every screen and fails a picture that differs from it |
| `tools/textfit.mjs` | Fails when text is cut short with room beside it, or runs out of its box, as FigCraft lays it out. Runs from `check.mjs` |
| `tools/contrast.mjs` | Fails text below WCAG AA (4.5 to 1, or 3 to 1 at 18 px or bold 14 px) on what it sits on, in the theme each screen is drawn in. Runs from `check.mjs` |
| `tools/targets.mjs` | Fails a control on a phone screen (440 wide or less) that is not at its phone size (`size=touch`) or is smaller than 44 by 44, one line for each part. Runs from `check.mjs` |
| `tools/componentize.mjs` | Makes the parts a product file draws three times or more into components on its Components page, and swaps each for an instance. It refuses a part if any pixel of a screen changes |
| `tools/slot-parts.mjs` | Merges components that are one part with different contents (a day's visits, a pane's buttons) into one component with a slot, and swaps every one over. It refuses if a screen's picture changes by more than an edge's shade; `--accept` takes a change that is meant and lists the screens; `--main-id` swaps them to a component that exists, such as the library's `TileRow` |
| `tools/one-shell.mjs` | Turns a shell drawn as a set of whole-shell variants into one component, with a set for each slot whose content changes, and swaps every screen over. It refuses if a screen's picture changes |
| `tokens/` | The library's variables exported for the code (DTCG, CSS, Tailwind v4, the text styles), and `tokens/README.md`: how they match `globals.css` and the native theme |

## Rules

- **A screen is drawn from the library's components,** as instances, never from shapes that look
  like them. A part the library lacks is added to `packages/ui` and to the library in the same
  PR; it is not drawn once in a screen.
- **No raw values.** A colour is a Theme role, never a hex value. A corner is a Radius role or a
  Base corner size, a gap or padding a Base spacing step, and text takes a text style. Text is
  Inter, the font every app screen ships.
- **A part in `packages/ui` and its component here change together.** A PR that adds or changes a
  shared part (a variant, a size, a state, a new export) changes its component, its code link and
  `figcraft.connect.json`, and publishes the library again.
- **Inside the library** a part that holds another part holds an instance of it. A component's
  `state` is hover, focus and the like; what the code takes as a prop (`disabled`, `invalid`,
  `checked`, `pressed`) is its own true/false property, so the linked code follows it.
- **A frame is drawn at the widths its screen is used at** (1280 and 390 for a staff screen, 390
  for a phone app), with real, plain words from the product, and no text that explains the screen.
- **One file per screen or flow,** named for it. A `.figcraft` file is a zip that git cannot merge, so two
  pieces of work never share a file. Its agreed frames are exported beside it as
  `<flow>/<frame>.png`.
- **Words in a design follow the wording rules** (U38 to U42 in `docs/ui-rules.md`) and pass the
  `avoid-ai-writing` skill before the design is shown: labels, headings, sample messages and the
  words on a site's page alike.
- **Nothing on a page overlaps.** A frame or a component set that gains variants grows, and can
  cover its neighbour (the Tradies shell's phone set sat over its desktop set, 2026-12-08). Run
  `node design/check.mjs` before committing a design: it fails on any two top-level layers that
  overlap.
- **A page's frames are set out in rows, by group, and none lies on another or on another's name.**
  The gym's Programs page had new frames lying over the exercise bank's and over each other
  (2026-12-09). The cause: frames were placed at coordinates chosen by the script that drew them,
  without looking at what was already in the section, and the check compared only the page's own
  layers (its sections), so it passed. A script that adds frames ends by setting the whole section
  out again: one row for each group of screens, 160 between frames, 200 between rows, the section
  sized to fit. `node design/check.mjs` now compares the frames inside every section too, each
  with the strip above it where its name is drawn.
- **Charts.** A chart is drawn from the library's chart parts (`Bar`, `Tick`, `MeasureRow`,
  `BarColumn`, `BarChart`, `BarCell`, `HeatCell`, `RadarChart`, `LegendKey`) and follows the `dataviz` skill: the form is
  chosen before the colour; one colour, the theme's `chart-1`, which follows the brand in light and
  dark; the dark ink only for "now" or "all"; a reference is a tick or a grey bar, never a second
  colour; a bar starts at zero; no second axis, no grid, no 3-D; a key when a chart has two series
  or a tick; words and numbers in the text colours. Red stays for a fault. Charts sit on their own
  view or page (the gym's Picture view), not beside a form. Where the shape is what is read (a
  program, a person or a coach against a balance), a `RadarChart` leads and the bars or table sit
  under it as detail; the actual shape is filled `chart-1`, what it is held against is a dashed ink
  outline, an earlier period a solid outline in `chart-2` (grey is lost under the filled shape). A second measure on a bar chart is an ink line over the
  columns with its own numbers (`BarChart`'s overlay), never a second axis. A chart's shapes and
  lines are a component of the product file (the gym's "Chart shapes"), so a screen holds instances
  only.
- **On a phone screen (440 wide or less) every control uses its phone size.** The web parts are
  drawn at desktop size (a button 36, a tab 34, a small select 32, a tick box 16). Each has
  `size=touch` beside it, 44 high, and an icon button `size=icon-touch`, 44 by 44: `Button`,
  `Input`, `SelectTrigger`, `Textarea`, `Toggle`, `ToggleGroupItem`, `TabsTrigger`, `RecordTab`,
  `Checkbox`, `Switch` and `ToastAction`. For `Checkbox`, `Switch` and `ToastAction` the box that is
  pressed grows and the drawing stays as it is. A control is never set to 44 by hand, which the
  code cannot follow; a control a shell draws is set once in the shell. The library's own phone
  parts (`TopBar`, `PageHeader`, `RecordHeader`, `PlaceTabs`, `MessageDraft`, `AppHeader`,
  `SiteHeader`, at their phone breakpoint) already hold the phone size. `tools/targets.mjs` fails a
  phone screen with a control that has a phone size and does not use it, or that is under 44 by 44.
  The code has one size: a phone size for the built parts is still to do.
- **Red words are `destructive`.** It reaches 4.5 to 1 on every ground of every brand, light and
  dark (Variables, below), so there is no second red for words: `destructive-ink` was folded into
  it on 2026-12-09.
- **What a role does not see is a property of the shell, not a hidden layer.** The gym shell's
  `businessItems` takes Payments, Reports and Settings out of the sidebar for the front desk.
- **A phone header's title wraps before it pushes the action off the screen.** At 320 wide the
  gym's program title ran under its Publish button (2026-12-09). The cause: `PageHeader` at phone
  width kept the title on one line. The part now has `longTitle`: set it on a phone header whose
  title can be long, and the title fills and wraps beside the action. No frame wraps a title by hand.
- **A row part has its phone design beside it, and the code draws both as one part.** The gym's
  exercise bank on a phone showed each row's columns where the name happened to end, and the level
  and count off the screen (2026-12-11). The cause: `ProgramLine` was generated alone, without
  `ProgramLine / phone`, because `--phone` could join two components but not two sets. It now joins
  two sets of the same variants (`--phone <set>`): each variant is drawn at both widths.
- **A screen drawn only for a desk is still used on a phone.** Its filters ran past the phone's
  edge (the exercise bank, 2026-12-11). The generator now writes, for a screen with no phone frame,
  a row of controls that wraps on a phone, each control of a fixed width filling it. A screen that
  is used on a phone still gets its phone frame (1280 and 390, above); this keeps the one without
  it usable meanwhile.
- **One title per page.** A screen's frame holds its page's `PageHeader` (`--page`), and the staff
  app then draws no title of its own around it (U52).
- **Charts sit two to a row on a desktop page.** The gym's Picture used the left 60% of the page and
  left the rest empty (2026-12-09). The cause: each chart was capped at a reading width and stacked
  in one column. Two charts that are read together share a row (`Chart pair` in the gym's file); a
  grid or a list that has the columns to fill the page takes the whole row. Nothing is capped at 760
  on a page that is 1232 wide inside.
- **A list of shares is sorted largest first, with zeros last, and its figures agree with every
  other chart of the same thing.** Training types showed Power 5% under Conditioning 4%, and
  neither matched the sets in Types by week (2026-12-09). The cause: the shares were typed by hand
  beside a grid they were not worked out from. Shares are worked out from the counts the page shows.
- **A fact's label says what was measured and its value is the figure alone** ("Heaviest 5, back
  squat" and "67.5 kg", never "Back squat" and "5 @ 67.5 kg, your heaviest 5"). **A field's label
  sits over it and is never in its value** ("Back" over "Mon 11 Jan", never a field that reads
  "Back Mon 11 Jan"). Both were found on the gym's session-done, pause and log sheets
  (2026-12-09). The cause: a part with no label of its own was used, so the label went in the text.
- **The padded empty body is for an empty state only.** A list under it starts 48 down from the
  header and leaves a gap (the gym's Today, 2026-12-09).
- **On a kiosk, a statement is 64 and a step where the person types is 40**; a headline never takes
  a third size because it is long. It wraps.
- **A website frame runs to its content.** A frame left at a fixed 1200 shows a band of nothing
  under the page.
- **A row shows where its item is up to; it carries a button only when the row itself shows
  everything the button will do** ("Mark sent" on a packed order). Anything that says something to
  a person, or needs what happened earlier to judge, is done from the opened item: it shows what
  has been said and done, with the next step prepared (`MessageDraft`) and sent in one press (the
  owner, 2026-12-08). `WorkRow` has no action unless `hasAction` is set. Its `name` is the field that
  names the row and never shortens; its `line` shortens first (U48). On a desktop the opened
  item sits beside its list (`ListAndItem`); on a phone it is its own page. A flow that uses
  `ListAndItem` has a frame with nothing open (`listWidth=full`) and a frame for an empty list (U47).
- **A text layer that is a label is named by its message key** (`trade.<screen>.<what>`), so its
  words are checked alone before the screen is built (U38).
- **A product's designs share one cast and one model,** written in the product's README
  ([`apps/trade/README.md`](apps/trade/README.md)): the same person, part, number, date and word
  in every file, office and phone (U13).
- **The owner agrees a frame before its screen is built.** One issue per screen or flow links the
  frame and its picture, and a screen's issue waits for that. He passes the built screen in a
  `kim review`, checked against the frame.

## Variables

The library's variables are in tiers. Only Base holds raw values.

- **Base** (one mode): the palette as scales (`grey/500`, `navy/910`, `lime/510`, and a see-through
  step such as `white-a10`), the spacing scale (`space/4` is 16), corner sizes (`corner/8`), font
  families (`font/sans`), weights (`weight/medium`), text sizes (`text/14`) and line heights
  (`leading/20`).
- **Brand** (modes Composable OS, Tradies, Gym, Ghetto Movement): what a brand chooses, each
  pointing at a Base value. `light/primary` is the brand's main colour on a light theme and
  `dark/primary` on a dark one; a value with no prefix, such as `heading-family` or
  `button-radius`, is the same on both.
- **Theme** (modes Light and Dark): the roles the components bind to, with the names the code uses
  (`background`, `primary`, `border`, `sidebar`, `topbar`). Each points at Brand, or at Base when
  every brand agrees. A see-through role such as `muted-50` is its role at that opacity.
- **Radius:** `radius-sm` to `radius-xl`, each pointing at a Base corner size.
- **The phone apps' roles** are in Theme under `native/`, with the names `blocks/native-base/theme.ts`
  uses, and the map's under `map/`. A native role with a web equivalent points at it (Themes, below),
  so the phone and the web are one colour. These native roles are kept, each for a reason:
  - `native/surface`: the ground of a phone card or field. For Tradies and Gym it is `muted` in
    light and `card` in dark; for Ghetto Movement it is `card` in both. No one web role gives that.
  - `native/chromeBorder`: the tab bar's edge. Ghetto Movement's dark one is a solid grey, where
    `topbar-border` is white at 10%.
  - `native/buttonBorder`: the outline of a quiet phone button, which only some brands draw.
  - `native/primaryText`: the brand's colour for words. It is `primary-ink` for Gym and Ghetto
    Movement, and not for Tradies.
  - `native/dangerText`, `native/dangerSurface`, `native/successSurface`, `native/info`,
    `native/warning`: the web has no role for these. They are the same in every brand.
  - `native/scrim`: behind a phone sheet, 30% in light and 60% in dark. The web's `overlay` is 50%.
  The phone apps share `heading-family`, `heading-weight`, `heading-case` and `button-radius` with
  the web.

A frame's look is two modes: its brand in Brand and light or dark in Theme. `tokens/modes.md` shows
that each of the eight modes Theme had before resolves to the same values now.

Text styles (Heading 1 to 4, Subtitle, Lead, Body, Small, Label, Caption, Micro, Tiny, Code, with
strong and bold weights) bind their family, weight, size and line height to Base. A text layer
takes the style that matches it. A layer whose line height, tracking, underline or strike differs
from every style binds its family, weight and size to the variables itself: it follows the code's
class (`leading-snug`, `tracking-tight`), which a style would flatten.

A page title takes the brand's heading family, weight and case, so it binds `heading-family`,
`heading-weight` and `heading-case` on the layer. The Display styles hold the same choices, but
FigCraft resolves a style's variable once, so a style does not follow the brand inside an instance:
do not use Display on a layer inside a component.

Applying a text style clears a layer's OpenType features. Set tabular figures again afterwards
(`text.setFeatures {features: {tnum: true}}`).

### Text colours reach 4.5 to 1 (2026-12-09)

`tools/contrast.mjs` failed 106 texts in the library and 15 in the product files. The cause was
two roles, not the screens, so the roles changed:

- **`muted-foreground` and `topbar-muted-foreground`, Composable OS, light:** `grey/500` (#737373)
  to the new `grey/550` (#686868). #737373 is 4.74 on white and 4.34 on `muted` (#F5F5F5), where
  avatars, kbd, chips and table heads put it. #686868 is 4.5 or more on every ground the brand has,
  the red tints included. The other brands' muted greys already passed.
- **`destructive`, light, every brand:** `red/500` (#E7000B) to the new `red/550` (#C9000A).
  #E7000B is 4.3 on `muted` for Tradies and Gym and 3.6 on Ghetto Movement's `destructive-10`.
  #C9000A is the lightest red of that hue that reaches 4.5 on every brand's `background`, `card`,
  `muted`, `accent`, `secondary`, `warning-bg` and the `destructive-5` and `-10` tints.
  `native/danger` and the `destructive-N` tints follow it; `button-destructive-bg` keeps `red/500`.
- Dark was checked the same way, each brand's `muted-foreground` and `destructive` against each
  ground, and nothing failed, so dark is unchanged.
- `Alert`'s destructive description was `muted-foreground` at 90%, which no grey that light can
  carry. It is at 100% now, as the other levels are.

The code has not followed: `globals.css` still has the old `--muted-foreground` and
`--destructive` for light (`tokens/README.md`). A new text colour is checked against every ground
of every brand, light and dark, before it is a role.

### A control's target on a phone is 44 by 44

`tools/targets.mjs` measures the box of the part. A control that looks smaller keeps its look and
grows its box:

- `SheetClose` and `DialogClose` are 44 by 44 with the 16 cross (`mark`) in the middle; `Sheet`,
  `Dialog` and `CommandDialog` place them 2 from the corner, so the cross is where it was.
- `TopBar` `breakpoint=phone`: the menu button and the bell are 44 by 44. The bar's left padding
  and gap went to 0 and its right padding to 12, so each icon and the name are where they were.
- Every other web control has `size=touch` (Rules, above): the drawing is 44 high, except
  `Checkbox`, `Switch` and `ToastAction`, whose box grows around the same drawing.

## Themes

Themes are shared by the web and the phone at every level (the owner, 2026-12-09):

- **The default (Composable OS):** the phone and the web are themed the same.
- **A product (Tradies, Gym):** one product theme for its web and its phone apps.
- **A customer (Ghetto Movement, and any later gym):** may choose its own theme, and it applies to
  the web and the phone alike.

Each of these is one mode of Brand. Both platforms read the same roles: `native/background` is
`background`, `native/text` is `foreground`, `native/muted` is `muted-foreground`,
`native/primary` is `primary`, `native/onPrimary` is `primary-foreground`, `native/border` is
`border`, `native/danger` is `destructive`, `native/success` is `success`, and the tab bar's
`native/chrome`, `chromeText`, `chromeMuted` and `chromeCurrent` are `topbar`,
`topbar-foreground`, `topbar-muted-foreground` and `slice-current`.

Adding a customer is adding one mode of Brand and nothing else. What a customer's theme cannot
change, because it sits outside Brand: the corner sizes other than a button's (`Radius` has one
mode), the map's colours (`map/`, apart from the route, which takes `primary`), the status colours
(`destructive`, `success`, the `kind-*` and chart colours), and a logo, which is a picture. A text
style takes its face once, so a brand's title face is bound on the layer (Variables, above).

## A product's theme

A product's theme is a mode of Brand (Composable OS, Tradies, Gym, Ghetto Movement) with Theme's
Light or Dark. Composable OS is the default, which a product without its own brand uses. The
Foundations pages show each brand's colours.

- **A new brand:** `variable.addMode {collection: "Brand", name: "<Brand>", from: "Composable OS"}`,
  then `variable.set` with `mode` for each choice the brand changes, each an alias to a Base value
  (add the Base value first if it is new). Publish the library and accept the update in every file.
- **A file takes its brand on each page or frame:** `page.select`, then
  `library.setVariableMode {library: "Composable OS library", collection: "Brand", mode: "Tradies"}`,
  or `variable.setMode {ids, collection: "Brand", mode}` on a frame, and the same with `Theme` and
  `Dark` for a dark frame. A page that holds more than one brand sets both on each frame. No layer is
  coloured by hand for a theme.
- **Text on the brand colour** is `primary-foreground` (`onPrimary` in the phone apps) and must
  reach 4.5 to 1 on `primary`. A brand colour too light for words on white (the Tradies yellow is
  1.2 to 1) is a fill or a mark only: links, the radio dot and a ticked box's edge take
  `primary-ink`, which such a theme sets to its ink.
- **The frame of the app** has its own variables, so a theme can darken it and leave the page
  light: `sidebar-*` and `sidebar-current` (the bar beside the open place), `topbar-*` and
  `slice-current` (the line under the open slice), and in the phone apps `chrome`, `chromeText`,
  `chromeMuted`, `chromeBorder` and `chromeCurrent` for the tab bar. In the default theme they
  point at `background`, `foreground` and the rest. A phone app's shell binds its
  `HomeIndicator` to `chrome` and `chromeText`.
- **The dot beside a slice** is `attention`: the slice has something waiting. The warning box takes
  `warning-bg`, `warning-border` and `warning-foreground`. A screen has one warning colour (U49),
  the `destructive` red, and it marks one fact once: the row that needs the person. The dot is a
  different fact from the row's mark, so a theme with one warning colour does not draw it in that
  colour.
- **A theme changes only what is bound to a variable.** Corner sizes and font weights are fixed
  numbers in the components. A theme that needs to change one first binds it to a variable in
  the library, with the default theme's value unchanged.
- **In the code** a product names its staff theme once, `theme` in `products/<id>/product.ts`; the
  staff app's server writes it as `data-brand` on `<html>` and loads `design/tokens/tokens.css`, and a
  client's phone app names it in its `brand.ts` (ADR 1041, amended 2026-12-11).
- **The gym product's staff theme** is the `Gym` brand: a deep navy frame (`#0b1437`),
  acid lime (`#c4f23a`, words on it navy) for the main action, and lavender (`#b8b5ff`) as the second
  colour. Its `attention` is the lavender.
- **A client's brand** is a mode of Brand too, named for the client: `Ghetto Movement` is the first
  gym's, used by its member app and website. The staff app
  never takes a client's brand. The gym themes are described in `apps/gym/README.md`.
- **A theme is more than colours.** It also sets the face, weight and case of a title and the corner
  of a button: `heading-family`, `heading-weight`, `heading-case` and `button-radius`, for the web and the phone
  apps alike. `native/buttonBorder` is the outline of a quiet phone button and `native/primaryText`
  is the brand's colour for words.
- **The Tradies theme** is hi-vis yellow (`#ddf924`, words on it `#171613`) on a charcoal sidebar,
  top bar and tab bar (`#171613`, in dark `#070604`), with warm greys. Its `attention` is its brand
  yellow, so red is left to the row.

## How the design files are laid out

Both products are laid out this way: `apps/gym.figcraft` and `apps/trade.figcraft`. The older files,
one for each flow, stay beside them until the owner removes them.

- One library holds everything shared. One file for each product (Tradies, Gym), with a page for
  each area and a section for each screen. Both sides of an area (staff and member, office and crew)
  sit on the same page.
- A screen is built only from instances: library components, or the product file's own components
  on its "Components" page. `node design/check.mjs` lists the plain layers left inside screens.
- A part drawn twice becomes a component. If a second product needs it, it moves to the library.
- A part is named for what it is, in capitals (`ExerciseRow`, `BankRow`). A lowercase layer (`name`,
  `more`) is layout inside a part and is never a component of its own. `tools/componentize.mjs` names
  a component after its layer, so layers are named before it runs: "T", "V 2" and "Name 3" came from
  wrappers that were made into components and numbered where two had one name.
- One part is one component. Where the tool makes `X` and `X 2`, they become one set whose property
  says what differs (`ExerciseRow` `kind=with note`), or one component when a person sees no
  difference.
- A cell that holds a value or a dash is its own small part (`SheetCell`, `empty`), so a row is one
  component whatever its cells hold.
- A component carries no brand and no theme of its own: a mode set on a component goes with every
  copy and beats the screen's. The member's shell was set to Gym, so the member's app drew in the
  product's navy and lime whatever the screen said. On the Components page the section a part sits in
  sets the brand it is shown in ("Staff parts" Gym, "Member app parts" and "Website parts" the
  customer's), so one mode on a screen's frame restyles everything in it.
- A variable mode is set on a screen's frame and nowhere inside it. A mode left on an inner layer,
  even the same mode, makes two copies of one part look different to the tool.
- A hand-drawn copy of a library part is swapped for the part: a switch between views is
  `ToggleGroup` (two choices use its first and last item), and a row's menu is `DropdownMenu`, whose
  `items` slot takes `DropdownMenuItem` and `DropdownMenuSeparator`.
- A part that marks where you are (a header's links, a tab bar) has a property saying which one is
  current, with a value for none. A part that always marks its first item marks the wrong page
  everywhere else (`SiteHeader / desktop`, `current=link1|link2|none`).
- A screen's frame has a fixed height. A frame left to hug shrinks to its header when its content
  is replaced, and the picture is a strip.
- Under a page's title goes an identity line or nothing: what the thing is, whose it is, when it is,
  joined by ` · ` ("Client program · Nina Kowalski · version 2"). Never a sentence, and never a count
  of what the page lists ("146 paid, 2 failed"): the page says that itself. The parts are
  `PageHeader`'s `description` and `Native / BackHeader`'s `line`; `node design/check.mjs` fails on a
  sentence or a count there.
- Every phone's clock is the story's now. A screen that shows another moment has its time in the
  story's block (`scenes`, by screen name or page name) and in the story's words; the check fails on
  any other clock.
- A row that opens something is `Native / ItemRow`, which carries the chevron, whether or not it shows
  a value. `Native / Row` is a line that opens nothing; `Native / Fact` is a label and its value.
- A product's phone app takes its look from Brand and nothing else, so another business's brand
  works on the same screens: the main colour (`primary`) on the band under the status bar, on main
  actions and on the top screens' `Hero`; the heading face, case and weight on titles and section
  heads (`section-head-size`); the corners (`brand-radius/…`, which the Radius values follow); and
  the brand's picture (`brand-image`, which picks `Hero`'s `image`). A screen that needs a colour,
  face or corner of its own for one brand is a fault: add the value to Brand.
- A state of a screen is that screen with one thing changed. It keeps the screen's `Hero`, tabs,
  signed-in person and clock unless the state is about one of them. A state built on its own drifts
  from the screen it belongs to. The person in the top bar is the story's person for that role (the
  coach's screens are signed in as the coach).
- A review opens every picture at full size, one screen at a time. A contact sheet shows that a
  screen exists, not that it is right.
- Content that scrolls under a fixed footer stops at a line: the footer has a top line and the page
  colour behind it, so a row is never cut in mid-air.
- A message over a page (a toast) never covers the page's title. On a phone it sits at the bottom of
  the first view.
- A confirmation uses the check mark, not the alert mark: an alert mark on good news reads as a fault.
- A dialog or sheet with no line under its title hides the line; an empty line leaves a gap.
- A preview of another app inside a screen is that app's own screen, not a drawing of it.
- A top bar holds the longest name in the story at its narrowest width. Where the links and the
  search do not fit, the search gives up width first, then the labelled actions.
- A page holds more than one theme, so the theme is set on each screen's frame, not on the page.
- A library publish is followed by accepting the update in every file that uses it, in the same
  commit. `node design/check.mjs` fails on a broken library link or an update not accepted.
- No layer in any design file carries a raw value. Every fill, stroke, text colour, corner radius,
  gap, padding, font family, weight and size is bound to a library variable or comes from a
  component. Raw values exist only inside the library's variables. `node design/check.mjs` lists
  each layer with a raw value and fails on any. Where no variable fits, none is invented in a
  product file: the library gains it.
- Cards in a row are one height (U50). The tallest card hugs its content and the others fill the
  row's height (`sizingV: fill`), with the row hugging. A row that wraps on a phone is drawn as rows
  of two, since a wrapping row cannot stretch its cards. `TodayTile` has `twoLineLabel`: set it on
  every tile of a row where one label needs two lines, so the numbers line up. `node
  design/check.mjs` fails on a row of the same card at different heights.
- The cells of a grid row are one part with one height (U50). A shift, a day away and a day with
  nothing are states of the same chip (`VisitChip`: `default`, `away`, `empty`), each two lines
  high, never a shorter part of their own: a day away says what it is and how long ("At TAFE", "All
  day"). A chip that needs attention in a grid row drops its third line (`hasWhat` off) and carries
  that fact on its first. A cell with no shift takes `empty`, not a gap. The check compares the
  cards in the cells of a grid row by height whatever part each is, and fails a cell with none. A chart's legend is not a grid: a row
  of `LegendKey`, or of the gym's `PhaseKey` (the key under a week strip), is left out of the check, and nothing else is.
- A screen's shell is as tall as the screen: a shell shorter than its frame cuts the page off
  inside a frame that looks long enough.
- A variant exists only where a component's own structure changes, such as desktop and phone. State
  that belongs to a part inside it (which nav item is current, the page title and count, the tabs,
  the main action) is a property of that part's instance or a slot, never a variant of the whole.
  `node design/check.mjs` fails on a component set whose variants are over 80% the same layers.
- A product's components carry no words from another product, and placeholder text is a property
  that every screen sets. The library's defaults are neutral ("Title", "Label"), never a product's
  words. `node design/check.mjs` fails on another product's words in a product file.
- A toast is one part: `Toast` on the web and `Native / NoticeBar` on the phone look the same, a card
  with "Undo" as an underlined word, so the screen's main action stays the only filled button. It has
  a strip of its own at the bottom of the page: the page's content ends above it (U45). On a phone it
  sits above the main button and the tab bar.
- A sheet on a phone ends at the bottom of its frame, and the frame ends there too: no strip of the
  page shows under it, and no button is cut by the frame. A change to what a sheet holds is followed
  by setting the sheet's place again, by script. A sheet with no description hides the description:
  an empty one keeps its line and leaves a gap under the title. A sheet's close button comes from
  `ItemSheet`; when a file's copy of it is stale, the library is published again and the file
  accepts it, since a layer inside an instance cannot be moved.
- A main button that cannot be pressed yet says what is left to do in its own words ("Count 3 more
  parts", "Check 5 more parts"), and no line above it says it again (U49). Where the fault is marked
  on the row itself, the button keeps its words and the row's mark is the reason.
- An alert's one button is inside the alert: `Alert` with `hasAction`, the button in its slot
  `action`. A button under an alert, outside it, reads as belonging to the page.
- A switch between views is the library's `ToggleGroup`. `items=any` takes any number of items in
  its slot `content`; a product file has no switch part of its own.
- A row is as wide as its longest real value (U48): the fact columns of a list are set by script to
  the widest value in that list, and what is left goes to the title and its line. A script measures
  every one-line text against its width, and none may be cut while there is room in the row.
- A frame is as tall as what is in it: a script compares the bottom of every layer with the bottom of
  its frame (frames with a sheet or dialog over them, and the fixed phone sizes, are left out), and
  nothing may run past it. A table's columns are set the same way as a list's: each as wide as its
  longest value, the last one taking what is left.
- In a list, every row carries the same facts in the same columns; a row with a fact missing pulls
  the others out of line (U50).
- A count of none is not drawn: a page heading or a group heading with nothing to count has no "0"
  beside it. The empty state under it says so once.
- A section holds every frame in it. A frame that grows is followed by its section, and the sections
  of a page are set one under the other again, by script, so none lies over the next.
- One size and line height has one text style. A heavier weight of it is the same name with "strong"
  or "bold" (`Caption`, `Caption strong`, `Caption bold`). The phone keeps its own steps (`Native /
  Text`), since a phone's body text is 16, not 14.
- A selected tab has one look at each level: a slice in the top bar and a tab under it are underlined;
  a switch between views of one page is a `ToggleGroup`; the phone's tab bar marks the current tab
  with a line above it and a heavier word. A pill is never a tab on a screen.
- The staff top bar on a phone holds the menu button, the business's name and the bell. Search,
  Build, Ask AI and the person's menu are in the menu drawer there, so the name is not cut at 320.
- A place's tabs fit at 320 with every label in full (U46). A label does not repeat the place's name:
  under Invoices the tabs are "To send", "Unpaid", "Paid".
- An empty state is a title and, at most, one line of fact ("8 visits to arrange"). It never explains
  the feature, and it has no button of its own when the page's header holds the action (U7, U42).
- A sheet or dialog is modal: `DialogOverlay` dims the whole window under it, the top bar included,
  and its close button sits in the corner at any width. A question that must be answered
  (`AlertDialog`) has no close button. A pane that stays open while the list is used is
  `ListAndItem`, which gives it room.
- An alert is one part with levels (`Alert`): the same card for each, only the title coloured. An
  error is stated once, beside what caused it: a field's own message, not an alert as well, and the
  field's label keeps its colour (U49). The main button is disabled while the form cannot be sent.
- A stepper's step is named for its stage ("Approval", "Work", "Send"), not as a thing done, so the
  current step reads as what is waiting. Its caption says where the stage is up to. Phone and
  desktop show the same steps.
- A screen has one filled button: its main action. On a record page that is the header's action
  ("Book a visit", "New work order"), top right. A list page with an item open has the page's
  action in its header and the item's in its pane.
- Dark is a mode of the same components. The library's "Components · Dark" page is made by script:
  an instance of every component on "Components", in a frame set to Dark. Nothing is drawn there.
  A product's office flows each have a section **Dark**: the flow's main state, desktop and phone,
  duplicated by script and set to Theme Dark (frames "… · dark"). Nothing is changed in the copy,
  and it is made again when the light frame changes. A `Paper` in it stays Light: it is the
  document the customer receives, which has no dark.
- A product has one sample story, `apps/<product>/story.md`: its people, places, days and
  numbers. Every screen shows that story. A flow drawn for staff and for the customer shows one
  event: the same class, time, reason and people. The screen behind a dialog shows the state before
  the dialog's action. A phone's clock is just after the latest time its screen calls today. A new
  person or number goes into the story first. The check reads the story (below).
- A product's story also fixes its words for people and states (its "The words" section), and the
  check fails a screen that uses a retired one.
- A page title has no sentence under it. The count beside the title and the counts on the groups
  say it (U34.2, U51). A record page keeps its line of identity ("6/30 Stanmore Road · WO-48177").
- On a phone nothing runs off the side and no name breaks. A dated title uses the short date ("Week
  of 7 Dec"). A record's tabs fit the width; the rest go under "More". A table fits the width, and
  drops the column the row's marks already say (U46, U48). A reference or a phone number is drawn
  with a non-breaking hyphen or spaces, so it never splits ("WO‑48177", "02 9555 0188").
- A picture a person chooses from is drawn in full, ticked or not. The tick alone shows the choice:
  a chosen photo is never a blank block and one left out is never faded (`Photo`, `pick`).
- A business's letterhead is one component in its product's file (`Letterhead` in Tradies: the
  name, ABN, licence, address, phone and email). A paper sets only its title and number, so a tax
  invoice and a job report carry the same head, and no paper repeats those details in a footer.
- An opened item's buttons have one place. The action that finishes it (the filled button, with at
  most one quiet button) is the last thing in the pane or sheet, after whatever it sends (a paper,
  a message draft): right-aligned in a pane with the filled button on the right (`Pane actions`),
  and stacked full width with the filled button first where two do not fit side by side (a sheet,
  a phone, a side column). A quiet action on the item itself ("Call", "Cancel transfer") sits top
  right in the pane's heading. No button sits part-way down a pane.
- Money is written with its cents wherever it is quoted, approved, invoiced, owed or paid
  ("$1,840.00 quoted", "$185.00 including GST"). A limit is the round figure a person set, written
  without ("Limit $500", "over the $500 limit"). The spending-limit card sets three figures side by
  side, so all three are written the same way there: whole dollars when each is a whole amount.
- A bar that compares two amounts is drawn to scale: the limit's share of the bar is the limit's
  share of the cost.
- An empty period keeps its way out: an empty week still has "Previous week" and "Next week".
- A row the reader can act on shows the action ("Book" on a class with places). The selected tab is
  the view the screen shows.
- The slices in the top bar fit the width at every size. On a phone the strip shows the slices that
  fit and "More" for the rest; on the desktop the search narrows before a name is cut.
- A mark that only says "done" or "written" is neutral (`muted-foreground`). `attention` is kept
  for what needs someone's attention, and `primary` for what is open or selected.
- A product's shell is one component set on its Components page, with a desktop and a phone variant:
  `Trade shell` and `Gym shell` wrap the library's `SliceShell`, and `Trade app` and `Gym member app`
  are the phone apps' frames. A slice's menu and a place's tabs are sets beside it (`Trade shell
  desktop · menu`, `for=Jobs`), swapped inside the shell's instance. A screen sets the current
  slice, menu item and tab on those parts and fills the `page` slot.

### Parts for a document a person builds

The gym's program builder is made of these library parts (Patterns page), and another product's
builder (a quote, a checklist, a course) uses the same ones. All are built: the web parts in
`packages/ui` ([its README](../packages/ui/README.md), Builder parts and Charts), the native ones
in `blocks/native-base`.

| Part | What it is |
| --- | --- |
| `ContentsGroup`, `ContentsRow` | The contents list down the left: a heading and the rows under it |
| `OutlineGroup`, `OutlineRow`, `OutlineSubRow`, `OutlineText`, `OutlineBody` | The document: a heading with its rows, a row (label, name, tag, facts, a note, and anything under it), a row under a row, a line of free text, and a body for anything else under a heading |
| `StepTrack`, `Step` | A ladder of steps: done, current, planned |
| `SetLine`, `SetCell` | A row of small cells to read and change numbers |
| `SidePanel`, `PanelGroup`, `PanelRow`, `PanelStack`, `PanelText`, `PanelNote` | The panel that opens on a selection, and what goes in it |
| `ToCheck`, `ToCheckItem`, `ToCheckItem / phone` | What a draft still needs, each with where, what and the action |
| `PlanGrid`, `PlanTop`, `PlanHead`, `PlanColumn`, `PlanRow`, `PlanCell` | Rows against columns (items against weeks) |
| `InlineEdit`, `InsertPoint`, `StatusText` | A name edited in place, the place a new row goes, a quiet line of state |
| `AssistantMessage` | What was asked of the assistant and what it answered, with an action under the answer |
| `Bar`, `Tick`, `MeasureRow`, `LegendKey`, `BarColumn`, `BarChart`, `BarCell` | The chart parts (Rules, Charts) |
| `Native / SessionItem`, `Native / SetRow`, `Native / StepTrack`, `Native / Step` | The member's session in the app: an item that opens, a set to log, a ladder |

## What a part's layers mean

The generator (`tools/gen.mjs`) writes a part's elements from its design, and takes what a picture
cannot show (a heading's level, a landmark, a role, where a link goes) from these conventions. A
part that follows them is drawn by the app as it is, with no hand-written copy beside it.

- **A heading is a text in a heading text style.** `Heading 1` to `Heading 4` become `<h1>` to
  `<h4>`, in a part and in a screen. Inside a layer that is pressed the words stay a `<span>`: a
  button holds no heading.
- **What else a layer is, is said in the part's own code link,** on a line of its notes that starts
  `Semantics:`. FigCraft keeps a link's notes, so the line lives in the library and in
  `figcraft.connect.json` alike:

  ```
  Semantics: root=section; title=h2 props; count=props; tasks=ul; about=node
  ```

  One entry for each layer, by the layer's name (`root` is the part itself), entries apart by `;`,
  each a list of:

  | Word | What the layer becomes |
  | --- | --- |
  | `nav`, `header`, `footer`, `main`, `aside`, `section`, `article` | That landmark element |
  | `ul`, `ol`, `li`, `dl`, `dt`, `dd`, `p` | That element (a list, its item, a term and its value) |
  | `label` | A `<label>`: the control inside (an `OptionCard`'s radio or checkbox) is named by the layer's words, and a press anywhere on it presses the control |
  | `table`, `thead`, `tbody`, `tr`, `th`, `td` | That element of a table (a `DataTableRow` is a `tr`, its cells `td`s) |
  | `h1` to `h6` | A heading of that level, whatever its text style |
  | `heading` | A heading whose level the page chooses: the part takes `<layer>Level` (1 to 6; left out, the text style's level, else 2) |
  | `role:<role>` | The ARIA role (`role:alert`, `role:toolbar`, `role:status`) |
  | `props` | The layer's element takes the prop `<layer>Props`: an id, a test id (`data-*`), a handler, `aria-*`, and classes, which join the design's own. On a layer that is another part (a `Checkbox`, a `Badge`), that part's props; on a part the caller gives whole (a `RecordLayout`'s `RecordTabsBar`), the box it sits in (where it sticks) |
  | | A part whose link opens with another element (a `SelectTrigger` in its `Select`) takes those props on that element, and its name for a screen reader (`aria-label`, `aria-labelledby`) on itself |
  | `node` | The layer's words may be any node (links, a mark), not only a string |
  | `none` | A slot with no element of its own: what fills it sits straight in the layer around it (a row's `cells`, since nothing may come between a `tr` and its `td`s) |

  A name the design has no layer for, or a word that is none of these, is refused
  (`link-incomplete`).
- **A part's own element takes every other prop of its element** (`id`, `data-testid`, `aria-label`,
  `role`, a ref), after its own, as a `packages/ui` part does. So an id or a test id needs no
  entry: `<TodaySection id="today-tasks" data-testid="today-tasks" … />`.
- **A link is a layer the part's link gives somewhere to go:** `<layer>Href={…}` in the link's
  template (`link1Href={…}` for the words `link1`, `backHref={…}` for the frame `back`). The layer is
  drawn with the link component the caller gives in the part's `link` prop (the app's router link),
  and with an anchor when the caller gives none, so `packages/ui` holds no router.
- **Words struck through or underlined in the design** are so in the code (`line-through`,
  `underline`; on a phone, `textDecorationLine`).
- These are the web's. A phone part takes its press and its accessibility from `--press`.

- **A text layer on a screen is a product word or sample data** (stage 96 step 13). A product word
  is the same for every business running the product (a label, a heading, a setting's sentence, an
  empty state, an alert): the layer is named by its word key, `trade.<screen>.<what>` (the gym's `gym.<screen>.<what>`), and its words
  are in the product's words files (`packs/<pack>/messages/en.ts`, a waiting screen's beside it). Sample
  data is what one business's records say (a name, an address, a count, a day, a job's title): the
  layer is named `{field}`, and the screen is given it (a prop, or a field of a list's rows; the
  fixture holds the design's sample). Words with data in them are a product word with values, named
  with their words: `trade.workOrders.crewStarts: {person} starts in {suburb}.`, each `{name}` data.
  Money, a day or a clock among them is drawn by the display helpers, so the design writes it as they
  do (`$1,840.00`, `Wed 9 Dec`, `2:15 pm`); an amount the house writes round (a spending limit,
  `$500`) is drawn round. An option's value (an `OptionCard`'s) is data, words a row may leave out
  (a chip's `Window ends {ends}`) are drawn when the row gives their values, and the values of a
  toast's words are the action's to give, not the screen's.

`node design/tools/parts-a11y.mjs` reads every part's variants, drawn on the parts page, with
axe-core (U23): names, roles, ARIA and contrast, in the light theme or with `--dark`. A finding
that comes from drawing a part alone (a checkbox with no label round it) is recorded by its rule
in `parts-checks.json` (`intended.a11y`); what is left is a part to fix, or a sample in
`apps/screens/parts` that gives a control no name. It needs the install, so it is not in `pnpm lint`.

After a change to the generator's rules, `node design/tools/gen.mjs --write` writes every marked
region again from its design; `--check` (in `pnpm lint`) fails while one differs.

## Working on a file

Agents work headless with FigCraft's CLI (`/Applications/FigCraft.app/Contents/MacOS/figcraft-cli`)
or its MCP server; the owner watches by keeping the file open in FigCraft, which reloads it on
each save. Do not save over a file while he has unsaved changes in it.

```sh
figcraft-cli commands                               # every command and its parameters
figcraft-cli info design/library.figcraft           # pages, frames, counts
figcraft-cli run script.json --in f.figcraft --out f.figcraft --in-place
figcraft-cli render f.figcraft -o page.png --page Components
figcraft-cli mcp --automation-read-root . --automation-write-root design
```

A script is a JSON array of `{"command", "params"}`, run as one step that either all happens or
not at all; each step prints its result (a created layer's id) as a line of JSON.

- A new app file adds the library first: `library.add {path: "design/library.figcraft"}`, then
  `library.place` or `library.import` for each component, and `library.setVariableMode` for dark.
- After a change to the library: `codeConnect.export {path: "design/figcraft.connect.json"}` and
  `library.publish`. App files take the change with `library.acceptUpdates`, which gives the layers
  of each changed part their library names back: put the product's word keys back with
  `node design/tools/keys.mjs <file>` (or do both with `keys.mjs --accept <file>`). The names are
  kept in `design/apps/<product>/keys.json`; after naming a new layer, `keys.mjs --save <file>`. The
  update also drops a picture a screen put in a part's layer (a Photo's picture): `--save` records
  those too and every run puts a lost one back. `keys.mjs --check` lists nothing after `--save`. An
  icon button's label has no layer, so its instance carries the key. A product's shell
  file takes it first and is published again, then every flow file. `codeConnect.export` writes every
  link in the file: the `Native / …` ones go to `design/figcraft.native.connect.json` and the rest
  to `design/figcraft.connect.json`. Other files use the component, property and slot names, so
  those stay as they are.
- A library is found by its path from the file that uses it: work on a design file where it is,
  never on a copy in another folder.
- A frame's picture: `file.export {ids, format: "png", scale: 2, path}`.

A staff screen starts from the shell (page App shell), then fills its slots:

- `library.place {library: "Composable OS library", component: "Shell / desktop"}` (1280) or
  `Shell / phone` (390): after `library.add`, the library is named by its name, not its path. Its nested `AppSidebar`,
  `AppHeader` and `PlaceTabs` are exposed: find each by name with `node.get {outline: true}`.
- The menu: `instance.slotInsert {id: <the AppSidebar instance>, slot: "menu", component: <SidebarMenuButton>, replace: true}`
  for the first entry, without `replace` for the rest; then `instance.setProperties`
  (`label`, `isActive`, `badge`), `sizingH: "fill"`, and `instance.swap` on its `content/icon` for
  the icon (`library.import` gives the local component an insert or a swap takes).
- The page: `instance.slotInsert {id: <the shell>, slot: "page", component: <PageHeader>, replace: true}`,
  then the body as a frame made with `parent` set to the slot's `page` frame.
  A product file with more than one screen of the same body (same padding and gap) makes that body
  a component with a `content` slot (gym: `Body desktop gap 16` and its kin), never a plain frame
  per screen; a list's rows are instances made in the list's slot, not pasted-in copies.
- The parts of a list, a record page, Today, tasks and the roster week are on the page Patterns.
- **A product with slices** (ADR 1080, stage 86; drawn from PR #650, not on main yet) starts from
  `SliceShell` (`breakpoint=desktop` or `phone`) instead: the nested `TopBar` holds the
  business's name and `SliceLinks` (its `links` slot takes `SliceLink`s), the nested
  `SliceSidebar` takes the open slice's menu in `menu` and the places across the business in
  `across`. A product fills them once in its own shell file and publishes it as a library
  (`apps/trade.figcraft`, "Trade shell": see [`apps/trade/README.md`](apps/trade/README.md)).
- The queue, board and record parts designed on 2026-12-08 and not built yet (`Queue`,
  `QueueGroup`, `WorkRow`, `RowAction`, `ItemSheet`, `PartyCard`, `StatusStep`,
  `TimelineEntry`, `SpendingLimit`, `BoardColumn`, `BoardCard`, `TextMessage`, `MessageDraft`,
  `Photo`, `MoneyLine`, `Paper`, `PaperHead`, `PaperText`) are on Patterns too, with the
  schedule's parts (`VisitChip` for a week's cell, `VisitBlock`, `DriveSegment`, `DayNote`,
  `HourRow` and `NowLine` for a day by the clock, `RunHead`, `PersonBand`, `DayHead`, `ToldCard`
  for who a change tells and in what words, `OptionCard` for a choice with its reason),
  `ListAndItem` (a list with one item open beside it: slots `list` and `item`; `listWidth=full`
  is the list alone, for nothing open and for an empty list), `PaneHeading`
  and `DataTableNumberCell`.
- **A phone app's screen** starts from its product's shell (`Trade app` of "Trade mobile shell",
  with `role` and `tab`), and takes its parts from the native library. A phone frame is 390 wide,
  exported at scale 2.
  `Sheet` and `Dialog` take their body in a `content` slot (`Dialog`: with `hasContent`).

Things the CLI does that are easy to trip on:

- A text bound to a property is changed with `instance.setProperties`, never `characters`: a
  `characters` change inside a nested instance is lost in a file that uses the library.
- A frame with a child that fills its height does not hug: give the child a fixed height, or
  make it `absolute` with a `scale` constraint, then set `sizingV: "hug"` again.
- A variant added with `component.addVariant` lands on its source's grid cell: give it a
  `gridRow` and `gridColumn` of its own.

- A frame or component is made with a white fill and clipping; pass `fill: null` and
  `clip: false` where it should have neither.
- `fill` and `stroke` take `{"$var": "primary"}`. A see-through colour is its own variable
  (`ring-50`, `destructive-20`), because a bound colour takes no opacity.
- An effect's `offset` is `[x, y]`. A shadow or ring shows only on a layer that clips and has a
  fill (bind it to `transparent`).
- `instance.create` needs `x` and `y`. An instance cannot change an icon's shape: swap the icon
  component instead.
- In a code link's template, `attr={prop}` writes `attr="value"`, and `{prop ? "a" : "b"}` writes
  one of two pieces of text (no double quotes inside them, no comparisons; `false` is false).
- FigCraft's dark theme draws a section dark whatever its fill, so the pages use frames.
