# Stage 164: Late cancels and no-shows

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md),
[stage 31](31-bookings.md) (decision 11), ADRs
[0503](../adr/0503-time-windows-and-staff-only-on-the-transition-engine.md),
[0550](../adr/0550-timed-moves-and-a-cancel-that-races-a-booking.md),
[2060](../adr/2060-one-place-that-says-whether-a-person-may-book.md),
[2130](../adr/2130-a-window-reads-a-clock-time-and-the-plan-someone-holds.md),
[2201](../adr/2201-an-amount-waits-for-the-next-payment.md), the skills `product-gym` and
`write-extension`; code: `packages/sdk/src/cancel-rule.ts`, `packages/core/src/misses/`,
`packs/bookings/cancelling.ts`, `packs/bookings/misses.ts`.

Status: **spec agreed (owner, 2026-12-25)**. The owner agreed the gym app's pieces and their drawings;
this is piece 24. The agreed screens are in `.kim/mockups/gym/classes/`: `#late`, `#late-ask`,
`#late-done`, `#set`, `#set-fee`, `#set-stop`, `#why-hold`, `#sort` and `#person`.

## Goal

Cancelling a class is free until a time the business chose. After it the class is used, or there is a
fee too, or it can't be cancelled. Some a year cost nothing. Too many in a short time and somebody can't
book ahead for a while. Everybody sees what it costs before they confirm, and staff can let anyone off.
A business that is running today sees nothing change until it sets something.

## What a business can do

1. Say until when a cancel is free: so many minutes, hours or days before, or, for early classes, a time
   the night before. A kind of class can have its own.
2. Say what happens after that: it uses the class, or it can't be cancelled.
3. Add a fee for a late cancel and another for not turning up, for everybody or only for people on a
   membership. They go on the next payment ([stage 160](160-joining-fees-and-late-payments.md)).
4. Give some free ones a year, counted from 1 January, 1 July or the day each person joined, shared by
   late cancels and no-shows or so many of each.
5. Stop somebody booking ahead after too many, for so many days; cancel what they have booked in that time
   as well, or not; still let them take a free place on the day, or not.
6. For a class paid for on its own, give part of its price back as credit.
7. See every late cancel and no-show of the last 7 days with what each came to, on a class's list and on
   the person's own page, and let someone off with a reason.

## What a member sees

1. On a class they booked: "Cancel by 5:30 pm", and after it, that it ended.
2. Before they confirm a late cancel: what it costs, how many free ones they have left, and, when the next
   one would stop them booking, that too. The two answers are **Cancel anyway** and **Keep it**.
3. An email when one is counted, with what it came to. Once a stop starts, until when.
4. In their account, "1 of 2 free late cancels used this year".
5. When the business cancels a class: an email with the next one like it. Nothing counts.

## Rules, all the host's

- What somebody was told when they cancelled is the most they pay, whatever the business changes since.
- A late cancel is settled when the class starts, a no-show 30 minutes after it ends, and each once,
  however often the job runs.
- It never counts when it isn't their doing: the place came from the waitlist after a free cancel had
  ended, somebody else took the place, the business changed the time, or they booked the same class again.
- A fee goes to whoever pays for the person's plan, or the parent who booked.
- Letting off takes back the fee, the visit and the count together. A fee already paid comes back as
  credit. A person does it, with a reason: never the assistant or a rule.
- A stop is "on hold" (stage 146), in the same place and words as any other. It ends by itself.

## Starting values

A new gym starts with 4 hours, using the class, no fees, and no stop. A gym already running keeps its own
time (1 hour unless it changed it). Free ones are 1 a year once there is a fee. A stop, when turned on,
starts at 3 in 30 days for 7 days, with a free place on the day allowed and nothing cancelled.

**The fees are off and wait for a lawyer.** The settings say so beside them.

## Acceptance criteria

Each is a test.

1. One minute before the time is free, and one minute after is not, on both sides of a clock change.
2. With one free one and a $10 fee, the second miss charges $10 once, even if the job runs twice.
3. Letting off takes back the fee, the visit and the count, before the payment and after it (then as
   credit).
4. Three misses put somebody on hold. They are told until when, and it lifts by itself.
5. Cancelling a class that came from the waitlist 2 hours before it starts costs nothing. (Amended in
   [stage 165](165-waitlist-your-way.md): where the business gives such a person a set time to cancel
   for free, it costs nothing inside that time, and is late after it.)
6. A business that has set nothing charges nothing and stops nobody.
7. A customer reads the cost of their own bookings and their children's, and nobody else's.
8. A coach without the front desk sees neither the list of misses nor "Let off".

## Not here

Steps of their own for one to ones (piece 34) and fees on event tickets (piece 43). One to ones and rooms
keep their own late point; the rule they will use is the one built here.

## Not tested

The sheet that asks before a late cancel, and the line in Account, on a real phone. Fees have run on the
pretend payment provider only.

## Status

- **Step 1** — built — PR #1344 — The cancel rule, fees, free ones, too many, letting off, and their
  screens (issues #213 and #235). No migration. ADRs 2240 to 2242.

What the build settled or left:

- **A late cancel costs nothing until the class starts**, because only then is it known whether somebody
  took the place. The member is told the cost at once, and the email with what it came to follows.
- **A free one still counts** towards too many: it was still missed. One that isn't their doing does not.
- **The class comes back when it isn't their doing for a gym already running too.** It is one switch, on.
  Before this, a late cancel kept the class whoever took the place.
- Somebody who paid for a class on its own, or paid at the desk, has no fee and uses up no free one.
- "The day they joined" is the day their first plan started, or the day they were added when they have had
  none.
- A stop's days end at midnight in the business's own time. What it cancelled stays cancelled when it ends.
- A coach swap does not make a late cancel free. Only a change of time does.
- The drawing has an Undo after letting off. There is none: it gives money back, so a person types a reason
  first.
- The settings have one **Add a rule** menu where the drawing has a button for each.
- The drawing's Waitlists tab on "Bookings to sort" is left out: the waitlist has its own screen.
- **Not drawn**, and made from the parts beside them: the reason asked for when letting off, "Missed and
  late" under a class's list, the sentences for paying per class and for what isn't their doing, and the
  Late cancels page in Account.
- Left out: a night before rule for weekdays only, a different time for one plan, and marking somebody as
  there after their visit was given back.
- The email that a class was used goes only where too many can stop somebody. Without that rule or a fee,
  members get no new email.
- Fees need the business's currency to be set.
