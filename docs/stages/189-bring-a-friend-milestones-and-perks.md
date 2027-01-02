# Stage 189: Bring a friend, milestones and perks

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
[stage 181](181-members-bring-a-guest.md) (guests), [stage 155](155-gym-credit-and-gift-cards.md) (credit),
[stage 160](160-joining-fees-and-late-payments.md) (amounts on a next payment), and this stage's ADRs:
[2490](../adr/2490-a-friend-is-tied-to-the-first-link-they-use.md),
[2491](../adr/2491-a-reward-on-a-next-payment.md),
[2492](../adr/2492-milestones-are-read-from-visits.md) and
[2493](../adr/2493-a-perks-code-shows-when-it-is-asked-for.md). The drawings are in
[`.kim/mockups/gym/guests/`](../../.kim/mockups/gym/guests/) (`member-app.html#friends`, `#perks`, `#me`,
`gym-screens.html#rewards`): the same files as stage 181's. It replaces step 9 of
[stage 34](34-offers.md), which was agreed and never built.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A reward when a friend joins and stays, a shout-out at 50 and 100 visits, and local offers for members.

## What each person can do

- **The member**: copy or share a link of their own. See each friend by first name: "Joined, 12 days to
  go", "$30.00 added on 4 Mar". Give a friend a visit of their own, when the gym gives those. Read "100
  visits!" on Home. Open Perks, and press one to see its code.
- **The friend**: open the link, leave a name and an email, and join within the days given. They get an email
  saying what is true: whose link counts, or that it can't.
- **The desk**: see "100th visit" beside a name on the class list, what somebody was given, and take a reward back.
- **The gym**: Settings, Rewards.

## Settings

| Setting | Starts as |
| --- | --- |
| Bring a friend | off; $30.00 off the next payment for each when it is turned on |
| The friend has to stay | 14 days (days, or payments made) |
| Counts for | every membership; never a trial, and a pass only when it is chosen |
| Most rewards a member can have in 12 months | none |
| The friend joins within | 90 days of using the link |
| A visit to give away | off |
| Milestones | off; 50 and 100 visits with a shout-out when it is turned on |
| Perks | none |

A running gym has none of it, and nothing about it changes until somebody sets it.

## Not here

Points and tiers, prize draws, and rewards a company pays.

## Acceptance criteria

1. Two members refer one friend: the earlier link wins, and both are told what is true.
2. A reward is given once, even if the friend leaves and joins again.
3. Four free weeks move the next payment by exactly four weeks.
4. Somebody who said no to shout-outs never appears in one, and gets a private "100 visits!" instead.
5. A friend already on file as a member, or a member in the last two years, doesn't count, and one who uses the
   link after joining reads "It has to be before they join."
6. A friend who leaves, or is paid back, before the time is up brings no reward.
7. Somebody under 18 is never in a shout-out.
8. A perk for chosen plans, locations or time as a member is refused to anybody else, code included.

## Decided by the build

Small choices, each one the owner can change:

- Time starts at the friend's first paid day: a trial's days don't count. It never ends inside cooling off.
- Both rewards are given at the same moment, once the friend has stayed.
- Money off is never more than the payment, and what is left goes to the next one. A payment too small to
  charge for (under $1.00) is made nothing, or left at $1.00. When no payment is coming it becomes credit.
- Free time waits while a payment is owed, during a pause, or while another change to the plan is under way.
- A change of plan or a pause waits a few minutes while free time is being added to that plan. One that only waits
  for approval gives way, and is worked out again after the change.
- Money off on a payment that failed stays with that payment. If the plan ends and staff write the payment off, it
  goes back to the person.
- A friend who used two links with two addresses counts for the link they used first. The other member is told that it
  was another link.
- "$25 off with an end date" is credit that runs out: credit already pays in the shop and for bookings.
- A child's own link counts for the child; the money is on whoever pays for them.
- Whoever is over the most in a year is told so, and the friend still gets theirs.
- A milestone is given for the visit that reaches it, from the day milestones are turned on. Visits brought in
  from an old system count, and give nothing by themselves.
- A shout-out waits two days for somebody to be asked to post it, then is let go.
- Community posts a shout-out in the hour, between 6 in the morning and 11 at night.
- The member never reads that a friend was a member before: a link could be used to ask who is one.
- A plan at a special price that is about to end waits for that before it gets free time.
- Somebody told of a new price (stage 188) gets their free time once that price has started, so the day their message
  said stays true. One whose free time is being added is told of the price a day later.
- Free weeks don't make a contract longer, and move somebody off a shared payment day.
- For years, somebody brought in from an old system counts from the day their membership says it began.
- Nobody is texted. Emails go to the member, and for somebody under 18 to their parents.

## Status

- **Step 1** — built — PR #1485 —
  Settings, Rewards; the friend's page at `/friend/<code>`; Bring a friend, Perks and
  the milestone's card for the phone app and the website; Friends and rewards on a person's page; "100th visit" on
  the class list; Community's shout-out; the demo gym. Migration 2690 only adds and can be rolled back.
- Not checked: money off and free weeks against Stripe's test mode (the subscriptions runbook, part 13), and the app's
  screens and sharing the link on a real phone.
