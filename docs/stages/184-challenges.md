# Stage 184: Challenges

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
ADRs [2440](../adr/2440-counting-what-people-did.md),
[2441](../adr/2441-who-is-on-a-challenges-board.md), [2442](../adr/2442-joining-a-challenge.md) and
[2443](../adr/2443-credit-from-a-packs-tool.md) (this stage's shape),
[ADR 2160](../adr/2160-people-choose-to-be-shown-to-each-other.md), stages
[149](149-community.md) and [156](156-the-home-feed.md); the drawings in
[`.kim/mockups/gym/community/`](../../.kim/mockups/gym/community/) (`member-app.html`,
`gym-screens.html`) and the built screens in
[`.kim/mockups/gym/challenges/`](../../.kim/mockups/gym/challenges/); code:
`packs/community/challenge-*.ts`, `packages/core/src/visibility/tally.ts`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A gym runs "20 classes in 8 weeks" with nobody keeping a chart on the wall: one card on Home, one
press to join, and classes that count by themselves. Whoever wants to be on the board is, and whoever
makes it gets what the gym promised.

## What a member sees

- **A card on Home**: each challenge that is on, how far along they are ("14 of 20 classes"), or how
  many people are in it. A finished one they were in stays for two weeks.
- **Before joining**: what counts, what they have done already, the prize, the price, the last day to
  join, and **Join**. One that costs something is paid by card in the app, or at the desk where the app
  takes no cards.
- **Once in**: a ring with their count, how many to go, the last ones that counted, and the board.
  "About 4 a week gets you there" shows only while that can be done. Nothing says anyone is behind,
  and there is no streak to lose.
- **The board**: "Priya N", with a switch under it to come off. Off to start with.
- **Its chat**, where the business gave its group one: a row that opens it, with how many messages are
  new. For someone under 18, their parent is in the group and its chat, never the child.
- **A number they add** (km, minutes, steps), for any day of it up to today. They can delete it.

## What counts

Classes (all or some types), visits, workouts finished in the app, a number people log, or the best
result in one test. An unticked class doesn't count. Staff put a count right with why, which the
person reads. Body weight and body fat are never a challenge.

## What staff see

Members, Community, **Challenges**: what is on, coming, in draft and finished. One opens on who is in
it, the furthest first, with who made it and who has gone quiet (two weeks with nothing; only staff see
it). From there: Give, put a count right, add someone or take them out, message everyone in it, post
the shout-out, print the list, edit, call it off.

## Settings (each challenge)

| Setting | Choices | Starts as |
| --- | --- | --- |
| What counts | classes, visits, own workouts, a number they log, a result in a test | classes |
| Target | a number, or as many as they can | 20 |
| Dates | from a day, for 1 to 12 weeks or until a day; a last day to join | today, 8 weeks |
| Who can join | anyone, or as for an offer (stage 170); ages | anyone |
| Price | for people on a plan, and for everybody else | free |
| Board | on, off; places or bands | on, places |
| Prize | none, credit, a product, an entry in a draw | none |
| Shout-out | on, off | off |
| Group | on, off | off |
| Chat in the group | on, off; it also needs Chat in groups, in Community settings | off |
| Program for whoever joins | one of the gym's | none |

## Not here

Teams, points tables, awards such as most improved, before and after photos, heart rate, a parent
joining for a child, and challenges on the member's website.

## Acceptance criteria

1. A class ticked late, or unticked, changes the count the same minute.
2. One class counts once in a challenge and can count in two challenges.
3. Someone who comes off the board is on it for nobody, by any tool, from then on.
4. It ends at midnight in the gym's time zone.
5. Body weight and body fat can't be a challenge and are on no board. Nobody under 18 is on a board.
6. Joining is one press, and a second one changes nothing. Its ages and who it is for are asked however
   someone gets in.
7. A prize is given once, by a person, however many press.
8. No message tells anyone they are behind.
9. Whoever joins is in its group and its chat, a child's parent in the child's place, and out of both
   when they leave. While chats are off, nobody is shown one.
10. It works in a business with none of Bookings, Programs or Memberships.

## Migrations and numbers

ADRs 2440 to 2449, migrations 2640 to 2649. No migration was needed: the objects are the pack's.

## Suggested build order

1. Counting, and who is on a board (the host)
2. Challenges in the Community pack: objects, tools, joining, paying, the prize
3. The member's card and pages
4. The staff's screens, the demo gym's challenge and the docs

## Status

- **Step 1** — built — PR #PRNUM — Counting what people did, and who is on a board

- **Step 2** — built — PR #PRNUM — Challenges in the Community pack, with joining, paying and the prize

- **Step 3** — built — PR #PRNUM — The card on Home, a challenge's page, its board and adding a number

- **Step 4** — built — PR #PRNUM — The staff's screens, the demo gym's challenge, and the docs
