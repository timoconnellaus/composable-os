# @composable-os/ui

Shared [shadcn/ui](https://ui.shadcn.com) components (new-york style, neutral palette) and the
Tailwind v4 theme for every app UI. The list views (table, board, calendar, gallery) are the app's,
in `apps/app/src/components/views/` (ADR 1051).

Add a component from this directory with `pnpm dlx shadcn@latest add <name>`; `components.json`
points the generated imports at `@composable-os/ui/*`. Check the generated imports: the CLI can resolve the
`cn` helper to a bare `"cn"` package; it must be `@composable-os/ui/lib/utils`.

Import components as `@composable-os/ui/components/<name>` and the theme as `@composable-os/ui/globals.css`.

A new component, or a change to one's look, is agreed in a mock-up first, and the component's file
says which ([ADR 1770](../../docs/adr/1770-a-screen-is-built-from-the-mock-up-the-owner-agreed.md)).

Every app screen is drawn in Inter, bundled with the app (`@fontsource-variable/inter`, nothing
fetched from another origin), so it looks the same on every platform and matches the designs; the
client template's web and mobile apps start in Inter too (`native-base/theme.ts`'s `font.family`),
and a company may swap in its brand font. The marketing and docs sites keep their own font.

## The blocks' base layer

What a screen is built from, and the hand-written element each replaces:

