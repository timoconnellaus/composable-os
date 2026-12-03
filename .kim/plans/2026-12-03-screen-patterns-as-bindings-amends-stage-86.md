# Screen patterns as bindings (amends stage 86)

**Agreed by the owner, 2026-12-03** (each as recommended):

1. The faults queue, the leads queue and the jobs board read as tailored: go ahead with bindings.
2. The board is an eighth named pattern (U35).
3. A binding to a pattern already agreed is reviewed in the workbench, in batches, at four widths, from sample data. A pattern is agreed running; a hand-written block keeps the full process.
4. A new slot or option needs his agreement, recorded in one list (`docs/screen-patterns.md`). A screen that does not fit is a hand-written block.
5. Stage 86 steps 1 and 2 stay as built; steps 11 to 17 are added, and the slice steps use bindings wherever a pattern fits.

The record is ADR 1120 and stage 86 Part K.

**The idea.** Each named pattern (U35) is one shared component with typed slots. A pack declares, per object, how it fills them: a **binding**. A hand-written block stays for screens that do not fit (the roster, the program builder).

**Why it is not the generic screen ADR 1081 rejects.** A generic screen is worked out from an object's fields, so nobody decides anything. A binding names every slot by hand, has no defaults, is checked against the nine tailoring tests, and you review it once.

## Decided by the spec (open to override)

- Stage 86 steps 1 and 2 are built (PRs #650 and #649) and are not changed. `queue` (what waits) and `act` (what is done in place and on the sheet) stay as built. A binding adds what they leave out and what step 1 works out from the fields today: what a row shows, the line at the top, the filters, the empty state.
- The patterns are put together from the parts those steps made (Queue, Library, RowAction, ItemSheet, WorkRow, WeekCalendar, Tick, Thumbs). None is designed again.
- A slot takes a field, a field one step away, or a value from a tool the pack writes. Never a formula, a column, a width, a colour or "all fields".
- Fixed limits: a row has a title, a line and three facts at most; one in-place action per state; five tabs on a record page.
- Colour comes only from the binding's "attention" rule. Option colours are not drawn (U34.8).
- A product may change the words (in its message file) and the order. Not the slots, the actions or the pattern.
- A business cannot edit a binding in the builder. Bindings belong to packs and products.
- The sell editor keeps stage 84's own declaration; it only comes under the same review.
- A screen that fits no pattern is a hand-written block with the full process, never a new option squeezed into a pattern.
- Bindings are reviewed in the component workbench (stage 88): each binding shows there at four widths, drawn from sample rows, and you approve it as you approve a part.

## How stage 86's steps change

Steps 1 and 2 are untouched. Seven steps are added after them, and the slice steps (3 to 8) wait for the ones they use:

| Step | What it builds |
| --- | --- |
| **11** | The binding contract and its check in the SDK, on top of step 1's `queue` and `act`. No screens. |
| **12** | The queue and the library drawn from a binding. Worked on Shop orders (it must match the screen step 2 built, which the binding then replaces) and on equipment. Agreed running. |
| **13** | Bindings in the workbench: sample rows, four widths, your approval recorded, and the nine-test table. |
| **14** | The calendar with its roll and the catalogue drawn from a binding (worked on classes, matching step 2's timetable, and on shop items). |
| **15** | The record page, the set-up page (sentences) and the board, each with one worked binding. |
| 3 to 8 Slices | A screen that fits an agreed pattern is a binding, reviewed in the workbench. Only hand-written blocks get the mockup interview and the running review. |
| **16** | Bindings for the packs with no screens: Leads, Deals, Offers, Equipment, Jobs. |
| **17** | A product changes a binding's words and order (needs stage 91, the product spec). |
| 10 Last words and docs | Also the skill for writing a binding. |
