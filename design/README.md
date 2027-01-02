# design/

The theme's tokens, the list of every designed screen, the tools that draw and check the shared
parts, and each product's design notes and agreed pictures.

A new or changed screen is built from the mock-up the owner agreed: an HTML page drawn from the
shared parts, kept in `.kim/mockups` (ADR 1770, the `design-screens` skill). FigCraft, which the
older screens were drawn in, is gone (ADR 1830); its files are in the git history.

| Here | What it holds |
| --- | --- |
| `mockups.json` | Every designed screen: the view that draws it, the state of its fixture, its width and the shell around it |
| `parts.json` | The shared parts the accessibility check reads, and the variants each is drawn in |
| `known-faults.json` | The faults the screens and parts had when their checks began (2026-12-24). It only shrinks |
| `tokens/` | The themes' values, in [`tokens.css`](tokens/README.md) |
| `apps/<product>/` | A product's sample story (`story.md`), the options the owner chose between (`OPTIONS.md`), the guesses to ask about (`GUESSES.md`), and the pictures he agreed. The pictures are records: they are not redrawn when a screen changes |
| `tools/mockups.mjs` | Draws every screen in `mockups.json` from the code into `.kim/mockups` |
| `tools/screens-check.mjs` | Reads every screen in `mockups.json` for contrast, small targets on a phone, cut-off text, and words with nothing filled in |
| `tools/parts-a11y.mjs` | Reads every part in `parts.json` with axe-core |
| `tools/native-brands.mjs` | Writes the phone's themes, and the list of themes a product may name, from `tokens/tokens.css`; `--check` runs in `pnpm lint` |
| `tools/harness.mjs`, `tools/walk.mjs` | What the tools share: the pages that draw a screen or a part, and pressing through a mock-up |
| `tools/screens.mjs`, `tools/screen-readings.mjs`, `tools/known-faults.mjs` | The list of screens, how each check reads one, and the counting against `known-faults.json` |

## Drawing the screens

```sh
node design/tools/mockups.mjs                    # every screen
node design/tools/mockups.mjs bookings-class-list  # the screens whose name, folder or entry matches
```

Each is written to `.kim/mockups/<folder>/<name>.html`. A designed screen gets an entry in
`mockups.json` in the pull request that adds it: its `folder` and `name`, the view, the fixture and
the state it is drawn in, the width, and for a staff screen the shell it sits in (one of `shells`
by name, with what is open in it). Copy the entry of a screen of the same kind. The fixtures are in
`apps/screens/previews/frames`, and beside the view for a screen that is not wired yet
(`apps/screens/waiting`).

To show a change left the screens alone, draw them before and after and compare the pages.

## Checking the screens

```sh
node design/tools/screens-check.mjs                  # every screen
node design/tools/screens-check.mjs library-phone    # the screens whose name, folder or entry matches
node design/tools/screens-check.mjs --all            # and the known faults, screen by screen
node design/tools/screens-check.mjs --update         # after fixing one: takes it off the list
```

It draws every screen in `mockups.json` and reads it for four things:

| Check | What fails |
| --- | --- |
| Contrast, in light and in dark | Text under 4.5 to 1 against what is behind it, or 3 to 1 for large text (axe-core) |
| Targets, on a screen 440 wide or less | A control with less than 44 by 44 to press. The extra room a control has round it (`hitSlop`, a label, a pseudo-element) counts. A link inside a sentence does not |
| Text | Words sliced or cut off at an edge, run out of the box drawn round them, or off the side of the screen; and a heading, label, button or tab shortened to "…". Another field may end in "…" (U48) |
| Filled in | "undefined", "NaN", "null" or "[object Object]", drawn or only read out by a screen reader: the fixture leaves out something the view needs, or the view was handed the wrong thing |

**The known faults.** `known-faults.json` counts each fault by the view that draws it. One more than
its count fails, and so does one fewer until `--update` lowers the count, so a fault that is fixed
stays fixed. `--update` never adds a fault or raises a total. Rows drawn by the same code count once,
and a screen drawn in several states counts its worst one, so a longer list or a new state of a
screen with an old fault passes. Each variant of a shared part counts, so a new variant with an old
fault is a new finding.

**In CI** the Screens job runs this and the parts check, on a pull request when the change can alter
a drawing (`scripts/ci-screens.mjs`) and every night.

**What they do not see**, so the review looks for it:

