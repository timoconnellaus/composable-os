# ADR 1050: A record is made by hand only as its object declares

Status: accepted, 2026-12-01. Reverses the default of ADR 0058's generic record pages, under
which every extension object's list had a New button whose dialog asked every writable field.
Builds on ADRs [0246](0246-leads-as-an-extension-and-assignment-rules-in-core.md) (`titleDefault`),
[0425](0425-one-transition-engine-for-stages-and-states.md) (states) and [0005](0005-extensions.md) (extensions ship no UI).

## Context

On staging, the owner opened Events → Tickets → New ticket. The dialog was the generic record form
over Ticketing's `ticket`, and it asked:
- a "Name" that names nothing a person knows;
- the state, as a free choice of Valid, Used or Void ("why would I create a ticket and set it as
  void when creating it?");
- "Checked in at" and "Checked in by", which checking in fills;
- the ticket type and the event as two separate pickers, so a type from another event could be
  picked.

Under the title it showed the object's model-facing description ("granted by the host when its
order was paid"), when the job was giving a complimentary ticket. Every New dialog was built the
same way, from every writable field, so the same faults were in every pack's lists.

## Decision

1. **No generic create form by default.** An object declares how a person makes one by hand
   (`byHand`):
   - `label`, the job and the button's and dialog's words: "Give a ticket", "New class type";
   - `help`, a line under the dialog's title for that person, never the model-facing
     description;
   - `fields`, the few fields asked, in order;
   - `narrow`, a relation's choices narrowed by another field of the form (a ticket's types, to
     the event picked);
   - `set`, values written without asking, which say how it was made (an enrolment given by hand
     is `source: "staff"`).

   An object without it has no New button: its records are made by the host, a tool or a pack's
   own screen. Core objects declare theirs the same way (`person`, `organisation`, `task`).
2. **A field that holds a state is never asked at creation.** A record starts in its `initial`
   state and moves only by its moves. A stage, and what the stage behaviour sets, are not asked
   either. In the generic edit form, the state field offers only where the record is and the
   moves staff make from there, never every state.
3. **Nor is what the host keeps or a move fills:** read-only, formula, snapshot and internal
   fields, a field holding a record's id, and a field a state move `requires` (unless every
   create must give it). A title the host can name from relations is named, not typed
   (`titleDefault`): a ticket is named after its holder, else its ticket type.
4. **`cos ext check` refuses a declaration that breaks 1 to 3:**
   - a field it may not ask or set;
   - an unknown field, or one asked twice;
   - a required field left out that nothing fills (a default, a setting, a time zone, a title
     named from relations, the one location);
   - a `narrow` on a field the form does not ask, or naming fields that do not exist.

## Consequences

- Every list's New button is a decision of its pack. `packages/core/test/by-hand.test.ts` lists
  every pack object's form or why it has none, so a new object decides there.
- An object made by a tool that no admin screen calls yet has no button until a screen does
  (`bookings.appointment`, booked by `bookAppointment`, which spends what the client holds).
  A form backed by a tool is a later step.
- `narrow` is the form's: the host does not yet refuse a ticket whose type is another event's.
  That is the `agree` rule (ADR 0911) generalised beyond locations, a later step.
- The empty state of a list shows `help`, never the model-facing description.

## Amendment, 2026-12-01 (a form backed by a tool)
- The later step this ADR named is [ADR 1052](1052-a-form-made-by-hand-may-be-backed-by-a-tool.md):
  `byHand.tool`. `bookings.appointment` has its New button back, "Book an appointment", booked by
  `bookAppointment`.

## Amendment, 2026-12-17 (weekly times asked as rows)
- `byHand.times: { weekdays, time, length }` names the three fields that say when a weekly record
  is on. The form asks them together as rows, one row per time with the days it is on as buttons,
  as a repeating event in a calendar app (the owner, 2026-12-17). Each row makes a record of its
  own with the form's other answers: one row by `record.create`, several by `record.createMany`,
  so all of them are made or none. A class at 6 am and 6 pm is two series, each with its days.
- `cos ext check` refuses `times` on a form backed by a tool, a field the form does not ask, and a
  field of another kind (the seven days, a `timeOfDay` text, a number). The form refuses the same
  day and time twice before it saves; the host does not, as two classes may start together.
- A multiSelect of the seven days is picked as day buttons wherever the generic forms draw one.
- `bookings.series` is the first to declare it.
