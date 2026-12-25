# Stage 177: Health answers that hold

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), ADRs
[0643](../adr/0643-health-answers-read-by-a-person-with-the-permission-every-read-audited.md)
(health answers), [2060](../adr/2060-one-place-that-says-whether-a-person-may-book.md) (on hold),
[2100](../adr/2100-members-files-are-their-own-store.md) (members' private files),
[2291](../adr/2291-may-they-come-in-now.md) (the door) and
[2111](../adr/2111-what-a-member-agreed-is-kept-on-their-subscription.md) (a price that starts
later); the skill `product-gym`. The mock-ups are in `.kim/mockups/gym/health-holds/`: `health-1` to
`health-5` and `letter-1` to `letter-5` of the running pages.

Status: **spec agreed (owner, 2026-12-25)**. It is piece 37 of the gym app plan, "Health answers
that hold", which the owner approved on 2026-12-25. What the build decided itself is under "Decided
by this spec, open to override".

**It ships switched off and stays off for a real business until a lawyer has looked** (issue #1155):
what a business may refuse someone for, what it must offer instead, and how long answers are kept.
The settings page says so at the top, and only a human admin turns it on. There is no box to tick that
a lawyer has looked: the owner asked for no sign-off steps (correction of 2026-12-24).

## Goal

A yes on a health form told the health team and never stopped a booking (stage 44, decision 19).
Now a business chooses what a yes does, question by question: tell the team (as before), hold until
staff have read it, hold until a doctor's letter, or a number of days off. The member sends the
letter from the app, and staff say yes, yes with limits, or ask for more.

## What it adds

1. **What a yes does**, on each question of a health form, and what it holds: everything, or only
   the kinds of class, one to ones and rooms chosen.
2. **Joining always finishes.** The first payment of a membership waits until the day they can train.
   Something paid for once is not sold to somebody who could not use it, and nothing is charged.
3. **Your health**, in the member's app and account: what we need, what it should say, a page to
   take to the doctor, "Take a photo of it", "Choose a file", and what came of it.
4. **Who reads it:** only people given the permission. Every opening is recorded, and so is a try
   by staff who may not.
5. **OK to train, OK with limits, or ask for more**, with a date it is good until. OK lifts the hold
   at once and tells the person. Two weeks before the date they are reminded; after it they are held.
6. **Coaches see "Health note" and one line**, never an answer.
7. **Questions to start from**, one about pregnancy and birth and one about a head knock among them.
8. **Someone hurt at the gym:** staff start the same hold, until a letter, the person's own words, or
   a number of days.
9. **What waits is in Today**, oldest first. One that waits more than a day goes to the owner.
10. **How long it is kept** after someone is erased: 7 years, a child's until they are 25.

## Words

- "We need a letter from your doctor."
- "It should say you're OK to train, and anything to avoid. You can finish joining now. Booking opens
  when we've read it."
- "Sent. We'll read it by tomorrow."
- "OK to train", "OK with limits", "Health note", and in an email only "We've read your form".

## Not here

A letter read by machine, classes that switch off by week of pregnancy, sharing with clinics. An
alert on the phone (piece 08) follows once that is on main: today the person is told by email and in
the app.

## Decided by this spec, open to override

- The rule sits beside the question and is copied onto the check when the yes is given. Changing a
  setting never starts holding somebody for an old answer
  ([ADR 2370](../adr/2370-a-yes-on-a-health-form-opens-a-check.md)).
- A held person's bookings stay. Staff who want them cancelled put the person on hold (stage 146).
- Nobody books past a health hold with "Book anyway"; staff read the form instead
  ([ADR 2371](../adr/2371-a-health-check-holds-and-only-the-person-hears-why.md)).
- Answering the form again with a no does not lift a hold: staff say so.
- A letter is a private file of the person's that they cannot take back once sent
  ([ADR 2372](../adr/2372-a-doctors-letter-is-a-private-file-of-the-check.md)).
- A waiting membership is ended if nobody has cleared the person after 690 days: the payment
  provider cannot hold a first charge longer than 730
  ([ADR 2373](../adr/2373-the-first-payment-waits-for-the-day-they-can-train.md)).
- The days between being cleared and a shared payment day are not charged for.
- What a decision was read from is what is kept. Every other health answer goes when the person is
  erased, as before ([ADR 2374](../adr/2374-what-a-health-decision-was-read-from-is-kept.md)).

## Acceptance criteria

1. A yes on a question that holds stops booking and the door, whoever books and from wherever, and
   says why only to the person.
2. With "tell us", or switched off, nothing changes from before this stage.
3. A staff member who isn't named can't open a letter by any tool, and a try is recorded.
4. The first payment is taken on the day they're cleared, not the day they joined.
5. A guest who says yes to a question that holds is stopped before paying and told why.
6. No answer, letter, line or note reaches search, reports, exports, emails, alerts or an AI.
7. Erasing a person keeps only what a decision was read from, without their name, until its date, and
   says so before it is done.

## Status

Spec agreed (owner, 2026-12-25).

- **Step 1** — built — PR #1341 — The host: what a yes does, checks, the hold, letters, the first
  payment that waits, keeping; migration 2570, ADRs 2370-2374
- **Step 2** — built — PR #1341 — The screens: Settings, Today, the person, the class list and the
  member's own. Left: a try on a real phone, and the payment provider's page in its test mode
- **Step 3** — not built — needs: step 2 — The lawyer's look (issue #1155), and only then on for a
  real business

## Questions for the owner

None open.