- a screen, or a state of one, with no entry in `mockups.json`, and what is below the bottom of a
  long page's picture;
- text over a picture or partly under something else: axe cannot decide, and the run says how many;
- the app itself: the drawings use sample data and a drawn copy of the staff shell, and a phone app's
  screens are drawn in the browser, not on a phone;
- a new fault that looks like a known one on the same screen: the same colours, or the same size of
  control, drawn by the same code or in a state with fewer of them than the worst;
- a line of words wholly past an edge, a placeholder cut short, a control half covered by another, and
  small links in a row with a "·" between them;
- how a brand's own font fits: Ghetto Movement's headings are in Impact, which the repository does
  not have, so each computer draws them in what it has;
- the contrast of icons, borders and the edges of controls;
- the phone parts in dark, drawn alone (their screens are read in dark);
- whether the right words are there, the right field is the one that shortens, and the layout is the
  agreed one.

## Checking the parts

```sh
node design/tools/parts-a11y.mjs                 # every web part, light
node design/tools/parts-a11y.mjs --dark          # in dark
node design/tools/parts-a11y.mjs --native        # the phone parts too
node design/tools/parts-a11y.mjs Button Badge    # these parts
node design/tools/parts-a11y.mjs --check         # all of them against known-faults.json, as CI does
node design/tools/parts-a11y.mjs --update        # after fixing one: takes it off the list
```

It draws each variant and reads it for names, roles, ARIA and contrast (U23). A variant, or another
part in a file that has one, is added to `parts.json` too. A finding that comes from
drawing a part alone (a checkbox with no label round it) is recorded by its rule in the part's
`meant`, with the reason. What is left is a part to fix, or a sample in `apps/screens/parts` that
gives a control no name; `known-faults.json` holds those there already are. The tools need the
install and Playwright's Chromium, so they run in CI's Screens job and not in `pnpm lint`.

## Themes

Themes are shared by the web and the phone at every level (the owner, 2026-12-09):

- **The default (Composable OS):** the phone and the web are themed the same.
- **A product (Tradies, Gym):** one product theme for its web and its phone apps.
- **A customer (Ghetto Movement, and any later gym):** may choose its own theme, and it applies to
  the web and the phone alike.

Each is one brand in [`tokens/tokens.css`](tokens/README.md), with a light and a dark set. Both
platforms read the same roles: the phone's `background` is `background`, `text` is `foreground`,
`muted` is `muted-foreground`, `onPrimary` is `primary-foreground`, `danger` is `destructive`, and
the tab bar's `chrome`, `chromeText`, `chromeMuted` and `chromeCurrent` are `topbar`,
`topbar-foreground`, `topbar-muted-foreground` and `slice-current`.

Some phone roles have a value of their own, each for a reason:

- `surface`: the ground of a phone card or field. For Tradies and Gym it is `muted` in light and
  `card` in dark; for Ghetto Movement it is `card` in both.
- `chromeBorder`: the tab bar's edge. Ghetto Movement's dark one is a solid grey, where
  `topbar-border` is white at 10%.
- `buttonBorder`: the outline of a quiet phone button, which only some brands draw.
- `primaryText`: the brand's colour for words. It is `primary-ink` for Gym and Ghetto Movement, and
  not for Tradies.
- `dangerText`, `dangerSurface`, `successSurface`, `info`, `warning`: the web has no role for these.
  They are the same in every brand.
- `chromeCurrentText`: the open tab's label. It is `slice-current`, except for Gym, whose orange is
  too light for words on its white bar: there it is the words' own colour.
- `markInk`: the web's `mark-ink`. It is `primaryText` except for Gym, whose dots and hearts are
  orange and whose words are not.
- `chart`: a chart's line on the phone. It is `primary`, except for Gym, where it is `chart-1`.
- `child`: what is a child's in a parent's calendar: a dot and their name.
  The web's is `kind-violet`.
- `scrim`: behind a phone sheet, 30% in light and 60% in dark. The web's `overlay` is 50%.

What a customer's theme cannot change: the map's colours apart from the route, the status colours
(`destructive`, `success`, the `kind-*` colours), and a logo, which is a picture. One exception: a
brand whose own colour is close to the dark red sets `dark-destructive` and its three tints, so an
error is never read as the brand. Gym does; every other brand keeps the default's.

## A product's theme

