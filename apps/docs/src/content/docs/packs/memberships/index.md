---
title: "Memberships"
description: "What a gym sells its members, membership plans at one or more prices and passes bought once, and the classes and one-to-one sessions each pays for."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

What a gym sells its members, membership plans at one or more prices and passes bought once, and the classes and one-to-one sessions each pays for.


## What it is for

Memberships is what a gym or studio sells its members. A **membership plan** gives unlimited
classes, or a number a week or a month, and has one or more prices, each paid weekly to yearly or once
upfront; a **pass type** is bought once (a pack of ten
classes that expires, a drop-in as a pass of one, an intro offer once per person, ten personal
training sessions). What a member holds, a membership or a pass, pays for their bookings in the
[Bookings](/packs/bookings/) pack: its classes, and its one-to-one sessions when it says it pays
for them. The limits (how many uses, which class types or services, which days and times) are
refused by the host for every writer, never by a screen.

It requires Bookings: the class types and services a plan names, and what it pays for, are
Bookings'. It needs no Programs.

## Concepts

- **Plan** (`memberships.plan`): a membership someone can join, with its uses per week or month
  (empty: unlimited), what it pays for, a free trial and its pausing rules. It may be listed
  under a group and has a place in the order.
- **Price** (`memberships.price`): one way to pay for a plan: an amount (zero is allowed), how often (every
  so many weeks, months or years, or once, upfront), how long it lasts (no contract, or a number of
  weeks, months or payments), and the price it moves to afterwards. A hidden price is read and sold by
  staff only. Changing one changes nothing for people who have joined.
- **Where it works**: a plan or a pass type works at every location, at the member's home location,
  or at the ones chosen, and what it grants keeps the same. A class somewhere else is refused as "Not
  in your plan", with what covers it. A price may differ at a location: a member pays the one at their
  home location.
- **Joining fee** (`memberships.fee`): a name and an amount taken once, with the first payment, for every
  price of a plan or for one of them. Moving between plans without a break doesn't charge it again. See
  [Joining fees and late payments](/capabilities/late-payments/).
- **Contract, notice and leaving**: a price with a length may be a contract, which then keeps going at
  the same price, moves to another one or stops. A plan says how much notice a member gives (days, weeks,
  months or more payments), what leaving during a contract takes (only staff can end it, a set fee, a
  share of what is left, or nothing) and the reasons that make it free, with proof. What a member agreed
  when they joined is kept on their membership, whatever the plan says later. Notice and leaving fees are off
  until an admin turns them on in the pack's settings (`leavingOn`), and the setting says a lawyer should
  read them first. Someone told of a new price leaves with no notice and no fee until the day their
  message gives, whatever they agreed to.
- **Pausing**: a plan says who starts a pause (members, members who ask staff, only for a special reason,
  or staff), the shortest and longest, how much of a calendar year or of any 12 months it may take, the
  notice, what it costs, and whether it is added to a contract. A price may have limits of its own. What a
  member agreed when they joined is kept on their membership. A plan that was on sale before says nothing
  about it, so only staff pause it, for free, until the business changes that.
- **Pause reason** (`memberships.pausereason`): a special reason, such as an illness, that is outside the yearly
  limit: its longest or no set end, free or not, with proof or not. One list for every plan.
- **Payment day**: the day each member joined, or one day for everybody, set for the business and
  replaced on a plan that differs. The days until the first shared day are charged by the day or as
  a full payment.
- **Membership** (`memberships.membership`): a member's membership, granted by the host when their
  subscription to a plan starts and moved with it (on trial, active, past due, paused, ended).
- **Pass type** (`memberships.passtype`): a pass bought once, with its uses, how long it lasts and
  whether it is an intro offer.
- **Pass** (`memberships.pass`): a member's pass, granted by a paid order or given by staff.
- **What it pays for**: classes, one-to-one sessions, or both (empty: classes only); the class
  types and the services it covers (empty: every one); the days and times of day it allows. Each
  is copied from the plan or pass type onto what it grants, and nobody but the host changes it.

- **Rooms**: a plan may include rooms members book (`rooms`), with so many bookings a week or month
  (`roomUses`), counted apart from its classes. A pass pays for rooms when its
  type says so, for every room or the ones it names, from the same count as its classes.
- **When a pass's days start** (`startsOn`): the day it is bought or a first day the buyer picks
  (`firstDayAhead`), the first booking, the first visit, or the day staff start it, with a last day to
  start (`startWithinMonths`). It ends at the end of its last day, by the business's own clock. A pass
  type with none of this lasts from the minute it is bought, as before.
