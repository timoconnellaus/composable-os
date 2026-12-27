# ADR 2253: A place that comes late can be given back for free

Status: accepted, 2026-12-26 (the owner, for all pieces of the gym app plan; stage 165). Builds on
[ADR 0503](0503-time-windows-and-staff-only-on-the-transition-engine.md) and
[ADR 0505](0505-window-numbers-through-two-relations-and-settings.md).

## Context

Cancelling is free until some hours before a class. Someone who gets a place from the waitlist after
that would lose a class for changing plans they made when they had no place.

## Decision

1. **`claims.waitlist.drop` gives them a set time.** As they get in, the host writes `until`: that
   many minutes from now, never past the start, and only when it is later than everyone's own time.
2. **A window may name a later moment of the record's own** (`orLater` on a window's bound). The free
   cancel ends at whichever is later, and the late cancel starts there. One rule decides the cancel,
   its preview and what the screen says.
3. **It is said before the yes and after it**: on the ask, in the message and on the booking.
4. **However they got in**: moved in by the host, by a yes, or by taking a place open to anyone from
   the waitlist. A direct booking gets nothing extra.

## Consequences

Empty is no extra time, which is how a business already running stays. The gym's setup starts a new
gym at 30 minutes. What a late cancel costs is read after this rule, so later fees
(piece 24) follow it without knowing about waitlists.

## Amended 2026-12-27: with what a late cancel costs (stage 164, [ADR 2240](2240-what-a-late-cancel-or-a-no-show-costs.md))

The cancel rule's first step starts from the same moment, `orLater` included, so nothing is counted
or charged inside somebody's own free time. Once it is over, a cancel is late like anyone's and costs
the same. Where the business gives no such time, stage 164's rule stands: a place that came from the
waitlist after free cancelling had ended never counts, however late it is given back.
