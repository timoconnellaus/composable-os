# ADR 1051: A list offers only the view types its object declares

Status: accepted, 2026-12-01. The same reversal as [ADR 1050](1050-a-record-is-made-by-hand-only-as-its-object-declares.md),
for list views. Amends [ADR 0056](0056-view-spec-union-and-shared-views.md): its view types stay, but which an object
offers is now declared, not guessed.

## Context

On Shop → Items the owner was offered a calendar: "a table in items in the shop as a calendar
makes zero sense". The view-type switcher offered every type an object's fields could feed:
- a board for any single select or relation;
- a calendar for any date field, a created date included;
- a gallery always, with or without a picture.

So nearly every list offered all four, most of them meaningless.

## Decision

1. **A list offers a type only when its object's declarations support it:**
   - **Board:** grouped by the state field, the stage field, or a field declaring `board: true`.
     That field is one the records move through: a lead's status, a person's lifecycle stage, a
     task's status. A category is not one.
   - **Calendar:** laid out by the date the object declares it is about (`calendar: { date,
     end? }`): a class, an appointment, a shift, an event, a closure, a training session, a task's
     due date. A created date or any other date field never makes one.
   - **Gallery:** an image field.
   - **Table:** always.

   The app's switcher shows only these. A board groups only by those fields, a calendar has no
   date picker, and a gallery picks among the image fields.
2. **The host refuses a saved view of an unsupported type** (`view.create`, `view.update`:
   `view_type_unsupported`). A pack's shipped views and record tabs of such a type are refused by
   `cos ext check`.
3. **Existing views keep working.** A saved view or a link of a type its object no longer
   supports opens as a table, with a line saying so ("Shown as a table: people cannot be a
   gallery."). One whose type fits with another group, date or image takes that one.

## Consequences

- Programs' shipped "Bank by theme" was a board by theme, a category, so it is now a table
  sorted by theme.
- Leads' status, Lifecycle's stage and a task's status declare `board`. Classes, appointments,
  closures, shifts, events, training sessions and tasks declare `calendar`.
- ObjectInfo carries `layouts` (`board`, `calendar`, `gallery`); the SDK's `layoutsOf` derives
  the same from a manifest.
