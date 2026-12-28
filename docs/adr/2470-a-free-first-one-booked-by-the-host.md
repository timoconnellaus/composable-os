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
   `intake.firstBook` books one. A visitor passes the intake door's checks (Turnstile, the hidden field, the
   time taken) and the limit for each address that public writes have. The caps for each form and each hour are
   the forms' own: here the places that go free are the cap.
3. **One a person, by who they are.** The address, the mobile, or the name with the date of birth, as
   everything counted by person (ADR 2303). That is why the date of birth is asked. Anyone who came, or held a
   membership or a pass, has been here, and a free class is for a first visit. Somebody who only booked hasn't.
   What a visitor typed is counted too, whoever's record the address is. It is kept on the booking as codes
   (SHA-256, in a field no screen shows) and is never written on a Person who was on file: a stranger's
   words are not a fact about them. The codes go with the booking when a person is erased.
4. **A visitor learns only that it is for a first visit**, and where the plans are. The refusal never says
   what matched, or that anything is held. Every refusal about the person is said in the same words: a hold, a
   limit, "already booked in this class", an address several people share, and an age on file.
5. **The count is held by the write.** One lock for free ones, then a count inside the batch: two forms sent
   at once give one person one class, and the last free place goes to one of them.
6. **It is a real booking that pays with nothing.** It is asked for as the caller: a class kept off the website, or any
   while the timetable is for members, isn't there for a visitor. Its times and places, the ages it is for, and the
   person's hold and limits are asked as for any booking. Ages go by the date of birth on file where there is one.
   What must be had first, health answers and waivers are not asked before: the business chose the class for people
   who have never been, and they sign on signing in. One cancelled in time, or by the business, gives the free class back. One missed or cancelled late
   does not.
7. **Having had one doesn't count as having joined.** An offer for new people is still open afterwards.
8. **Under 18, a parent asks the business.** The page takes no child's booking, and none for
   somebody the file says is a child, whatever date is typed.

## Consequences

- An email that matches somebody on file books for that Person. No match makes a new one, invited to sign in.
- The waiver is signed when they sign in after booking, and their confirmation says so.
- A pack with something else to give once (a tour, a tasting) declares the same and needs no new host code.

## Amended 2026-12-28: what a free class asks, and what happens on the day

The rules that came in beside this stage meet a free class like this:

- **A hold, a suspension ([ADR 2401](2401-bookings-lost-and-given-back.md)) or a pause refuses it.** A visitor
  reads the first-visit words, whichever detail finds the person: a hold on anybody the address, the
  mobile, or the name with the date of birth could be stops it. Signed in, they are told what they are
  told for any class. Somebody with a paused plan has been here, so it isn't for them.
- **The emergency contact, waivers and photo answers ([stage 178](../stages/178-waivers-photos-emergency-contact.md)) are not asked
  before.** The host books it, and those rules ask only what a member books for themselves. They are asked
  once the person signs in. A document needed to get in is still asked at the door.
- **Gear to hire or buy ([ADR 2454](2454-lent-and-bought-with-a-booking.md)) is not asked before either**, and nothing is kept for
  them. Staff lend it at the desk.
- **On the day it is a booking like any other** ([ADR 2331](2331-check-in-closes-and-a-place-can-go.md)). It opens the door, its check-in
  closes, and its place can be given away and let back in. A place given away before the start wasn't had, unless the
  business counts that as missed; one lost in a suspension was.
- **Places kept for staff, or over what the coaches can take, are not free ones**, and a class people just
  turn up to is neither listed nor booked.
