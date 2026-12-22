# Stage 104: Tradies, the first version

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Job, Visit, Shift,
Stock, Invoice, Text history, Message writer, Saved message), the
[`product-tradies`](../../skills/product-tradies/SKILL.md) skill,
[`docs/domains/trades.md`](../domains/trades.md), the plan
`.kim/plans/2026-12-22-tradies-walkthrough.md` (every screen, every setting and its default, and
where each came from) and the mock-ups in `.kim/mockups/trade/walkthrough/` (01 to 14); ADRs
[0756](../adr/0756-the-jobs-pack.md) (Jobs),
[1180](../adr/1180-products-in-repositories-of-their-own.md) (where a product definition is
written) and [1320](../adr/1320-a-persons-texts-as-one-history.md) (texts); stages
[39](39-jobs.md), [35](35-invoices-quotes.md), [45](45-rostering.md),
[58](58-timesheets-leave.md), [61](61-accounting-sync.md) and
[98](98-text-history-and-the-message-writer.md); code: `packs/jobs/`, `packs/rostering/`.

Status: **spec agreed (owner, 2026-12-22).** The owner watched the walkthrough's recordings, heard
that the rough size is months, and said by voice at 4:49 pm: "Start building it. Don't wait." That
covers building on branches. Nothing merges to `main`, goes to staging or goes live until he says
so, and no outside service is signed up to, installed or paid for. Each step below is specified
from the plan when it is started; what the plan left open is decided while building and recorded
under "Decided while building".

## Goal

A trade business of one person or fifteen, in any trade, runs a job from the first word of it to
the money: a customer's job or a work order from another business, priced by the hour, at a fixed
price or by a quote, booked for a window or for whole days, done on the phone, reported, invoiced
and paid. Each business chooses how it works through settings that start from its trade's usual
way.

## What is public and what is private

The owner, 2026-12-22: the product code and the plans may be in this public repository; the
deployment of a real business goes in a private repository. The pattern is the one this
repository already has (ADR 1180, stage 92):

- **Here:** packs (`packs/jobs`, `packs/rostering`), the platform, blocks, the plans and mock-ups,
  and the fixture product the tests run on. Sample data is made up.
- **In the private repository:** a deployed host (`hosts/<id>/host.ts`), a real business's
  settings, people, prices and names, its secrets and environments, and the infrastructure code.
- **The Tradies product definition** (`products/tradies/product.ts`: its packs, menu and words)
  is the private repository's under ADR 1180 decision 1 ("trades, still to be written, is written
  there and never in public"). This stage therefore builds what the definition will name (packs,
  screens, settings, operations) and writes no `products/tradies/` here. What the definition must
  say is listed under "For the product definition". If the owner's answer of 22 December is meant
  to change ADR 1180 for the definition itself, that is his to say; until then it stays out.

## Checked against the code

The plan's build plan was read against this branch on 2026-12-22. What the code says otherwise:

1. **Steps 1 to 3 cannot be built side by side.** Each changes `packs/jobs/index.ts` and
   `packs/jobs/tools.ts`, one file each. One builder takes them in order.
2. **Step 4 is mostly built.** Stage 98 (steps 1 to 5, on this branch) keeps every text, shows the
   reply in the conversation, lets staff send one, and has saved messages with the Jobs starters
   (`packs/jobs/client/texts.ts`, the `jobs-texts` block). Left: the chat inside each Tradies
   screen (it arrives with that screen's step), a held text with Undo, the count on Home and the
   mark on a row when a reply arrives, and a real text provider (stage 30 step 8), which needs an
   account and is held.
3. **A setting is text, a number, a switch or a choice** (`settingManifestSchema`). There is no
   list setting, so the kinds of business that order work are one switch each.
4. **Jobs declares no licence on a visit type.** Its description says a visit type holds "what a
   person must be qualified for", and no field does. Rostering's qualifications are for a kind of
   shift, and a crew place's kind is its visit type, so the licence is a Rostering qualification
   for that visit type, not a new field. Step 1 shows it on the price list and adds none.
5. **Stage 58 step 7 (the Jobs seam) is built**, so step 10 waits only on stage 39 step 8b.
6. **The office screens' views were written by the FigCraft generator** (stage 96), which has
   stopped. A new screen is composed by hand from the shared parts (`blocks/ui-*`,
   `packages/ui`), as `jobs-texts` is, and checked against its mock-up.
7. **Three steps wait on something outside:** step 4's provider account, step 12 (the payments
   provider's phone kit and the card schemes' approval) and the Xero gatekeeper in step 16
   (stage 61 step 8 needs a Xero test organisation). The rest of each is built against the fake.
