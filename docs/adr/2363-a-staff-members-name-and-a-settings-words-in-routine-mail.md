# ADR 2363: A staff member's name and a setting's words in routine mail

Status: accepted, 2026-12-26 (stage 176). Amends [ADR 0590](0590-routine-mail.md) (what a slot may hold).

## Context

"Tess replied" names the client's coach. "You've missed your last few updates" is the gym's own wording,
typed in the pack's settings. Routine mail goes with nobody asked, so each value in it comes from a
place the host reads itself. Neither of these had one.

## Decision

1. **`{ staff: "<user field>" }`**: the name of the account that field of the record holds, read by the
   host at the moment of sending. Longer than 60 letters waits for a person.
2. **`{ setting: "<text setting>" }`**: the words of one of the pack's own text settings. The setting must
   say `personApproves`, so an assistant's change to it waits for a person. One line, 120 letters unless
   the slot says up to 300.
3. Both pass the checks every value does: no link, no phone number, no line break. One that fails is held
   for a person to look at.

## Considered

- **A setting of any kind.** An assistant could then write words that go out with nobody asked.
- **A copy of the coach's name on the record.** It stays the old name after the coach changes it.
