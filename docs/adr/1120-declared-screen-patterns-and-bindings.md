# ADR 1120: Declared screen patterns: a binding per object, a hand-written block as the exception

Status: accepted, 2026-12-03. Agreed with the owner in an interview that day; its plan and mockups
are `.kim/plans/2026-12-03-screen-patterns-as-bindings-amends-stage-86.md` and, in `.kim/mockups/`, `the-patterns-and-their-slots.html`,
`one-queue-two-bindings-faults-and-leads.html` and `a-board-binding-jobs.html`. Extends ADRs
[1080](1080-slices-object-roles-and-words-in-files.md) and
[1081](1081-tailored-screens-primitives-shared-patterns-chosen.md), each with a dated note, and
amends [stage 86](../stages/86-slices-and-roles.md), U33 to U35 in
[`docs/ui-rules.md`](../ui-rules.md) and [`docs/screen-standards.md`](../screen-standards.md).
Neither ADR is reopened.

## Context

The owner is composing products for more kinds of business (trades, insurance, law) from the same
packs. An architecture review of 2026-12-03 found that screens are the largest cost of a new
domain. Rostering's and Programs' screens are 6,000 lines or more each. Jobs, Equipment, Leads,
Offers and Deals have no designed screen at all. Every screen is agreed by one person.

