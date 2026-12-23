# ADR 1317: One rule for a form's fields

Status: accepted, 2026-12-22.

Amends screen standard E2 ([`docs/screen-standards.md`](../screen-standards.md)) and
[ADR 0424](0424-blocks-as-built.md) (the shared parts a screen is built from). Records the owner's decision
of 2026-12-22, which replaces the proposal of the same day to write a grey "required" or
"optional" after every label.

## Context

Forms said what they needed in several ways. Some wrote an asterisk after a required label, some
wrote "(required)", some wrote "(optional)" by hand, and most wrote nothing. Some held their
button back until every field was filled, with nothing on the screen saying which field was
missing; others left it to the browser, whose bubble differs by browser and cannot be styled or
worded. Each screen marked its fields in one place and checked them in another, so the two could
disagree: a field marked required that the button did not wait for, or the reverse.

Two builds of 2026-12-22 each added a part for the earlier proposal (`FieldNeed`, a grey word
after the label), one inside `field` and one in a file of its own. Neither checked anything.

## Decision

1. **A field says its own need, once.** `Field` (`packages/ui`, and `Field` in
   `blocks/native-base`) takes `need`: `"required"` or `"optional"`. The mark, what a screen
   reader hears and the check all come from that one setting, so a screen cannot mark a field one
   way and check it another. A Field with no `need` is not a question (a switch, a choice that
   always has a value): it has no mark and is not checked.
2. **Only an optional field is marked.** Its label ends "(optional)" in the muted text colour,
   written by the part: "Last name (optional)". A required field has no mark and no asterisk. The
   words sit inside the label, so a screen reader says them with the field's name; a required
   field's control says `aria-required`. On a phone, where a control has no "required" of its own,
   the field's spoken name ends ", required".
3. **An extra starts behind a link.** An optional field a form rarely needs takes
   `extra="Add email"` and is drawn as a small link, "+ Add email", so the form starts short.
   Pressing it shows the field and puts the caret in it. A field that holds a value is always
   shown, whenever the value arrives. Each form decides which of its fields are extras.
4. **The button is never held back for a missing field.** A form is a `Form`; pressing its submit
   with a required field empty goes to the first such field, and each missed field says under
   itself what it needs, in the words the field carries (`missing`): "Add a mobile number". The
   words are tied to the control (`aria-describedby`, `aria-invalid`; on a phone, in its spoken
   name), and go as soon as the field is filled. `onSubmit` runs only when nothing is missing. A
   button is still disabled while its action runs, and for a reason that is not a missing field.
5. **A required field must carry its words.** `need="required"` without `missing` is a type
   error. A hand-built form writes them from the label, as an instruction: "Add a first name",
   "Choose a class", "Tick the box to agree". A form drawn from a schema (a record's fields, an
   assistant's card, a connection's settings) makes them from the label with `missingWords`
   (`@composable-os/client`), so it follows the rule without words of its own.
6. **The Field reads its own control.** A text box with only spaces, a select on its placeholder,
   a group of choices with none chosen, an unticked box and a file input with no file are empty.
   A control of a screen's own says so with `data-field-value="empty"`, or the screen gives the
   Field `empty`. There is no second list of what is required.
7. **`pnpm lint` refuses the old ways** (`scripts/check-shared-parts.mjs`): the browser's
   `required` on a control (the browser would check it first, in its own words), and a need
   written by hand: "(optional)", "(required)" or an asterisk in a label's words, in a web or a
   phone block or the app. What was there on the day is in the baseline, which only shrinks.
8. **`FieldNeed` is not kept.** A branch that carries either version takes this `field` and moves
   its callers to `need` on the Field.

Where a person is added, First name is required and Last name is optional (the owner,
2026-12-22); the platform stores the two apart.

2026-12-23: a person's name is asked for in two boxes wherever it is typed, also where one name is
kept: account details, signing an agreement, checkout, the first account, the site's contact form
and a form's question that maps to the Person's name. The two are joined with one space
(`joinName`, `@composable-os/client`), so what is kept has not changed. The words around the two
boxes say whose name it is ("Your full name").

2026-12-24: a document signed in a phone app (`native-agree`) needs a first and a last name, as the
owner agreed in the drawings of the step before a booking. The web's form still leaves the last name
optional.

## Consequences

- Every product's forms follow the rule by using the shared parts; nothing is copied into a
  product or a pack.
- A form is as long as what it must ask. Rarely used fields cost one line each until opened.
- The browser's own checks of a value's shape (an email's, a number's range) still run before the
  form's check, as they did. A wrong value is still the screen's or the host's to refuse, in a
  `FieldError` or an `Alert`.
- The design library does not draw `need` (it stopped drawing new parts on 2026-12-15):
  `design/parts-checks.json` lists it as undrawn for `Field` and `Native / Field`, and the rule is
  held by tests (`blocks/test/form-fields.dom.test.tsx`, `native-form-fields.dom.test.tsx`).
