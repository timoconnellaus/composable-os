# ADR 1331: Every element names what it shows

Renumbered 2026-12-22 from ADR 1320, and its stage from 98 to 105: the text chat line keeps ADRs 1320 to 1329 and stage 98.

Status: accepted, 2026-12-16 (the owner's interview "Our own review tool and element ids",
`.kim/plans/2026-12-15-our-own-review-tool-and-element-ids.md`, and his agreement to the review
mode screens the same day). Designed in [stage 105](../stages/105-review-on-the-real-screen.md).

## Context

A review on a running app points at an element and says what is wrong with it. kim's live review
gives the agent the element's place in the DOM and the source line that drew it. On our screens
that line is usually a generic part (the record form, the list, the made-by-hand dialog), while the
fix belongs in the metadata that part drew: an object's field in a pack, a menu place, an
operation. The end-to-end specs have the same need and meet it with 743 `data-testid` attributes
written by hand, named as each author chose.

## Decision

1. **An element that means something carries a name**: `data-cos` on the web (on the phone, from
   stage 105 step 6, `testID`). A name is `kind:key`:
   `screen:<slice>/<place>`, `form:`, `dialog:`, `list:` or `record:` and the object
   (`dialog:bookings.series.new`), `field:<object>.<field>`, `action:<operation>`,
   `row:<object>/<record id>`, `block:<block>`, and `part:<screen>.<element>` for a hand-written
   screen's own element.
2. **Names are written from metadata, not by hand.** The shared parts take a name; the parts that
   draw from metadata (the slice shell, the record form and its fields, the made-by-hand dialog,
   the list and its rows, the record page, an operation's button, a pack's block) write theirs from
   what they draw. A name is written by hand (`part:`) only where no metadata gives one.
3. **An element's full name is its chain**: its own name and those of the named elements around
   it, from the screen down (`screen:classes/weekly-classes › dialog:bookings.series.new ›
   field:bookings.series.staffMember`). The shared part and its variant are read from `data-slot`
   and `data-variant`, which the parts already write.
4. **Names ship in every build** (development, staging, live). They hold object, field and
   operation keys, which staff already reach through the API, and never a person's data beyond a
   record's id.
5. **Names are what the end-to-end specs find elements by.** Playwright's test id attribute is
   `data-cos`. `pnpm lint` refuses a new `data-testid`, and a pressable element in a custom screen
   that has neither a name nor an operation. The existing `data-testid` move over as their specs are
   next touched.
6. **A name is a contract**: renaming an object, a field or an operation renames its elements, and
   a spec or a review comment that names the old one is updated with it.

## Consequences

- A review comment (stage 105's Feedback pack) arrives saying which object, field, operation or
  place it is about, so the agent goes to the definition, not the generic part.
- New screens are reviewable and testable without anyone remembering to add an id.
- The DOM grows by a few attributes per element, in every build.
- Two systems of test ids live side by side until the last `data-testid` moves.
