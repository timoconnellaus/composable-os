# ADR 2344: Your coach, and asking for a different one

Status: accepted, 2026-12-27 (stage 174; [the spec](../stages/174-one-to-one-extras.md)).
Amends ADR [2123](2123-one-to-ones-in-bookings.md). Builds on ADR
[2462](2462-a-page-about-each-coach.md).

## Context

People ask to see who their coach is, and sometimes want another one. They won't say so if the coach will
read it.

## Decision

1. **Who somebody's coach is, is a record staff set.** The person sees "Your coach". It lets the coach see
   nothing more than before.
2. **A person may ask for a coach to be theirs, or for a different one**, on a booking or in general. No
   reason is asked for. One of each kind can be waiting.
3. **Whoever manages one to ones answers it.** The coach it is about is never shown it, not on Today, not in
   a notice, and not when they manage coaches themselves.
4. **Answering sets who their coach is. It does not move a booking**: the answer says so and where to do it.

## Consequences

- "Never shown" is what the app shows. A coach who also has a full staff account can open the record
  through the general lists, as any staff member with that access can. A business that minds gives its
  coaches the coach's role.
- Where the only manager is the coach asked about, nobody can answer it in the app. Their page counts what
  is hidden from them, so they know to have somebody else look.
- No message is sent when it is answered. The person sees it on their page.
- No migration.
