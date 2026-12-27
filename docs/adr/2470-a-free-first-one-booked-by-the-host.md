# ADR 2470: A free first one, booked by the host

Status: accepted, 2026-12-27 ([stage 187](../stages/187-free-class-and-first-weeks.md)). Builds on
[ADR 0720](0720-the-intake-door-one-public-write.md) (the one public door),
[ADR 0401](0401-platform-packs-screens.md) (prices are the host's) and
[ADR 2303](2303-once-each-is-by-person.md) (once each is by person).

## Context

Stage 103 decided how a gym's free class page works and left it unbuilt until the host's part had a design
of its own: a free place is a price rule, and the page is open to anyone. Its check was the mobile number
alone.

## Decision

1. **What is booked declares it** (`freeFirst` on `bookings.booking`): the field that marks a free one, the
   settings that turn it on, how many of one class go free, who it is for, and the states in which somebody
   has had theirs. No pack code decides who gets one.
2. **Two operations, for a pack's tool only.** `intake.firstOpen` lists what can be booked free, and
   `intake.firstBook` books one. They pass the intake door's checks (Turnstile, the hidden field, the time
   taken, the caps) as a form does.
3. **One a person, by who they are.** The address, the mobile, or the name with the date of birth, as
   everything counted by person (ADR 2303). That is why the date of birth is asked. Anyone who has booked,
   come, or held a membership or a pass has been here, and a free class is for a first visit.
4. **A visitor learns only that it is for a first visit**, and where the plans are. The refusal never says
   what matched, or that anything is held.
5. **The count is held by the write.** One lock for free ones, then a count inside the batch: two forms sent
   at once give one person one class, and the last free place goes to one of them.
6. **It is a real booking that pays with nothing.** Hours, ages, needs, holds and waivers are asked as for any
   booking. One cancelled in time, or by the business, gives the free class back. One missed or cancelled late
   does not.
7. **Having had one doesn't count as having joined.** An offer for new people is still open afterwards.
8. **Under 18, a parent asks the business.** The page takes no child's booking.

## Consequences

- An email that matches somebody on file books for that Person. No match makes a new one, invited to sign in.
- The waiver is signed when they sign in after booking, and their confirmation says so.
- A pack with something else to give once (a tour, a tasting) declares the same and needs no new host code.