- **How many uses one thing takes** (`sessionUses`): "2 classes or 1 one to one each week" is one count of
  2, where a one to one takes 2.
- **Ages**: a plan or a pass type may be for some ages (6 to 12, 18 and over). It goes by the age of
  the person who will hold it, never of who pays.
- **[Who can have it](/capabilities/who-can-have-it/)**: a plan, one of its prices or a pass type may be for some
  people only: new people, coming back, locals, people with proof, families, people on a plan. A price
  for students also says what they pay once it stops being theirs.
- **Plan to suggest**: a pass type may name a plan. Three days before the pass ends its holder is emailed
  that plan, once, unless they have a membership or a longer pass, or it is not for them.
- **Needs**: a plan or a pass type may need a level or a skill first (an induction). It goes by what the
  person who will hold it has. Its page shows what is needed, and where to get it, in place of Join.
- **A free pass**: a pass type that costs nothing and is one each. A signed-in member or visitor takes it
  themselves with "Get it free", with nothing to pay. A pass that is one each may be had again after so many months.
- **Comes with**: a plan may name passes given free when somebody joins, each once a person, and a thing to hand
  over, which makes a task for staff. The plan's page says both before anyone pays.
- **A pass running out**: told 14 days before its last day and 3, with a link to book.

## How the pieces fit