A product names its staff theme once, `theme` in `products/<id>/product.ts`. The staff app's server
writes it as `data-brand` on `<html>` and loads `design/tokens/tokens.css`, and a client's phone app
names it in its `brand.ts` (ADR 1041, amended 2026-12-11). A product without a theme of its own uses
the default.

- **A new brand:** copy the `[data-brand="…"]` block of the nearest one in `tokens/tokens.css`, name
  it, and change what the brand changes, each value naming a raw one (add the raw one first if it is
  new). Say whose it is with `--brand-of`: `"product"` when a product may name it as its `theme`,
  `"client"` when it is one client's own. Then run `node design/tools/native-brands.mjs`, which
  writes the phone's colours and the list of themes a product may name
  (`packages/product/src/themes.ts`). A theme named with a word `scripts/check-industry-words.mjs`
  refuses is also allowed for that file in `scripts/industry-words.mjs`. No part or screen is coloured by hand for a
  theme.
- **Text on the brand colour** is `primary-foreground` (`onPrimary` in the phone apps) and must
  reach 4.5 to 1 on `primary`. A brand colour too light for words on white (the Tradies yellow is
  1.2 to 1) is a fill or a mark only: links, the radio dot and a ticked box's edge take
  `primary-ink`, which such a theme sets to its ink.
- **The frame of the app** has its own roles, so a theme can darken it and leave the page light:
  `sidebar-*` and `sidebar-current` (the bar beside the open place), `topbar-*` and `slice-current`
  (the line under the open slice), and in the phone apps the `chrome` roles for the tab bar.
- **The open place and what waits** have roles too: `tab-current` is the line under an open tab,
  `side-count` and `side-count-foreground` the count beside an area of the side menu, and
  `topbar-ring` the focus ring on the frame's colour.
- **A small mark with no words on it** has a role apart from the fill, so a theme's buttons and its
  accent can be two colours: `mark` is a progress bar, a chosen edge or an unread dot, and `mark-ink`
  a dot, a star or a heart on the page, where a fill may be too light to be seen. Anything with a
  word, a number or a tick on it is `primary`. A theme that sets neither gets its `primary` and
  `primary-ink`.
- **Attention as words** on a page is `attention-ink`. It is `attention`, except for Gym, whose
  attention colour is the orange: there it is the warning's.
- **The lead card** of a home and the top of a sale page are `hero`, with `hero-foreground` for the
  words and `hero-mark` for the small label and the arrow. A theme that does not set them gets its
  `primary` pair.
- **The dot beside a slice** is `attention`: the slice has something waiting. The warning box takes
  `warning-bg`, `warning-border` and `warning-foreground`. A screen has one warning colour (U49),
  the `destructive` red, and it marks one fact once: the row that needs the person. The dot is a
  different fact from the row's mark, so a theme with one warning colour does not draw it in that
  colour.
- **A theme is more than colours.** It also sets the face, weight and case of a title and the
  corners: `heading-family`, `heading-weight`, `heading-case`, `button-radius` and `brand-radius-*`,
  for the web and the phone apps alike.
