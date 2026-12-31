# Stage 181: Members bring a guest

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
[stage 169](169-getting-in.md) (who gets in), [stage 178](178-waivers-photos-emergency-contact.md)
(signing from a link), and this stage's ADRs:
[2410](../adr/2410-one-rule-says-who-may-bring-a-guest.md),
[2411](../adr/2411-a-guest-is-known-again-by-what-they-give.md),
[2412](../adr/2412-a-guest-has-a-page-of-their-own-for-one-visit.md) and
[2413](../adr/2413-a-guests-place-goes-with-the-members.md). The drawings are in
[`.kim/mockups/gym/guests/`](../../.kim/mockups/gym/guests/) (`member-app.html#friends`, `#guest` and
`#friend`, `gym-screens.html#guests`).

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A member sends a friend a link. The friend signs the waiver before they come. The gym sets how many, how
often, and which plans get free ones.

## What each person can do

- **The member**: press "Bring someone" on a class, on a room they have booked, or for a visit. Type a name
  and a mobile, or pick somebody they brought before. They read what it costs and how many free visits are
  left this month. Both places are booked, or neither.
- **The friend**: open a link to a page of the gym's. It says when, where and what to bring, and asks for
  their name, email, birthday and signature. Then it says "You're set for Tue 5:30 pm" and how to get in. No
  app. The link is for that one visit.
- **The desk**: see "Tom, guest of Priya" on Who's in now and on the class list, whether he has signed, and
  that there is no photo of him, so his ID is checked. Bring a guest in for a member, and let one past an
  ordinary rule with a reason.
- **The gym**: Settings, Guests.

## Settings

| Setting | Starts as |
| --- | --- |
| Members can bring a guest | off |
| At a time | 1 |
| The same person can come | any number a month, 3 times in 12 months, any number ever |
| The youngest guest | 16 |
| The member has to be there | on |
| A guest can come with nothing booked | on |
| Free ones for each plan | none |
| Price after that | the casual price |
| Pay with a visit from a pass | no pass |
| Class types and rooms that differ | none |

A running gym has guests off, and nothing about it changes.

## Not here

Bringing a friend to join (piece 49), guests at an event (stage 183), people who pay to watch, and a coach's
free passes for their clients.

## Acceptance criteria

1. A fourth visit in a year is refused when booking, at the desk and at the door, whoever brings them.
2. A room set to once ever refuses the second visit and says how to buy their own.
3. A guest can't get in when the member has left or never came.
4. Two members can't both bring the same friend on the friend's last visit.
5. A 13-year-old is refused where the youngest is 14.

## Decided by the build

Small choices, each one the owner can change:

- "This year" is any 12 months, before or after the day. A month is the calendar month at the gym.
- A member is taken to have left three hours after they checked in, as Who's in now has it.
- A price is asked for two hours after the class ends, once they came, on the member's next payment. One who
  never came costs nothing, and a free visit or a pass's visit comes back.
- A class charges its casual price. A visit with no class has none, so it takes the amount on the setting. A
  room's own price is for everybody it is booked for.
- A member whose plan only gets them in for bookings brings a guest to what they have booked, since a visit
  would stop them both at the door.
- Nobody is texted. A friend with an address is emailed the link, and one with a mobile alone has a link the
  member passes on.
- Someone under the age for signing is signed for by a parent at the desk.
- A member can book ten guests a day, and send five links for one visit.
- Moving a room booking, or changing to another class, cancels its guests, who are told. The member reads that
  first. When the gym changes the class's time instead, the guest keeps their place.
- The same friend can't be a guest in two places at the same time.
- A friend with a plan, an order or a booking of their own but no email address signs at the desk, not on a
  link somebody else holds.
- A guest gets the host's emails that they are coming and that it is off, and not the booking emails as well.
- A place given away because nobody came in time goes for a guest too, and costs nothing. The desk can still let
  them in, and the visit is on again. A guest who is ticked in stays when the member is late.
- A member who is on hold, suspended or paused brings nobody. A booking lost in a suspension takes its guests.
- The friend's page asks whom to call in an emergency when the gym asks its members. It lists what to bring, and
  the desk lends or sells what they don't have.
- Somebody added at the desk as a walk-in is nobody's guest, and doesn't count towards the limits.
- A guest at an event keeps the ticket's own link. The two pages share how they are signed.

## Status

- **Step 1** — built — PR #1437 — The rule, the friend's link, the door and what follows a cancelled place,
  in the host. ADRs 2410 to 2413. Migration 2610, which only adds.

- **Step 2** — built — PR #1437 — The screens: "Bring someone" and "Bring a friend" in the app
  (`native-guests`) and on the website (`web-guests`), the friend's page (`/guest/<id>`), Settings, Guests, and
  guests on Who's in now, the class list and a person's page. No drawing shows the desk's part: it waits for
  the owner's look. Waits for a real phone: sharing the link from the app, and the map.