- Plans and pass types declare [`sellable`](/reference/behaviours/#sellable): a plan with
  recurring billing whose subscription grants a membership (`recurring.grants`), with pauses,
  plan changes and cooling off; a pass type whose paid line grants a pass with its expiry, one per
  person for an intro offer.
- A plan names its prices with `recurring.prices` and the payment day with `recurring.payDay`. The
  host works out what joining costs (`subscription.quote`) and refuses a price the buyer may not read.
  A price paid once is an ordinary order that grants the same membership for its length.
- A plan names its notice and leaving terms with `recurring.leaving`. The host works out the last day,
  every payment until then and the fee (`subscription.leaving`), and refuses a cancel whose figures are not
  the ones the person was shown.
- A plan names its pausing rules with `recurring.pausing`. The host works out the lengths allowed, the fee, the
  day they are back, the next payment and the contract's new end (`subscription.pausing`), and refuses a pause
  whose figures are not the ones the person was shown.
- Plans and pass types say they are used in person (`usedIn`), so the phone app may take a card for them.
  A plan with online courses in it is online, and is joined on the website (ADR 2310).
- Memberships and passes declare [`allowance`](/reference/behaviours/#allowance) as holders: a
  Bookings booking spends a use when it is booked, and an appointment does when the holder pays
  for sessions and covers its service. The database refuses a spend past the limit, for every
  actor.
- Plans and pass types declare [`ages`](/reference/behaviours/#ages): the host refuses starting a
  plan, changing to one, buying a pass or giving one to someone outside them, and says the age. A
  person on the staff may give a pass anyway, which the pass keeps with the reason.
- Buying asks the agreement point `membership` ([Agreements](/capabilities/agreements/)).

- What a business's rules read (stage 82, ADR 1020): the pack's measures are the state of a
  person's latest membership, whether they are on a trial, days since joining (their membership
  started, or their trial became paid), days in their membership's state, payments failed in a row
  (failed attempts since the last paid invoice, which the host counts from the provider's events),
  days until a trial ends, and classes left on a pass.

**In the admin's menu** the pack names no section of its own (ADR 1000): its lists (membership
plans, memberships, pass types, passes) suggest the place `people`, which its settings are about
too. Where they sit is the client's preset's (the gym's Members), each place a few tabs over the routes that exist; with no preset, the menu has one place per suggested key. Its settings and set-up lists are edited in Settings → Your business, under the same place.

## Main flows

1. **Make a plan.** The plan editor (Plans and passes) holds the name, what it includes, the prices,
   the joining fees, the payment day, the ages it is for and who can have it, with a phone beside them
   showing what members will see. Save
   it as a draft or put it on sale. It needs `memberships:plans`; an assistant's save waits for a
   person to approve it.
2. **Sell a plan or a pass.** The plan page shows each price, how often it is paid, the contract, what
   is paid today and what follows, the notice and what leaving early takes. Where the plan allows it, they
   choose a later day to start and pay nothing for the plan until then. A member buys on the web (`plans`, `passTypes`, `buy`); a verified
   payment grants the membership or the pass. Where one has ages, a parent sees the plans that fit
   each child, and someone told a plan is not for them sees the ones that are. "Who is it for?" is
   themselves or a linked child: the parent pays and the child holds it. An [offer](/packs/offers/)
   shows the usual price crossed out, the lower one and what follows it; a code is typed beside the
   total. A price that needs a card or a postcode asks for it there.
3. **Spend it.** Booking a class, or staff booking a one-to-one session for a client, spends a
   use from the holder whose use would lapse first; a cancel in time gives it back.
4. **See what is left.** A member reads their own and a linked child's (`mine`); staff read a
   person's (`holdings`). On a person's page the holdings screen ("What they hold") is a section
   of the `overview` tab, and the lists of their memberships and passes are sections of the
   `payments` tab (ADR 1000).
5. **Give or void a pass by hand.** A person on the staff with `memberships:passes` gives a pass
   (`givePass`, with what its type pays for) or voids one (`voidPass`), starts one that waits for staff
   or moves its days, with a reason (`movePass`), and gives another that starts the day after one ends.
6. **Change, pause or cool off a membership.** A member upgrades or downgrades, or moves to another
   price (one paid at another time starts when what is paid runs out). They pause it on the website or in
   the phone app: from which day, how long, then what it costs, when they are back, the next payment and the
   classes that would be cancelled, before one button. They come back early or make it longer the same way.
   A rule that stops them says which, and the day it stops applying. For a special reason they ask, with
   a photo when proof is needed, and staff answer from the memberships screen. Staff pause anyone on the
   membership's page in Subscriptions, past any rule with a reason. A new member ends it within the cooling-off days for a refund a person approves.
7. **Leave.** A member opens Cancel membership on the website or in the phone app and reads their
   last day, each payment still to come and any fee before they press the button. They can keep it until that
   day. A reason that makes it free takes a photo of the proof, and staff say yes or no. Where only staff can end
   a contract, cancelling sends them the request. Staff end a membership for someone on its page in
   Subscriptions: after the notice, when the contract ends, on a day they choose or now, with or without the
   fee, always with a reason.
8. **Say what happens when someone gets too old.** A plan with ages moves its holder to another plan
   and price on that birthday, ends, or asks the family, who are told some weeks before (`tooOld`).
9. **Look after the ones that need someone.** The memberships screen (`queue`, placed with the
   people) lists the members who asked to leave or to pause and wait for an answer, and the memberships whose payment is failing, whose first payment is not made, that
   are set to end (when the period ends, or on a date set at the payment provider) or are paused,
   grouped, each with its holder, plan and price.
10. **Read the dashboard.** Its months are the business's months and its weeks the weeks of the
   classes' own local dates, whatever the time zone (ADR 0871).

## What is built

Stage 32b's steps 5 to 7, as the code has them: plans, memberships, pass types and passes, buying
and granting, spending by Bookings' bookings, plan changes, pauses, cooling off, the dashboard,
views, blocks and the section of My account. The section (`memberships-mine`) shows the member's
memberships and passes and each linked child's under the child's name, and their membership
subscriptions through My account's one subscriptions part (cancel, keep it going, change plan,
cool off); the card is My account's Payment method section, not this one. Since stage 49's step 5, plans and pass types say
whether they pay for classes, one-to-one sessions or both, and which services, and Bookings'
appointments spend them. Stage 151 adds plan prices, the plan editor and
the phone app's plans screen, and stage 171 joining a plan and buying a pass there, by card. Stage 160
adds joining fees. Stage 161 adds contracts, notice, leaving fees, starting on a later day and the emails
that go with them. Stage 162 lets members pause themselves, with a fee if the plan has one. Stage 168 adds where a plan and a pass work, and prices by location. Stage 170 adds
who can have a plan, a price or a pass, offers on them, and the email before an intro ends. Stage 182 adds when a pass's days start, days in a row, rooms on a pass, how many uses one
thing takes and the messages before a pass runs out. Stage 187 adds free passes, a pass once in so many months and
what comes with a plan. Not in the
code: showing members what a pass pays for in sessions (stage 49's step 6), and the memberships import.
The prices have run on the pretend payment provider
only, never on a real Stripe account.


## Reference

Generated from the code:

- [Data model](/packs/memberships/data-model/)
- [Operations and tools](/packs/memberships/tools/)
- [Permissions and roles](/packs/memberships/permissions/)
- [Screens](/packs/memberships/screens/)
- [Messages](/packs/memberships/messages/)
- [Settings](/packs/memberships/settings/)
- [Decisions](/packs/memberships/decisions/)

The specification is stage 32's, [32-memberships.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/32-memberships.md).

This page is [memberships/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/memberships/docs/overview.md), written by hand beside the code.