ADR 1081 forbids the cheap path (a screen made from an object's fields) outside set-up lists, and
names a short list of patterns (U35). Stage 86 steps 1 and 2 went part of the way to data
(ADR 1082, PR #650): an object declares its `queue` (what waits)
and its `act` depths (what is done in place and on a sheet), and the shared parts exist (`Queue`,
`Library`, `RowAction`, `ItemSheet`, then `WorkRow`, `WeekCalendar`, `Tick` and `Thumbs`). Two
things are still not declared:

- **What a row shows.** The list drawn from the role works it out: the title field, the select
  fields its actions' `when`s name, the days it has waited. A library offers a filter for every
  select, relation and yes/no field. That is the generic screen in a better shape.
- **The screen itself.** Shop's orders to send and Bookings' timetable are hand-written pack
  screens over the parts. Every other slice would hand-write its own the same way.

## Decision

### 1. Each named pattern is one shared component with typed slots

The patterns are the queue, the board, the library, the catalogue, the calendar with its roll, the
record page, the set-up page and the sell editor. Each is put together from the shared parts
stage 86 steps 1 and 2 built, and none of those parts is designed again. Each owns its layout,
its phone layout, undo, live updates, accessibility, loading and errors. Its slots, their limits and what each takes are
listed in [`docs/screen-patterns.md`](../screen-patterns.md).

### 2. A pack declares a binding per object

`ObjectSpec.bindings` holds at most one binding for each pattern. `queue` and `act` stay as ADR
1082 made them: what waits, and what is done to it. A binding fills the rest of the pattern's
slots by name: the line that answers the job's question, what a row shows, the one thing that
needs attention, the filters, the empty state, the density, and a read tool where a row needs
more than fields. `act` gains `more` (other actions, under More); nothing else in ADR 1082
changes.

An object's role (ADR 1080) says which pattern it must have: a `work` object a queue or a board, a
`library` object a library, a `sold` object a catalogue and its sell editor, a `scheduled` object
a calendar with its roll. In place of a binding it may name a hand-written block and say why.

### 3. A binding is a design decision written as data, not a generic screen

The line against the generic screens ADR 1081 rejects is kept by five things:

- **Nothing comes from the field list.** Every slot is filled by name. There is no "all fields",
  no default and no fallback. A required slot left empty fails `cos ext check`.
- **The slots are few and limited.** A row has a title, a line and three facts at most. One action
  in place for each state and a sheet that asks only what its tool takes, as ADR 1082 has them.
- **A binding cannot lay out or style.** No columns, widths, colours, sizes, formulas or
  conditions beyond a state or one value. Colour comes only from the binding's attention rule;
  an option's colour is not drawn.
- **A slot takes a field, a field one relation away, or a key from a read tool the pack writes.**
  What is not a field (what is in an order) is shaped by a tool, not by an expression.
- **The nine tailoring tests (U34) apply to every binding.** The check enforces tests 1, 2, 3, 4,
  6, 8 and 9. The binding states its density (test 5). The pattern holds test 7. The owner judges
  the result.

### 4. The board is an eighth pattern

A `work` object with `stages` may bind a board: its open stages as columns, a card, a drag as the
move, and a sheet for a stage that needs a fact. Stage 86 had already given Deals "the board by
stage". Jobs, and later matters and claims, use the same one.

### 5. The owner agrees a pattern running, and a binding from pictures

- **A pattern** is built with one worked binding and agreed in a `kim review` of the running
  screen, as ADR 1081 says.
- **A binding to an agreed pattern** needs no mockup interview and no running review. It shows in
  the component workbench (stage 88, ADR 1110) as a part of its own, drawn from the pack's sample
  rows at the workbench's four widths, with the check's table of the nine tests. The owner
  approves it there, many bindings in one sitting, and the workbench marks it stale when it
  changes. He still sees every screen before it merges.
- **A hand-written block** keeps the whole process of stage 86: the interview with mockups, the
  build, the running review.

**Amended 2026-12-08** (the owner, in an interview of 2026-12-07; its plan is
`.kim/plans/2026-12-07-design-up-front-in-figcraft.md`): the component workbench is dropped, and
screens are designed up front in FigCraft ([`design/README.md`](../../design/README.md)).

- **A binding to an agreed pattern** is agreed as a frame in FigCraft, drawn from the shared
  parts' components with the pack's sample rows, before it is built. The frame takes the place of
  the workbench approval. Nothing marks a frame stale: a change to a binding he has agreed (a
  different fact, another action) changes its frame, and he agrees it again.
- **A hand-written block** is agreed as a FigCraft frame too, in place of the interview's mockup.
- **A pattern** is still agreed running, once.
- An agreed frame is the design the build must match. He still passes every built screen in a
  `kim review`, checked against its frame.

### 6. A slot or an option is added only with the owner's agreement

`docs/screen-patterns.md` is the list. A lint fails when the code has a pattern, slot or option
the list does not. A new one needs two objects that want it, the owner's yes and a dated line in
the list. The kinds in decision 3's third point are never added. A screen that does not fit is a
hand-written block. A new pattern is the owner's decision, built with one worked screen and
reviewed running (U35).

### 7. A product may change a binding's words and its order, nothing else

- **Words:** a product's message file overrides any message key a binding names, and its glossary
  changes the terms (stage 86 Part H, ADR 1083). A law product's Jobs board reads "matters".
- **Order:** `BindingOverride` (in `@composable-os/sdk`) reorders a binding's facts, filters, tabs
  and sections, and a queue's sort. A list given in an override must hold the same items
  or fewer optional ones; it never adds one.
- **Not** the slots, the actions or the pattern. A product that needs those asks the pack for a
  slot, or is a different screen.
- The product's field that holds overrides is the product spec's (stage 91). A place's tab names
  an object as today (`<pack>.<object>`), which opens the pattern its role gives, or
  `<pack>.<object>:<pattern>` for another.

### 8. A business does not edit a binding

Bindings are not in the builder (ADR 1090) and are not a setting. A business's own extension
declares bindings for its own objects, as a pack does, and they pass the same check.

## Consequences

- Stage 86 gains seven steps (11 to 17). Steps 1 and 2, built, are unchanged; the slice steps (3
  to 8) declare bindings where a pattern fits. No step is renumbered.
- The row a `work` list works out from the fields, and a library's filter for every field, stay
  only for objects still waiting for a binding (`WAITING_FOR_BINDING`, a list that only shrinks).
- Shop's orders to send and Bookings' timetable, hand-written in step 2 and passed by the owner,
  are the pictures their patterns must match; each is then drawn from its binding.
- A tailored screen for a new object costs a declaration and a picture review, where it cost a
  block of several hundred lines, a mockup interview and a running review.
- Every domain inherits the patterns, so a weak pattern is weak everywhere. Each is agreed
  running before anything binds to it, and fixed once for all.
- The packs with no screens (Leads, Deals, Offers, Equipment, Jobs) get theirs as bindings.
- The roster, the program builder and the timetable's editing stay hand-written.

## Rejected

- **Screens derived from fields with overrides** (Frappe, Twenty). It is the generic screen again:
  the default needs no decision, so nobody makes one.
- **A layout language in the binding** (regions, columns, components by name). It is a page
  builder, and each screen would need the full design review again.
- **Bindings in the product.** A pack knows its object, its tools and its states; a product knows
  its words. A binding in each product would be written once per product and drift.
- **No owner review of bindings.** He agreed a lighter review, not none.

**Amended 2026-12-23** ([ADR 1830](1830-figcraft-is-retired-and-every-view-is-hand-owned.md)):
FigCraft is retired. Where the note of 2026-12-08 says a frame, a binding and a hand-written block are
agreed as a mock-up drawn from the shared parts (ADR 1770).
