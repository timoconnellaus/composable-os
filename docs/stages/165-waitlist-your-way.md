# Stage 165: Waitlist your way

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[0520](../adr/0520-a-waitlist-on-a-claimant.md) (the waitlist),
[0590](../adr/0590-routine-mail.md) (mail sent without approval),
[2131](../adr/2131-limits-on-how-much-one-person-books.md) (limits), and this stage's
[2250](../adr/2250-a-free-place-is-given-asked-about-or-anyones.md),
[2251](../adr/2251-staff-offer-a-place-by-hand.md),
[2252](../adr/2252-who-is-next-and-how-many-may-wait.md) and
[2253](../adr/2253-a-place-that-comes-late-can-be-given-back-free.md); the skills `product-gym` and
`write-extension`; code: `packs/bookings`, `packages/core/src/capacity/waitlist*.ts`.

Status: **spec agreed (owner, 2026-12-25)**.

## Goal

A gym chooses what happens when a place comes free in a full class: the next person is booked in,
the next person is asked, or everyone waiting is told and the first yes gets it. Members know where
they are in line and how long they have. Staff see who was asked and what they said.

## What is built

1. **Three ways**, for the gym and for a class type.
2. **Ask the next person.** The place is kept for them with an end time and counts as taken. Yes
   books them; no, or no answer in time, passes it on. They are told in the app and by email, with
   one button that opens the question. Nobody is asked in quiet hours: the place waits, and their
   time starts when they are asked.
3. **Tell everyone.** No place is kept. The first yes gets it and the rest read "It's gone. You're
   still on the list."
4. **Close to the class** the asking stops and a free place is anyone's.
5. **A place in line.** A member reads "You're 2nd in line" and can leave at any time for free.
6. **A bell on a full class**: be told when a place opens, without joining the waitlist.
7. **The same checks as booking**, when they join and again when the place comes.
8. **A late place can be given back for free** for a set time, said before they say yes.
9. **Staff** move someone to the front, offer a place by hand, and read who was asked, when, and what
   they said.
10. **The most on a waitlist.**

## The settings (Class settings, Waitlist)

| Setting | Choices | A new gym starts with | A gym already running |
| --- | --- | --- | --- |
| When a place comes free | Book the next person, ask the next person, tell everyone | Book the next person | The same |
| Time to say yes | 5 minutes to 2 days | 1 hour | 1 hour, once it asks |
| Ask nobody between | Two times of day, or no quiet hours | 9:00 pm to 7:00 am | The same, once it asks |
| Until | A time before the class | 2 hours | What it has |
| Most on the waitlist | A number, or no limit | 10 | No limit |
| Free cancel after a late place | A length of time, or none | 30 minutes | None |

A class type can have its own way, time to say yes, cut-off and most.

## Acceptance criteria

1. Five people say yes to one place at the same moment: one gets it, four stay on the waitlist.
2. An ask at 8:50 pm with an hour to answer passes at 9:50 pm, and the next person is not asked until
   7:00 am.
3. An ask still open when the class is cancelled closes, and says the class was cancelled.
4. Somebody who no longer qualifies is skipped, told why, and the next is asked.
5. Somebody with a bell on a full class is told when a place opens, and is not booked.
6. Two people joining the last place on a waitlist at once: one joins, the other is told it is full.
7. A gym already running keeps what it had until it changes a setting.
8. The same pack in a trades business has none of the gym's words.

## Not here

A strike for leaving a waitlist late, holding places for a group, what a late cancel costs (piece 24).

## Decided by the build, open to override

- **No thanks keeps you on the waitlist** for a later place. You are not then told of the same place
  when it opens to everyone.
- **No offer by hand after the cut-off**: staff book the person in instead.
- **Quiet hours are for asking and telling.** A gym that books the next person in still does so at
  night, and its waiters hear then of a place open to anyone, as before. A bell waits until the
  morning in every gym.
- **Places given up at the cut-off** are told to whoever still waits, in every way.
- **The bell stays on** until its owner turns it off or the class starts.
- **The most on a waitlist binds members.** Staff may add one more.
- **The message that asks cannot be turned off** by the member: missing it would lose the place.
- **The email's button opens My bookings**, where the question is.
- **An alert about a child's bell opens Book**, not the class itself.

- Since stage 164: inside the time someone who gets in late has to cancel for free, nothing is counted
  or charged; after it, it is a late cancel like any other. A business that gives no such time keeps
  stage 164's rule, that such a place never counts.
- Saying yes to a place asks everything booking does: on hold, ages, what the class needs first,
  health questions, what is to be signed, and gear. It is judged as the person's own booking,
  though the host makes the move.
- An alert about a place in a class at another location opens that class; the timetable goes back to
  the location it showed once the class is closed.

## Status

Numbers: stage 165, ADRs 2250 to 2253, no migration (2450 to 2459 were kept for this and are free).

- **Step 1** — built — PR #1353 — The host: the three ways, asks and answers, quiet hours, who is next, the most
  who may wait, a late place given back free
- **Step 2** — built — PR #1353 — Bookings: the settings, the class type's own, the tools, the messages, the bell
- **Step 3** — built — PR #1353 — The screens: the phone app, the website, the timetable and class list for
  staff, Class settings

Drawn: `.kim/mockups/gym/classes` (`ref`, `ref-wait`, `ref-lock`, `ref-in`, `gone-lock`, `cal-ref`,
`ask`, `ask-lock`, `set-more`). Built with no drawing, for the owner to look at: the bell and its
words, "It went to someone else" in the app, the staff menu and what staff read beside a name, My
bookings on the website, and the waitlist settings for quiet hours, the most and a late place.

Waits for a real phone: the alert and what pressing it opens.
