# ADR 1052: A form made by hand may be backed by a tool

Status: accepted, 2026-12-01. Adds to [ADR 1050](1050-a-record-is-made-by-hand-only-as-its-object-declares.md).

## Context

ADR 1050 left `bookings.appointment` without a New button. The generic `record.create` booked a
session without spending what the client holds. Only Bookings' `bookAppointment` tool books one
properly, and no admin screen called it, so a gym could not book a personal-training session from
the admin.

## Decision

1. **`byHand.tool`** names one of the extension's tools that makes the record:
   - `input` maps each field the form asks to the tool's input (`{ service: "serviceId" }`);
   - `made` names the output holding the new record's id.

   The form asks the fields with their own widgets (pickers, dates) and calls the tool. The
   tool's rules then hold, as when the desk or the assistant calls it.
2. **Its answer is read the same way for every pack:** an output with `result: "refused"` shows
   its `message` and makes nothing; `warnings` (strings, or `{ message }`) show as warnings; a
   made record opens.
3. **`cos ext check`:**
   - the tool must be the extension's own;
   - every field asked must map to one of its inputs, and every input it requires must be mapped;
   - a tool-backed form sets nothing itself (`set`).

   Because the tool fills what the host keeps, such a form may ask a read-only field the tool
   writes (an appointment's "Paid at the desk"). It still never asks the state, a stage, or a
   formula, snapshot or internal field, and the required-field rule is the tool's.
4. **Bookings declares "Book an appointment"**, backed by `bookAppointment`. It asks the client,
   service, start, coach, room, whether they paid at the desk, and a note; the end, the state and
   who booked it are the tool's.

## Consequences

- A pack whose records are made by a tool with rules (spending, holding, checking who is free)
  gets a designed New form without a second create path in the app.
- A tool used this way must take its record's fields as input and answer with the new id.