8. **There is no Tradies product in this repository**, and ADR 1180 says there will not be. The
   plan's choices about the menu (Build and Ask AI off, the tab named for the kinds of account,
   Hours in place of Roster) are the definition's.

Confirmed as the plan says: stage 39 has 6 of 10 steps built, stage 35 has 6 of 12, stage 61 has
4 of 9; Jobs has two ways to charge, three seeded rates, visits with their states, crew places as
shifts, lines, variations, the sign-off and the parties on a job.

## Decided by the owner (2026-12-22)

The plan's table "The product choices, settled 22 December" is the record. In short: every trade
and every way of working, through defaults and settings; multi-day jobs and the one-person
business on the phone are in; supplier orders later; route planning is a bought service, off by
default, none chosen; Xero first, then MYOB, payroll left to them; usual hours replace the
roster; the schedule has one row per crew; a work order can be urgent; a quote's deposit has a
business default and can be changed on one quote; First name required and Last name optional
wherever a person is added; every form marks required and optional; Build is off; Start driving
opens the phone's maps app; Saved messages sits in Jobs settings.

Not to be built yet, because they are being redrawn: the three one-person phone flows (mock-up
14), and hours on a TAFE day, which is now a warning the office can override for that day.

## Suggested build order

Each step names what it reuses and gives the reason for anything new. Sizes are the plan's.

1. **The trade's settings** (M). The trade and its word for a person; whether other businesses
   order work and their kinds; visits, quotes and deposits; prices in and out of hours; the price
   list by type of work, with a starter list for each trade; the Jobs settings page.
   *Reuses:* Jobs' typed settings and core's `extensionSettings.list` and `.update`; Jobs' visit
   type (the type of work) and rate objects; the Set-up page pattern (`SettingSentence`,
   `RecordSection`, `QueueGroup`, `WorkRow`, `PageHeader`) as Rostering's Team settings uses it;
   the display helpers for money. *New:* settings and fields on what exists; the trades' starter
   lists (`packs/jobs/trades.ts`), because no pack holds them; one tool that adds a trade's
   starter list, because set-up runs before the trade is known; the `jobs-settings` block.
2. **Ways to price, and urgent** (M). Call-out then hourly, a fixed price for a type of work,
   quote first; urgent on a job, first in its group everywhere.
   *Reuses:* the job's `billing`, the rates, lines and `billable`. *New:* fields on the job.
3. **Work orders** (M). The ordering business's number and spending limit on a job, the six
   groups, typing one in.
   *Reuses:* the job's parties, organisations and people, `enquire`, the `jobs-work-orders` block.
4. **Texting inside the Tradies screens** (S, was L). See "Checked against the code", 2.
   *Reuses:* all of stage 98. *New:* nothing but the held send and the reply marks.