| Part | In place of |
| --- | --- |
| `select` (`none="…"` for no choice) | `<select>` |
| `input`, `textarea` | `<input>`, `<input type="date">`, `<textarea>` |
| `checkbox`, `radio-group`, `switch` | `<input type="checkbox">`, `<input type="radio">` |
| `button` (`variant="link"`, `ghost`, `size="icon"`) | `<button>` |
| `table` (`scroll={false}`, ours, in a scroller of its own) | `<table>` |
| `field` (`Field`, `FieldLabel`, `FieldDescription`, `FieldError`, and `Form`) | a label, its control and its error line in a `div`; a `<form>` that checks its fields; "(optional)", an asterisk or `required` written by hand |
| `weekly-times` (`WeeklyTimes`, ours: one row per time with its days as buttons; `WeekdayButtons` for the days alone) | a select of days, or a list of days with a time each |
| `birth-date` (`BirthDate`, ours: Day, Month and Year) | a date input for a date of birth |
| `ages-pick` (`AgesPick`, ours: "+ Ages", then "For ages 6 to 12") | two number inputs for a youngest and an oldest age |
| `who-pick` (`WhoPick`, ours: Anyone, New people, Coming back, Locals… and what each needs) | a select or checkboxes for who something is for |
| `offer-price` (`OfferPrice`, ours: the usual price crossed out, the offer's, and what follows) | a struck-out price of its own |
| `let-past` (`LetPast`, ours: what the host refused in orange, an optional reason and "Book anyway") | a warning of its own that staff may go past |
| `side-dock` (`SideDock` around the page, `DockPanel` in it, ours; an `item-sheet` inside one docks too) | a sheet that hides the list, week or plan it is about: the page narrows instead, and a page under 960px wide gets the sheet |
| `toggle-group` (`type="single"` or `"multiple"`), `toggle` | a row of buttons whose variant follows what is chosen |
| `alert` (`variant="destructive"`, or `"warning"`, ours) | a bordered `role="alert"` box: a refusal or a notice with actions |
| `picker` (ours: several from a list of any length; a search beyond seven, U5) | a wall of toggling buttons |
| `address-field` (ours, ADR 1690: `AddressField` with `rules` and the host's `lookup`; the place inputs under it) | any box a street address is typed in: an `Input` with `autoComplete="address-line1"`, a row of line, city, state and postcode boxes |
| `item` (`ItemButton`, ours, for a row that is pressed; `asChild` for a link) | a bordered `<li>` or a `<button>` row |
| `empty` (`Empty`, `EmptyHeader`, `EmptyMedia`, `EmptyTitle`, `EmptyDescription`, `EmptyContent`) | a hand-built empty panel |
| `empty-state` (ours, on `empty`: `title`, `description`, `icon`, `action`) | a "No … yet" line |
| `button` `size="inline"` (ours) | a `<button>` styled as words in a sentence ("Try again") |
| `badge`, `tabs`, `alert-dialog`, `skeleton`, `separator`, `card`, `label` | their hand-rolled versions |

These components are also the web base layer a client app copies (`blocks/ui-*`, ADR 0424):
`node blocks/web-base.mjs` writes them from this folder, and `pnpm lint` fails when they differ.
A block needs a component that is not there yet: add it here (or take it from shadcn), name it in
`COMPONENTS` in `blocks/web-base.mjs`, run the generator, and add its preview
(`apps/screens/previews/ui-<name>.tsx`). Never write a component in `blocks/ui-*`, and never
hand-write in a screen an element one of these holds. `pnpm lint` refuses, in a web block or the
app, a hand-written `<select>`, `<textarea>`, `<table>`, `<input>` or `<button>`, a `<label>`, an
error line (`role="alert"`, or words in the destructive colour) or an `aria-pressed` button
(`scripts/check-shared-parts.mjs`), and a block whose `dependsOn` does not match its imports (`scripts/check-blocks.mjs`).

## A form's fields

One rule on every form ([`docs/screen-standards.md`](../../docs/screen-standards.md), E2; ADR
1317). A `Field` says its own `need`, and the mark, what a screen reader hears and the check all
come from it:

```tsx
<Form onSubmit={save}>
  <Field need="required" missing="Add a first name">
    <FieldLabel>First name</FieldLabel>
    <Input name="given" />
  </Field>
  <Field need="optional">
    <FieldLabel>Last name</FieldLabel>
    <Input name="family" />
  </Field>
  <Field need="optional" extra="Add email">
    <FieldLabel>Email</FieldLabel>
    <Input name="email" type="email" />
  </Field>
  <Button type="submit" disabled={saving}>Add</Button>
</Form>
```

- `need="optional"` writes "(optional)" after the label. `need="required"` writes nothing and
  must carry `missing`, the words shown when the field is missed, as an instruction made from the
  label ("Add a mobile number", "Choose a class"). No `need` is for what is not a question (a
  switch).
- `extra` keeps an optional field behind a link of those words ("+ Add email") until it is opened
  or holds a value.
- `Form` is the `<form>`. Its submit is never disabled for a missing field: pressing it with a
  required Field empty puts the caret in the first one and shows each one's `missing` under it;
  `onSubmit` runs only when nothing is missing. A button outside the form submits it by id
  (`<Button type="submit" form={id}>`).
- The Field reads its control from the page: `Input`, `Textarea`, `Select`, `RadioGroup`,
  `Checkbox` and `SearchSelect` need nothing more, and take `aria-required`, `aria-invalid` and
  `aria-describedby` from it. A control of a screen's own spreads `useFieldControl()` and says
  `data-field-value="empty"` or `"filled"`, or the screen gives the Field `empty`.
- A form drawn from a schema makes `missing` from the label: `missingWords(label)` or
  `missingWords(label, "choose")`, from `@composable-os/client`.
- On a phone, `blocks/native-base` has the same: `Field` takes `need`, `missing` and `extra`,
  `Form` takes `onSubmit`, and `<Button label="Save" submit />` is its button.

`pnpm lint` refuses `required` on a control and a need written by hand ("(optional)",
"(required)", an asterisk in a label).

## An address

One field wherever a person types a street address (ADR 1690):

```tsx
<AddressField
  need="required"
  value={address}
  onValueChange={setAddress}
  rules={ADDRESS_RULES}
  lookup={addressLookup}
  businessCountry={likelyCountry}
/>
```

- `value` is the one shape: `line1`, `line2`, `city`, `region`, `postalCode`, `country`, a part
  not given being `""`. A screen whose store names a part another way maps it there.
- `lookup` is the host's (`address.suggest`, `address.pick`): `addressLookup` from
  `#/lib/address-lookup` in the app, `addressLookupOf(api)` from the `ui-address-field` block in a
  client app. Left out, or when the host has none, the address is typed; nothing else changes.
- `rules` are the host's countries, states and postcodes: `ADDRESS_RULES` in the app,
  `openAddressRules(countries)` in a client app, which does not hold the lists.
- `need="required"` asks for a first line and a country. `without` leaves out parts a record does
  not keep.
- A record's address is declared on the pack's field (`format: "address"`, `addressFields`) and
  the app's forms draw this field for it.

`pnpm lint` refuses a street address typed into any other control.

## Texts

A text is drawn only by `conversation` (`Conversation`, with `MessageBubble`, `ConversationHead`
and `Chat`) and written only in `message-writer` (`MessageWriter`: emoji, details, saved messages,
the count, and the line that replaces the box when the person cannot be texted), stage 98,
ADR 1320. Both draw what they are given: the caller counts with the typed client's `measureText`
and the host decides every send. A screen places the `web-conversation` block (`PersonTexts`,
`TextsInbox`, `SavedTexts`, `TextCheck`), which joins them to the host. They were agreed as HTML
mock-ups.

## Page widths

A page is wide, standard or narrow by its kind ([`docs/screen-standards.md`](../../docs/screen-standards.md),
Page widths; ADR 1316). `PageLayout` takes the one `width` and has no default; its header, body
and save bar all read it. A page outside the frame takes `pageWidthClass(width)` from
`components/page-layout`. `pnpm lint` refuses a width written by hand in a web block or the app
(`scripts/check-page-widths.mjs`).

## Charts

A chart on a screen is drawn from the chart parts
([`design/README.md`](../../design/README.md), Charts): `bar-chart` (`Bar`, `Tick`,
`MeasureRow`, `LegendKey`, `BarColumn`, `BarChart`, `BarCell`), `heat-map` (`HeatCell`),
`radar-chart` (`RadarChart`, with `RadarMark` for its key) and `line-chart` (`LineChart`, with
`LineMark` for its key, and `ChartPair` for two charts side by side). The screen works out each
value's share of the scale (the value over the largest) and passes it as `share`, so every bar starts at
zero; the parts draw it and say it: each figure is also there in words, a `BarChart` is a named
list, and a `RadarChart` (up to three shapes: `current`, `earlier`, `intended`) carries its
figures as a table for a screen reader. They are plain elements and SVG, with no chart library;
`chart` (shadcn's, on Recharts) stays for the dashboards' charts.

## Builder parts

A builder (the gym's program builder; a quote, a checklist or a course the same way) is made of
these parts: `contents` (`ContentsGroup`, `ContentsRow`), `outline` (`OutlineGroup`, `OutlineRow`,
`OutlineSubRow`, `OutlineText`, `OutlineBody`), `step-track` (`StepTrack`, `Step`), `set-line`
(`SetLine`, `SetCell`), `side-panel` (`SidePanel`, `PanelGroup`, `PanelRow`, `PanelStack`,
`PanelText`, `PanelNote`), `to-check` (`ToCheck`, `ToCheckItem`, which stacks on a phone),
`plan-grid` (`PlanGrid`, `PlanTop`, `PlanHead`, `PlanColumn`, `PlanRow`, `PlanCell`),
`inline-edit` (`InlineEdit`, `InsertPoint`, `StatusText`) and `assistant-message`
(`AssistantMessage`). A row or cell is a button only when it is given a press (`onPress`,
`onAction`, `onMore`); without one it is read, and holds no button. `SetCell` and `InlineEdit`
are typed in where they stand (`onValueChange`): Enter or leaving the field keeps what was typed,
Escape puts the old value back. An icon button's name for a screen reader is the caller's words
(`moreLabel`, `closeLabel`; "More" and "Close" when it gives none).

Two shadcn parts gain a place of ours for a slot the library draws: `AlertAction` (what a person
can do about an alert, under its words) and `SheetBody` (a sheet's content between its header and
footer, which scrolls).

A part's own element takes the rest of its element's props (an `id`, a `data-cos`, an
`aria-label`). What a part is, its element says: a heading is a real `h1` to `h4` and the page
chooses its level by a prop, a list is a list, and a landmark, a button and a link are their own
elements (U23). No heading sits inside a button. A part with a link takes the link component in its `link` prop (the app gives its router's; an anchor without), so nothing
here imports a router.

An element's name (ADR 1331, `data-cos="kind:key"`) is passed through to a part's own element
untouched, as its other props are: the screens that draw from metadata write it with `named`
(`src/lib/cos-name.ts`: `named("field", "bookings.series.staffMember")`), and `nameChain` reads
an element's chain of names, the screen first. A part never writes a name of its own; it writes
`data-slot` and `data-variant`, which say which part it is. A new `data-testid` is refused
(`scripts/check-test-ids.mjs`).

`pressable` (`Pressable`, `PressProps`) is the pressed layer of a part, and `useEditInPlace` (`src/hooks`) the typing in place; a
screen uses the parts, not these. `page-header` holds `PageCount`, a page's count beside its title.

Money, dates and clock times are written with the display helpers (`formatMinor`, `formatDay`,
`formatClock` and the rest, `packages/sdk/src/display.ts`, from `@composable-os/client`), never a
formatter of the screen's own: `pnpm lint` refuses one (`scripts/check-display.mjs`).

The hooks a block may use are `src/hooks` (`useForgetOnLeave`: forget what was typed or shown when
the page is left; `useScrollFocus`: a scroller a keyboard reaches while its content runs past it,
as `table` and `scroll-area` do), written to one block, `ui-hooks`, from `HOOKS` in `blocks/web-base.mjs`.

## Usable by everyone

What the parts do for U23, so a screen does not have to:

- **Motion.** The theme stops every animation and transition for a person who asks their device
  for less motion (`prefers-reduced-motion`, in `styles/globals.css`). The client template's
  `styles.css` does not have the rule yet.
- **A name for every control.** A part that draws a control with no words beside it takes the
  name from the screen: `closeLabel` on `DialogContent`, `SheetContent` and `SidePanel`, `label` on
  `SidebarTrigger`, `checkboxProps` on `DataTable`, `DataTableRow` and `Photo`. An `OptionCard` is
  a label, so its radio or checkbox is named by the card's own words. A `TaskRow`'s checkbox is
  named by the task's title and a `SettingSentence`'s control by its sentence, unless the screen
  gives an `aria-label`.
- **A term with its value.** A `DetailItem` is read as a term and its value wherever it stands. Put
  a run of them in a `DetailList`, not a `dl` of your own, and they are read as one list.
- **Scrolling by keyboard.** A `Table` wider than its place and a `ScrollArea` take focus while
  their content runs past them.
- **The check.** `node design/tools/parts-a11y.mjs` reads every part's variants with axe-core,
  and CI fails on a finding that is not a known one
  ([`design/README.md`](../../design/README.md)).
