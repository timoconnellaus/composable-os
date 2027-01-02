# Stage 191: The whole gym, tried end to end

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md), the gym's product skill
([`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md)) and stages 146 to 190, which built the
parts. New: [2510](../adr/2510-a-declaration-is-kept-as-it-was-written.md),
[2511](../adr/2511-one-yes-for-every-automatic-email.md),
[2512](../adr/2512-a-demos-past-is-written-at-once.md),
[2513](../adr/2513-a-new-business-picks-how-it-starts.md) and
[2514](../adr/2514-a-packs-manifest-is-kept-between-calls.md).

Status: **spec agreed** (owner, 2026-12-25), as part of the gym app plan. The owner let it start without an
agreed PRD, this once (2027-01-02). Progress is in the Status section.

## Status

Piece 51, the last of the gym app plan. Numbers: migrations 2710 to 2719, ADRs 2510 to 2519.

- **All steps** — built — PR #1505 — The demo gym from one command, eight days in the life of a gym as browser tests, two ways to start, help pages for a gym, a test for what starts switched off, a rush test, and the faults found; migration 2710, ADRs 2510-2514

## Goal

Know that the gym works as one thing. Every piece was built and tested by itself; this tries them together, the
way the people of a gym would, and fixes what doesn't hold.

## What it is

1. **Kestrel Lane Gym, in full.** `pnpm demo:load` makes it from nothing, the same every time: two locations,
   200 members and six months of history.
2. **Eight days**, each a test through the real screens of the website, the app and the admin
   (`apps/app/e2e-gym/`): a new person, a parent of two, a regular, somebody leaving, somebody who owes, a
   coach, the front desk and the owner. The day's emails are read where they would have been sent, and the
   clock is the gym's own.
3. **Two ways to start.** A new gym picks Classes or Open gym and gets sensible values, all changeable.
4. **What waits for a lawyer starts switched off,** whichever way a gym starts, and its setting says why.
   `apps/runner/test/gym-off-until-a-lawyer.test.ts` fails when one is on.
5. **Help for a gym:** a section of the docs site, a page for each part, with pictures of the demo gym
   (`products/gym/help/`).
6. **Large text, small phones and less motion.** The member's screens hold at twice the text size and 320
   points wide, and nothing slides for somebody who asked for less motion.
7. **Speed.** A day of the timetable and the app's calendar answer in under a second with the demo's history.
   `apps/app/e2e-gym/rush.mjs` has a hundred members open the timetable and book inside a minute.
8. **One word for one thing,** on every screen and in every email.

## Settings

| Setting | Choices | Starts as |
| --- | --- | --- |
| How do people use your gym? (asked once, as a gym is set up) | Classes, Open gym | Classes |

Users and roles gains "Turn off sign-in", for somebody who has left.

## Not met

- **The demo in under two minutes.** It takes five to six. Nearly all of it is the host's own rules, run on
  every booking, and a demo made around them would not be the same gym.
- **Home in under a second,** measured on one machine that ran the server, the database and the browser
  together: about three, for 23 calls at once. Each call alone is under 0.4.
- **The staff timetable** opens in about 1.4 seconds there; it was 3.7.

## Not tried

VoiceOver, TalkBack, a real phone, a real card terminal or lock, and Stripe's test mode. Each stage's own list
of what to try by hand still stands.

## Left out, and why

- **A month's sales on a screen.** The report exists for AI and export; its screens are stage 52's.
- **A confirmation for a visitor who books a free class** before staff approve it. Their address was typed by
  somebody nobody knows (ADR 0590); whether to send it anyway is the owner's to say.