5. **Quotes for a job** (L). Written from the price list, the deposit (changed on one quote,
   warned over a state's limit), stages, and acceptance moving the job.
   *Reuses:* stage 35's quotes and acceptance (step 6), Jobs' estimate lines, stage 39 step 9.
6. **The customer's link** (L). Accept a quote or a variation, pay a deposit or an invoice, see
   the visit time, with no account.
   *Reuses:* `agreements.record` (stage 39 step 4), stage 39 step 6, stage 35 step 8.
7. **The schedule by crew** (L). Crews, the week and day by crew, "To arrange", Book and Move with
   "Who is told", a visit that fills whole days as one bar.
   *Reuses:* the `jobs-schedule` block, `bookVisit`, `moveVisit`, the crew places as shifts.
8. **Usual hours** (M). Usual hours on a person, exceptions, Hours in place of Roster, crews
   following them, time off sending visits back.
   *Reuses:* Rostering's patterns, unavailability and time off (stages 45 and 58).
9. **The crew's day on the phone** (L). *Reuses:* `jobs-native-my-day`, `jobs-native-parts`,
   `myVisits`, the mark tools, `addMaterial`, the sign-off, the texts hooks.
10. **Time on a job** (M). *Reuses:* stage 58's time entries and the Jobs seam; stage 39 step 8b.
11. **The whole job on the phone, for one person** (L). Waits for its mock-ups.
12. **Card on the phone** (M). Held: see "Checked against the code", 7.
13. **Over the limit** (S). *Reuses:* variations and their approval, the texts and mail paths.
14. **Job report and invoice** (M). *Reuses:* stage 35's invoices, `billable`, the PDF writer.
15. **Getting paid** (M). *Reuses:* stage 35's recorded payments.
16. **Xero** (M). *Reuses:* stage 61's contract, outbox and fake; its steps 5 to 7.
17. **Setting a business up** (M). *Reuses:* step 1's settings and tool, product setup (stage 91).

### What can be built side by side

By the files each touches. "Cloud" means a builder with only the code from GitHub and a Postgres
in its environment could build and test it; "this Mac" means it needs the phone emulator, the
`kim` recordings or the other worktrees.

| Builder | Steps | Files | Where |
| --- | --- | --- | --- |
| A | 1, 2, 3, then 5 and 7 | `packs/jobs/` | This Mac or cloud; one builder at a time in the pack |
| B | 8 (not the TAFE-day screen) | `packs/rostering/` | Cloud for the rules and tests; its screens are checked against the mock-ups, which are in the branch |
| C | The base of 5, 6, 14 and 15: stage 35 steps 7 and 8 and stage 39 step 6 (sending a quote or invoice, and the customer's page by link) | `packages/core/`, `apps/app/` | Cloud, against the fake mail and payments providers |
| D | 16 without the Xero gatekeeper: stage 61 steps 5 to 7 | `packages/core/` (accounting), `apps/app/` (its admin screens) | Cloud, against the fake |
| This Mac only | 9, 11, 12 | The native blocks | The Android emulator and the owner's phone |

Two builders who each add a migration or an ADR take their own numbers: A has ADRs 1380 to 1389
and expects no migration; B migrations 1900 to 1909 and ADRs 1390 to 1399; C 1910 to 1919 and
1400 to 1409; D 1920 to 1929 and 1410 to 1419. C and D both touch `apps/app`: C the public
routes, D the admin's accounting pages.

## For the product definition

What `products/tradies/product.ts` must say, in the private repository:

- Packs: Jobs and Rostering. The theme is `Tradies`.
- The Build link and Ask AI are off. Today stays.
- Jobs settings holds Jobs' settings page and Saved messages; the price list is on that page.
- With work ordered by other businesses on, the menu shows Work orders and Customer jobs; with it
  off, one list called Jobs. The tab under People is named for the kinds the business has.
- Team shows Hours, not Roster.

Where the menu depends on a business's settings (the last two), the pack's screen decides from the
settings it reads; a product definition is not stored per business (ADR 1000).

## Decided while building

Reversible choices, made by the builder. A product choice that is the owner's is asked, not made.

- **The trades.** The plan names seven. The list a business picks from is longer, from the
  trades Australian licensing bodies and the market list name: plumbing and gas, electrical,
  air conditioning and refrigeration, building, carpentry, painting, landscaping and gardening,
  roofing, tiling, plastering, flooring, concreting, bricklaying, fencing, glazing, locksmithing,
  handyman work, pest control, cleaning, and "another trade". Each has a word for its people and a
  starter list; "another trade" has "technician" and a short general list.
- **The starter lists live in the Jobs pack** (`packs/jobs/trades.ts`), as data. Jobs is the pack
  for trade and service work (ADR 0756), a business with no trade set sees none of it, and set-up
  runs before the trade is known, so a product's setup cannot hold them.

## Acceptance criteria

Written for each step when it is started, in its Status bullet's words and its tests.

## Status

- **Step 1** — in progress — branch `timoconnellaus/tradies-build` — The trade's settings

- **Step 2** — not built — needs: step 1 — Ways to price, and urgent

- **Step 3** — not built — needs: step 2 — Work orders

- **Step 4** — not built — needs: stage 98 step 6 — Texting inside the Tradies screens

- **Step 5** — not built — needs: step 2, stage 35 step 7 — Quotes for a job

- **Step 6** — not built — needs: step 5, stage 39 step 6, stage 35 step 8 — The customer's link

- **Step 7** — not built — needs: step 3 — The schedule by crew

- **Step 8** — not built — Usual hours

- **Step 9** — not built — needs: step 7 — The crew's day on the phone

- **Step 10** — not built — needs: step 9, stage 39 step 8b — Time on a job

- **Step 11** — not built — needs: step 5, step 6, step 9, its mock-ups agreed — The whole job on the phone, for one person

- **Step 12** — not built — needs: step 11, the payments provider's phone kit — Card on the phone

- **Step 13** — not built — needs: step 3 — Over the limit

- **Step 14** — not built — needs: step 3, stage 35 step 7 — Job report and invoice

- **Step 15** — not built — needs: step 14 — Getting paid

- **Step 16** — not built — needs: stage 61 step 6, a Xero test organisation — Xero

- **Step 17** — not built — needs: step 1, step 8 — Setting a business up