- **The gym product's theme** is the `Gym` brand: near black (`#141414`), white and off-white
  (`#f5f5f3`), with orange (`#ff6b2c`) as a small accent. Whatever carries a word, a number or a tick
  is near black with white on it: the main action, a count, the lead card. In dark it is off-white
  with near black on it, and the lead card is a raised dark grey (`#2a2a28`). Orange is for marks with
  no words on them: the open place, progress, focus, a chosen edge, a dot, an icon. It is words only
  on the lead card, and there it is `#ff7a40`. On a light ground the marks are `#f85616`, because
  `#ff6b2c` is 2.8 to 1 on white and a mark must reach 3 on the page (2.5 on a progress bar's grey track, where the count is in words beside it). Charts are indigo. Warnings stay amber and errors red; the
  dark red is pinker than the other brands', to stay clear of the orange.
- **A client's brand** is named for the client: `Ghetto Movement` is the first gym's, used by its
  member app and website. The staff app never takes a client's brand. The gym themes are described
  in [`apps/gym/README.md`](apps/gym/README.md).
- **The Tradies theme** is hi-vis yellow (`#ddf924`, words on it `#171613`) on a charcoal sidebar,
  top bar and tab bar (`#171613`, in dark `#070604`), with warm greys. Its `attention` is its brand
  yellow, so red is left to the row.

### Text colours reach 4.5 to 1

A new text colour is checked against every ground of every brand, light and dark, before it is a
role. Two were changed for this on 2026-12-09, and lighter values must not come back:

- `muted-foreground` in the default light theme is #686868. #737373 is 4.74 on white and 4.34 on
  `muted`, where chips and table heads put it.
- `destructive` in light is #c9000a in every brand, the lightest red of that hue that reaches 4.5 on
  every brand's grounds and red tints. Red words are `destructive`; there is no second red.

### A control on a phone is 44 by 44

A control keeps its look and grows its box. The shared parts have a phone size (`size="touch"`, and
`size="icon-touch"` for an icon button); a screen uses that and never sets a height by hand.

## Charts

A chart is drawn from the chart parts (`packages/ui`, Charts) and follows the `dataviz` skill:

- The form is chosen before the colour. One colour, the theme's `chart-1`, which follows the brand
  in light and dark; the dark ink only for "now" or "all"; words and numbers in the text colours.
  Red stays for a fault.
- A reference is a tick or a grey bar, never a second colour. A bar starts at zero. No second axis,
  no grid, no 3-D. A key when a chart has two series or a tick.
- Where the shape is what is read (a program, a person or a coach against a balance), a
  `RadarChart` leads and the bars or table sit under it as detail. The actual shape is filled
  `chart-1`, what it is held against is a dashed ink outline, and an earlier period is a solid
  outline in `chart-2` (grey is lost under the filled shape).
- A second measure on a bar chart is an ink line over the columns with its own numbers, never a
  second axis.
- Charts sit on their own view or page (the gym's Picture view), not beside a form. On a desktop
  page two charts that are read together share a row; a grid or a list with the columns to fill the
  page takes the whole row.
- A list of shares is sorted largest first, with zeros last. Shares are worked out from the counts
  the page shows, so every chart of the same thing agrees.
- A bar that compares two amounts is drawn to scale: the limit's share of the bar is the limit's
  share of the cost.

## Parts for a document a person builds

The gym's program builder is made of these parts, and another product's builder (a quote, a
checklist, a course) uses the same ones. The web parts are in `packages/ui`
([its README](../packages/ui/README.md), Builder parts and Charts), the phone's in
`blocks/native-base`.

| Part | What it is |
| --- | --- |
| `ContentsGroup`, `ContentsRow` | The contents list down the left: a heading and the rows under it |
| `OutlineGroup`, `OutlineRow`, `OutlineSubRow`, `OutlineText`, `OutlineBody` | The document: a heading with its rows, a row (label, name, tag, facts, a note, and anything under it), a row under a row, a line of free text, and a body for anything else under a heading |
| `StepTrack`, `Step` | A ladder of steps: done, current, planned |
| `SetLine`, `SetCell` | A row of small cells to read and change numbers |
| `SidePanel`, `PanelGroup`, `PanelRow`, `PanelStack`, `PanelText`, `PanelNote` | The panel that opens on a selection, and what goes in it |
| `ToCheck`, `ToCheckItem` | What a draft still needs, each with where, what and the action |
| `PlanGrid`, `PlanTop`, `PlanHead`, `PlanColumn`, `PlanRow`, `PlanCell` | Rows against columns (items against weeks) |
| `InlineEdit`, `InsertPoint`, `StatusText` | A name edited in place, the place a new row goes, a quiet line of state |
| `AssistantMessage` | What was asked of the assistant and what it answered, with an action under the answer |
| `Bar`, `Tick`, `MeasureRow`, `LegendKey`, `BarColumn`, `BarChart`, `BarCell` | The chart parts (Charts, above) |
| `SessionItem`, `SetRow`, `StepTrack`, `Step` on the phone | The member's session in the app: an item that opens, a set to log, a ladder |

## What the designs settled

The rules for every screen are in [`docs/ui-rules.md`](../docs/ui-rules.md) and
[`docs/screen-standards.md`](../docs/screen-standards.md). These came out of drawing the Tradies and
Gym screens and hold for a new one.

**The sample story**

- A product has one sample story, `apps/<product>/story.md`: its people, places, days, numbers and
  words. Every mock-up and fixture shows it (U13), and a new person or number goes into the story
  first. Staff and customer screens of one flow show one event: the same class, time and people.
- The screen behind a dialog shows the state before the dialog's action. A phone's clock is just
  after the latest time its screen calls today.
- A screen is drawn at the widths it is used at: 1280 and 390 for a staff screen, 390 for a phone
  app, and 320 by 568 and 430 by 932 where something is fixed to the bottom.
- Each office flow's main state is also drawn in dark, at desktop and phone. A document the customer
  receives has no dark.
- A state of a screen is that screen with one thing changed: the same tabs, signed-in person and
  clock, unless the state is about one of them.
- A review opens every picture at full size, one screen at a time.

**Words and figures**

- Under a page's title goes a line of identity or nothing ("Client program · Nina Kowalski · version
  2"): never a sentence, and never a count of what the page lists.
- A count of none is not drawn. The empty state says it once: a title and at most one line of fact,
  never an explanation of the feature, and no button when the page's header holds the action.
- A fact's label says what was measured and its value is the figure alone ("Heaviest 5, back squat"
  and "67.5 kg"). A field's label sits over it and is never in its value.
- Money is written with its cents wherever it is quoted, approved, invoiced, owed or paid. A limit
  is the round figure a person set ("Limit $500").
- On a phone no name or reference breaks across lines: a dated title uses the short date, and a
  reference or phone number is written so it does not split.

**Buttons and actions**

- A screen has one filled button, its main action: on a record page, the header's, top right. A list
  page with an item open has the page's action in its header and the item's in its pane.
- A row carries a button only when the row itself shows everything the button will do ("Mark sent"
  on a packed order). Anything that says something to a person, or needs what happened earlier to
  judge, is done from the opened item, with the next step prepared and sent in one press (the
  owner, 2026-12-08).
- An opened item's finishing action is the last thing in its pane or sheet: right-aligned in a pane,
  stacked full width with the filled button first in a sheet or on a phone. A quiet action on the
  item ("Call") sits top right in the pane's heading. No button sits part-way down.
- A main button that cannot be pressed yet says what is left to do in its own words ("Count 3 more
  parts"), and no line above it says it again. In a form the button stays active and the message is
  at the field.
- An alert's button is inside the alert. An error is stated once, beside what caused it.
- A row that opens something carries the chevron, whether or not it shows a value.

**Layout**

- Cards in a row are one height (U50), and so are the cells of a grid row: a shift, a day away and
  an empty day are one part in three states. In a list every row carries the same facts in the same
  columns.
- A list's fact columns are as wide as their longest real value; the title takes what is left (U48).
- On a phone nothing runs off the side. A row of filters wraps, a table drops the column its marks
  already say, and a header's title wraps before it pushes the action off. A record's tabs that do
  not fit go under "More".
- On a desktop an opened item sits beside its list; on a phone it is its own page. Such a flow is
  drawn with nothing open and with an empty list too (U47).
- A sheet or dialog dims the whole window, the top bar included, with its close button in the
  corner. A question that must be answered has no close button.
- A toast has a strip of its own at the bottom, above the main button and the tab bar, and covers no
  row, button or title (U45). Its "Undo" is an underlined word.
- Content that scrolls under a fixed footer stops at a line, with the page colour behind the footer.
- A selected tab has one look at each level: slices and tabs are underlined, a switch between views
  is a `ToggleGroup`, and a phone's tab bar has a line above the current tab. A pill is never a tab.
- A place's tabs fit at 320 with every label in full (U46), and a label does not repeat the place's
  name: under Invoices the tabs are "To send", "Unpaid" and "Paid".
- The staff top bar on a phone holds the menu button, the business's name and the bell. Search,
  Build, Ask AI and the person's menu are in the drawer, so the name is not cut at 320. A top bar
  holds the longest name in the story at its narrowest width; where space is short, the search
  narrows first.
- A stepper's step is named for its stage ("Approval", "Work"), not as a thing done.
- On a kiosk, a statement is 64 and a step where the person types is 40. A long headline wraps.
- An empty period keeps its way out: an empty week still has "Previous week" and "Next week".

**Marks and pictures**

- A mark that only says "done" is neutral (`muted-foreground`). `attention` is for what needs
  someone, `primary` for what is open or selected. Good news uses the check mark, not the alert one.
- A picture a person chooses from is drawn in full, ticked or not; one left out is never faded.
- A paper the customer receives stays light in a dark screen. A business's letterhead is one part,
  so an invoice and a job report carry the same head and no footer repeats it.
- A preview of another app inside a screen is that app's own screen, not a drawing of it.
