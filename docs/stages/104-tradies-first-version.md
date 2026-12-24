# Stage 104: Tradies, the first version

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Job, Visit, Shift,
Stock, Invoice, Text history, Message writer, Saved message), the
[`product-tradies`](../../skills/product-tradies/SKILL.md) skill,
[`docs/domains/trades.md`](../domains/trades.md), the plan
`.kim/plans/2026-12-22-tradies-walkthrough.md` (every screen, every setting and its default, and
where each came from) and the mock-ups in `.kim/mockups/trade/walkthrough/` (01 to 14); ADRs
[0756](../adr/0756-the-jobs-pack.md) (Jobs),
[1380](../adr/1380-a-trades-settings-and-price-list-in-jobs.md) (a trade's settings and price list),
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
   shift, and a crew place's kind is its visit type, so who may do a type of work is a Rostering
   qualification for that visit type. Step 1 adds only the words for it ("Gasfitter"), as a text
   field the price list shows.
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

9. **A product's words are read nowhere.** `Product.words` is checked
   (`packages/core/src/product.ts`) and nothing reads it; stage 78 step 10 and stage 86 Part H
   (the glossary) are not built. Jobs' message file has "plumber" fixed in six strings. See "The
   words a business chooses".
10. **The host hides by object, not by field**, and a crew account reads visit types. A type of
    work's fixed price is therefore its own record (`jobs.price`), not a field of the visit type.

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

Later the same day, relayed from the owner:

- **Shared concepts go into `main` first, and Tradies builds on them**, backend as well as
  screens. This stage writes no Tradies version of: people, enquiries, pipelines or follow-ups,
  saved wording, starter content, weekly hours, invoice screens, or a product's words. The map and
  the landing order are in the reuse review's plan
  (`.kim/plans/2026-12-22-shared-concepts-and-landing-order.md`, in the `reuse-review` worktree).
- **Forms:** only an optional field is marked, "(optional)" in light grey; a rarely used optional
  field sits behind a link such as "+ Add email"; the button is always active, and a missing
  field gets a message at that field. This replaces "required" and "optional" on every label. It
  is built once in the shared form parts (the `form-fields` worktree) and used from there.
- **Tradies has the CRM in its first version:** the Pipelines board as well as follow-ups, the
  same CRM as the gym with its own setup, never a second copy. It is step 18.
- **The three one-person phone flows (mock-up 14) are approved.** Their labels come from the
  redrawn version, with the new form rule.
- **Usual hours is approved** (mock-up 12, "Set Liam's TAFE day" and "Go ahead on a TAFE day"): a
  day someone does not work can carry an optional reason such as TAFE, and an orange warning lets
  the office go ahead for that one day. The reason on a day off is a shared idea, since a gym's
  staff could need it.

## First customer live (the owner's order, 2026-12-22, 8:18 pm)

The first goal is one real business, an electrical contractor, running on Tradies with two
things: scheduling jobs, and stocktaking. Its name, its people and its settings are kept out of
this repository. The order of work changes to suit:

1. **Scheduling, end to end, for a real crew:** add a customer and a job, book it on the week,
   the tradie sees it on the phone, it is moved, it is marked done.
2. **Stocktaking**, as a pack of its own that any product can use: parts, the places that hold
   stock (vans too), counts, a stocktake with its differences. A short spec first, then the pack
   on its own branch, then a fresh security review.
3. **After those two**, and none of it deleted: quotes, invoices, the pricing screens, the CRM
   boards, and work ordered by other businesses.

Each line below is marked truthfully. "Done" means built, tested and pushed. "Part" says what is
missing. A screen counts as done only once it has been used in the running app.

### Scheduling

| What it needs | State | What is missing |
| --- | --- | --- |
| A customer, a site and a job made in one go (`enquire`) | Done | |
| A visit booked for a window or for whole days, refused where the crew is already booked (`bookVisit`, `bookDays`) | Done | |
| Crews: a name, a vehicle, their people and who leads | Done | |
| A visit moved, cancelled, its crew changed (`moveVisit`, `cancelVisit`, `assignCrew`) | Done | |
| A visit moved only to a time that works for its whole crew: everyone free, inside usual hours, nobody away, and the travel gap clear (`moveTimes`, `moveVisit` with `onlyIfClear`, the Jobs setting `travelGapMinutes`; ADR 1780) | Part | The host's side is built and tested (`apps/runner/test/jobs-move-times.test.ts`, `packs/jobs/test/move-times.test.ts`). The tradie's own move, which can never go past a caution, is built in the host (`moveMyVisit`, ADR 1840). The office's Move sheet is built as the owner agreed it on 2026-12-24 (`packs/jobs/blocks/jobs-schedule/move.tsx`, from `.kim/mockups/trade/move-a-visit/times-that-work.html`; `packs/jobs/test/move-sheet.dom.test.tsx`): five working days, what else the crew has on, only the times that work, a time of the office's own judged by the host (`moveTimes` with `check`), no going past a clash, "Move anyway" with a tick for anything less, a whole-day visit moved by its day with its hours kept, an optional reason kept on the visit, and Undo. Not built: the phone's Move visit screen as drawn, a text to the customer, real driving times. Someone who schedules but does not roster is not answered yet |
| The tradie's own visits, and on the way, on site, done (`myVisits`, `markOnTheWay`, `markOnSite`, `markDone`) | Done | Run against the app with the tradie's own sign-in (`jobs-crew-day`) |
| The crew's phone screens: the day's visits, a visit from Start driving to Finish visit with what was done, and directions to the street address once on the way (`jobs-native-my-day`, from the agreed click-through) | Part | Built and tested as screens (`packs/jobs/test/native-my-day.dom.test.tsx`); on the shared app shell with Van stock and Account (`native-app`, `jobs-native-crew-app`, ADR 1790). No app a phone can install starts it yet. A site gains Getting in, and `myVisits` gives the street address for a maps app: no unit from line 2 or the front of line 1, and none for a lot. Finish visit starts from what is already written as done on the job, so a second visit adds to it. A visit also lists the parts used on its job and its photos (ADR 1810; ADR 0834 as amended). Not on the visit yet: the crew's names, when it was started and finished, Move visit |
| Photos on a visit, taken or chosen on the phone (`addPhoto`, `removePhoto`, `jobs.photo`; the visit's Photos screen in `jobs-native-my-day`, from the agreed click-through) | Part | Built and tested: a tradie with a place on the visit sends a picture and it is kept on the visit's job, once however often it is sent (`apps/runner/test/jobs-stock.test.ts` against the real host, `packs/jobs/test/native-my-day.dom.test.tsx` for the screen). A pack role may now upload a file for its pack's tools to attach (ADR 0834, amended 2026-12-23). A photo that did not send waits on the screen with Try again while the visit is open. The office sees them on the job's page (the Photos tab: `jobPhotos`, `packs/jobs/blocks/jobs-job/photos.tsx` from the drawings the owner agreed on 2026-12-24, `packs/jobs/test/job-photos.dom.test.tsx`): under each visit's day and who took them, a photo opened with Download and Previous and Next between the job's photos (arrow keys on a computer, a swipe on a phone). Not built: a tradie seeing the picture of a workmate's photo or one from an earlier day (the phone shows the time and who took it; the office is served every picture through the host), taking a photo back from the phone (the tool is built, the screen was not drawn), small copies of the pictures for the office's list (each is the picture as sent), photos waiting for signal after the app is closed, and the phone app's own camera wiring (the screen is handed the camera by the app) |
| The week by crew, the day by crew, the Book sheet and the Move sheet, as blocks | Done | All four have run in the app (`apps/app/e2e/jobs-schedule.spec.ts`: a booking with its undo, a person taken off a visit, a visit moved and the move undone, the booked visit on the Day tab) |
| The schedule as a place in the office's menu | Done | Schedule is the first tab of Jobs in the staff app, where Rostering is installed too (a screen names the other packs it reads, ADR 1385) |
| One Schedule page that joins them: the week, "Book a visit" choosing the job and the day, a visit pressed to move it, what was just booked or moved with its undo | Part | Booking a waiting job, undoing it, moving a booked visit and undoing the move all run in the app (`apps/app/e2e/jobs-schedule.spec.ts`). The day by crew is on it behind Week and Day tabs, as drawn, and opens on the day of what was just booked (run in the same journey); the tabs sit above the page's heading, not in it, since the week and the day each draw their own heading, which wants the owner's eye. On a week with nothing booked the button reads "Open Visits to arrange" and opens the same sheet, which is the drawn view's wording and wants the owner's eye |
| A new customer and job typed in by the office | Done | New job on the Schedule opens a form beside the page: first name, last name, mobile, address, email, the work, urgent, the type of work and the way it is priced. `enquire` makes the customer with the job and then the site, and the host says when the customer may already be on file and why, so the office picks that person or adds someone new (never someone whose email another person holds). Once added, the booking sheet opens with the new job chosen. Run in the app (`apps/app/e2e/jobs-new-job.spec.ts`: typed in, booked on the week, then a second job for the same customer found on file). Reviewed by an agent that wrote none of it: the findings are fixed and tested. Not on the form yet: a fixed price's amount, and finding a past customer by the mobile as it is typed |
| The jobs waiting to be booked, where the office picks one | Part | "Book a visit" on the Schedule lists them. The "To arrange" screen of its own is not built |
| The tradie's day on the phone (`jobs-native-my-day`) | Part | The block is built and pictured. It has never run in a phone app |
| A Tradies phone app a tradie signs in to | Not done | A client's phone app is made from the template in the product's repository; none exists for Tradies. The smallest first version is drawn and planned (2026-12-23, `.kim/plans/2026-12-23-tradies-crew-phone-app-first-version.md`), waiting for the owner; the plan recommends the website on the phone's home screen first |
| A tradie moving their own visit from the phone | Part | Agreed by the owner on 2026-12-23: a tradie moves only their own visits, and the office sees who moved what, from when to when. Built in the host (ADR 1840): `moveMyVisit` moves a booked visit the caller is on, only to a time offered for its whole crew within 21 days, with no moving anyway, and the visit keeps who moved it (`movedAt`, `movedBy`, `movedByName`, `movedVia`, `movedFromStarts`, `movedFromEnds`). A crew account's write to a visit's time is refused by every other path (`packages/core/test/pack-role-mine-retime.test.ts`, `apps/runner/test/jobs-move-times.test.ts`). Not built: the phone's Move visit screen and the Schedule showing a move, which wait for the owner's yes to the drawings (`.kim/mockups/trade/move-my-visit/`); telling the others on the visit |
| The office seeing a visit marked done on the week | Done | The week and the day draw a visit done when its crew marked it, and a late visit nobody marked stays as still to do (tested as a rule in the pack). Watched in the app: the tradie's own sign-in marks the visit on the way, on site and done, and the office's Schedule shows it done on the Day before its time has come (`apps/app/e2e/jobs-crew-day.spec.ts`). The marks are sent by the operations the phone calls, not from a phone |
| Usual hours for each person (who works which days) | Part | Step 8. Built and tested on the real host: each person's usual hours, a day that differs, a TAFE day that warns (ADR 1389). The Hours screen in Rostering shows the week and takes Change usual hours and Add an exception, and has run in the app. Booking a crew leaves off anyone not working that day and says so afterwards. The Book sheet says on each crew's line, before booking, who does not work that day (`crewDays`). Tradies does not show Hours in its menu yet, and the schedule's rows do not say who is not working |
| A text to the customer when a visit is booked or moved | Not done | Waits on the blanks a pack declares; not needed to start |

### Stocktaking

| What it needs | State | What is missing |
| --- | --- | --- |
| The screens drawn (counting, entering a count, differences, finished; the office's list) | Done | `.kim/mockups/trade/crew-app-storeperson-stocktake/` and `stocktakes/` |
| Stock the host keeps from a ledger, and a count that sets it (`stock`, `stockMoves`) | Done | Stock in several places is built, tested and on `main` (stage 105 step 1, ADR 1387, pull request 1033, merged 2026-12-23): each place holds its own number and a stocktake sets one place |
| A Stock pack: parts, stock places, counts, a stocktake and its differences | Part | Built, tested and on `main` (stage 105 steps 2 and 3, `packs/stockkeeping`, pull request 1033, merged 2026-12-23): places and who holds each, parts, each part's number at each place, opening stock and corrections, a stocktake of one place, what is short and over, finishing, undoing a finish for ten minutes. The office's two screens, Stock and Stocktakes, have run in the app (opening stock recorded and corrected, a van counted, finished and undone). The storeperson's phone screens are built too (the list, a new stocktake, counting on a keypad, the differences, finishing and its undo) and tested by pressing them against the pack's tools; they have not run in a phone app, since none exists for Tradies. A holder's phone screen for their own van is built and tested the same way. What is left is the phone app to run them in. Since 2026-12-24 (stage 105 step 7, ADR 1890, branch `stock-move`): a minimum for each part at each place, the list of stock below minimum with "Move stock in", and transfers between places that the office asks for, marks sent and marks received, built and tested against the real host; sending and receiving on the phone is not built |
| The spec for the pack | Part | Written: [stage 105](105-stock-and-stocktakes.md). The owner has not read it |
| Counting on site with poor signal | Part | Built and on `main` (stage 105 step 5, ADR 1388): a count entered with no signal is kept on the phone, shown as "Not sent yet" and sent when signal returns; the stocktake opens with no signal; a count the host refuses stays with its words; finishing waits for signal. A count leaves the phone only when the host took it or turned it down, and what the phone keeps is held apart for each signed-in person. Tested by pressing the screens with the host out of reach. Not run on a real phone: the Tradies phone app that turns it on does not exist yet |
| A fresh security review of the pack | Done | Three reads by agents that wrote none of it, before it merged. The first two found nothing critical or high. The second found that the Stock screen could save a wrong number when stock changed while someone typed, and that an undo that failed halfway held its place against every new stocktake. The third, of the phone screens and the counts kept with no signal, found three serious faults: a count could be dropped when the host had not judged it, a holder's phone could offer a stocktake the host said was closed, and what one person's phone kept was not held apart from the next person's. All are fixed and tested (stage 105, decisions 10 to 16). Four small gaps are recorded there and left. The checks passed and it merged on 2026-12-23 |
| Jobs and Stock used together, tried end to end with made-up data (2026-12-23) | Part | Works: the office sets a van's stock and counts it in the app, at desk width (`apps/app/e2e/stocktakes.spec.ts`), and at phone width when that spec is run by hand with `SCREEN_CHECKS=1` (CI runs it at desk width only); a tradie held to the crew role reads their own van and counts it once the office starts a stocktake, and the office finishes it (`apps/runner/test/jobs-stock.test.ts`). Missing: a tradie has no screen to do that on until the phone app exists (the office or a storeperson counts in a phone's browser meanwhile); a part picked from the van on the phone screens now comes off the van and goes on the job, with Undo (`useMine`, `putBackMine`, `removeMaterial`, ADR 1810; built and tested as screens and against the real host, not yet in an app a phone can install), while one typed in the office is still words and a number; nothing says what is low or makes an order (no minimum for a part, no supplier order: both left out of stage 105); opening stock is typed one part at a time, or set by a first stocktake |

### What is not programming

| What it needs | State | What is missing |
| --- | --- | --- |
| The Tradies product definition (its packs, menu, words, set-up records) | Part | Written and merged in the private repository (ADR 1180 decision 1), 2026-12-23: Jobs, Rostering, Stock and Pipelines; Hours in Team with no roster; Team settings last in Team; Build off; a made-up demo and a scenario (a job from the call to done, a stocktake). Its product test and scenario pass against this repository's source. Missing: Ask AI off (a product has no switch for it), Jobs' saved-message starters in setup (starter content is shared work), and a check against a platform release, which waits for the next release |
| A host for this business, deployed | Not done | In the private repository. Nothing goes to staging or live until the owner says so |
| Each of its people given an account and a role | Not done | |
| Its customers, sites and open jobs brought in from the system it uses now | Not done | Planned, with the file format: [stage 132](132-bringing-in-a-trade-business.md). Agreed by the owner on 2026-12-23: customers, their addresses, open jobs and visits already booked for later come across; past jobs stay in the old system for now; we run it for the first businesses. Built: the command (`cos jobs import`, a dry run unless `--apply`), which brings people and businesses in by a key (`person.import`, `organisation.import`, ADR 1760), then sites, jobs and visits already booked, and sends nobody anything. Tested against a made-up folder on the real host in its tests; not yet run against a deployed host or a real export, which is never committed. Still to do for the first customer: turn their export into the folder, and run it once their host is up |
| Its parts list and opening stock for each place | Not done | The means are there, on `main`: a parts list comes in from a CSV file on the Parts page (the host's import for any pack's records; not yet run for parts in the app), and the first stocktake of a place sets its stock, parts it never held included (tested on the real host). One part at one place can be typed on the Stock screen. Nothing brings in a list of numbers. Needs the pack merged, their list, and each place counted once |
| The phone app on each tradie's phone | Not done | Needs the app built and a way to hand it out |
| Training: the office on the schedule, the crew on the phone, whoever counts on a stocktake | Not done | |
| Running beside its current system until it trusts this one | Not done | The owner's call when |

## Suggested build order

Each step names what it reuses and gives the reason for anything new. Sizes are the plan's.

1. **The trade's settings** (M). The trade and its word for a person; whether other businesses
   order work and their kinds; visits, quotes and deposits; prices in and out of hours; the price
   list by type of work, with a starter list for each trade; the Jobs settings page.
   *Reuses:* Jobs' typed settings and core's `extensionSettings.list` and `.update`; Jobs' visit
   type (the type of work) and rate objects; the Set-up page pattern (`SettingSentence`,
   `RecordSection`, `QueueGroup`, `WorkRow`, `PageHeader`) as Rostering's Team settings uses it;
   the display helpers for money. *New:* settings and two fields on what exists; the fixed price
   record (see "Checked against the code", 10); the trades and their starter lists as data
   (`packs/jobs/trades.ts`); the `jobs-settings` block. *Waits:* the page waits for a product's
   words; giving a new business its trade's list waits for product setup that can depend on an
   answer (step 17). No tool seeds the lists.
2. **Ways to price, and urgent** (M). Call-out then hourly, a fixed price for a type of work,
   quote first; urgent on a job, first in its group everywhere.
   *Reuses:* the job's `billing`, the rates, lines and `billable`. *New:* fields on the job.
3. **Work orders** (M). The ordering business's number and spending limit on a job, the six
   groups, typing one in.
   *Reuses:* the job's parties (`party.add`), organisations and people, `enquire`, the
   `jobs-work-orders` block, `SpendingLimit`, the shared side panel, and the shared First name and
   Last name part with `person.createWith`. An account's payment terms go on the organisation, not
   the job. *Waits:* the side panel and the name part landing on `main`.
4. **Texting inside the Tradies screens** (S, was L). See "Checked against the code", 2.
   *Reuses:* all of stage 98; each rebuilt screen takes `blocks/web-conversation` and drops the
   old `TextMessage` and `MessageDraft` parts. *Waits:* blanks a pack declares for a saved message
   (a visit's time, a quote's link), which are the host's to fill, not Jobs'.
5. **Quotes for a job** (L). Written from the price list, the deposit (changed on one quote,
   warned over a state's limit), stages, and acceptance moving the job.
   *Reuses:* core's quote operations (`quote.create`, `.send`, `.accept`, `.decline`,
   `.reviseAs`), which already hold a deposit; Jobs supplies the lines (stage 39 step 9) and
   keeps no quote record or acceptance of its own.
6. **The customer's link** (L). Accept a quote or a variation, pay a deposit or an invoice, see
   the visit time, with no account.
   *Reuses:* `agreements.record` (stage 39 step 4), the `web-agree` block, stage 39 step 6,
   stage 35 step 8. The page is built once in the host for quotes, variations and invoices, since
   a gym's invoice needs the same page.
7. **The schedule by crew** (L). Crews, the week and day by crew, "To arrange", Book and Move with
   "Who is told", a visit that fills whole days as one bar.
   *Reuses:* the `jobs-schedule` block, `bookVisit`, `moveVisit`, the crew places as shifts.
8. **Usual hours** (M). Usual hours on a person, exceptions, Hours in place of Roster, crews
   following them, time off sending visits back.
   *Reuses:* Rostering's weekly series, `staffing.leave.*`, and the shared weekly hours editor
   (`blocks/ui-weekly-times`). Roster and Hours are two screens of Rostering over the same
   records; the gym keeps Roster. *Waits:* the editor landing on `main`.
9. **The crew's day on the phone** (L). *Reuses:* `jobs-native-my-day`, `jobs-native-parts`,
   `myVisits`, the mark tools, `addMaterial`, the sign-off, core checklists. The on-the-way text
   needs the chat on the phone, built as a shared native block, not inside Jobs.
10. **Time on a job** (M). *Reuses:* stage 58's time entries and the Jobs seam; stage 39 step 8b.
11. **The whole job on the phone, for one person** (L). Approved; labels from the redrawn
    mock-up. *Waits:* Today chosen by a pack's declaration (the app names Bookings and Daily
    checks by hand today, and Jobs is not added as a third).
12. **Card on the phone** (M). Held: see "Checked against the code", 7.
13. **Over the limit** (S). *Reuses:* variations and their approval, `SpendingLimit`, and the
    host's follow-ups for chasing. *Waits:* follow-ups landing on `main`, with email and an
    organisation as who is chased.
14. **Job report and invoice** (M). *Reuses:* stage 35's invoices, `invoice.fromRecord`,
    `billable`. The report is a renderer in `packages/pdf`, not a PDF made in Jobs.
15. **Getting paid** (M). *Reuses:* stage 35's recorded payments. *Waits:* the invoice screens,
    which are the general Invoicing pack's (stage 35 step 10), so the gym has them too.
16. **Xero** (M). *Reuses:* stage 61's contract, outbox and fake; its steps 5 to 7.
17. **Setting a business up** (M). *Reuses:* step 1's settings and trades data, product setup
    (stage 91), the one-screen setup and Get started. *Waits:* those landing on `main`, and a
    setup step that depends on an answer (the trade).
18. **The CRM** (M). The Pipelines board and follow-ups, as the gym has them, with Tradies' own
    pipelines and steps as setup. *Reuses:* the Pipelines pack and the host's follow-ups,
    unchanged here. *New in Jobs:* only what it declares, below. *Waits:* the Pipelines pack made
    usable by any product, the Tradies boards drawn and agreed, and steps 5 and 14.

### What Jobs declares for the CRM

Pipelines is to move a card on an event another pack declares, so that it never names Jobs. Jobs
would declare these, each about the job's customer (or the account that ordered the work): an
enquiry taken, a quote sent, a quote accepted, a quote declined, a visit booked, the work done, an
invoice sent, an invoice paid, a job lost. The manifest already has a place for a pack's events
about a person (`journeySignals`, ADR 0802); whether Pipelines reads those or something new is the
CRM builder's to say. A job stays the record of the work (its stages, Enquiry to Paid); a card
says where the person is with the business.

### What waits on a shared piece

| Step | Waits for |
| --- | --- |
| 1 (the page only) | A product's words |
| 3 | The side panel and the name part on `main` |
| 4, 9 | Blanks a pack declares for a saved message; the chat on the phone |
| 8 | The weekly hours editor on `main` |
| 11 | Today by declaration |
| 13 | Follow-ups on `main` |
| 15 | The Invoicing pack's screens |
| 17 | One-screen setup on `main`; a setup step that depends on an answer |
| 18 | Pipelines for any product; the boards agreed |

### The pieces, and who builds each

A cloud builder has the code from GitHub and a Postgres in its environment
(`COS_POSTGRES_URL`), and nothing else: no phone emulator, no `kim` recordings, no other
worktree. Each piece below can be built and tested that way unless it says "this Mac". Read the
mock-ups as HTML in `.kim/mockups/trade/walkthrough/` and the plan in
`.kim/plans/2026-12-22-tradies-walkthrough.md`.

**Shared pieces, for `main`.** Each is its own branch from `main` and its own pull request, and
none is a Tradies copy: the gym uses it too. No piece here edits `packs/jobs/`.

| Piece | What it is | Files | Done when | Needs first |
| --- | --- | --- | --- | --- |
| S1 | A product's own words: "The words a business chooses", below | `packages/sdk`, `packages/core`, `apps/app`, each pack's `messages/` | A pack's message says `{term:worker}`; a product's `words` and a term a pack declares from its settings both change what a screen and a sent message say; tests in `packages/sdk` and `packages/core` | Nothing |
| S2 | Today built from what packs declare | `packages/sdk` (the manifest), `apps/app` (Today) | A pack declares what it puts on Today; the app names no pack; Bookings and Daily checks show as they do now | Nothing |
| S3 | Blanks a pack declares for a saved message (a visit's time, a quote's link), filled by the host | `packages/sdk`, `packages/core/src/texts`, the message writer | A pack declares a blank and what record fills it; the writer offers it; a sent text has it filled; a blank with nothing to fill it is refused before sending | Branch from `timoconnellaus/tradies-build`, which holds stage 98 |
| S4 | A setup step that depends on an answer | `packages/core` (product setup, stage 91) | A setup step runs only for a given answer to an earlier question, so a product can give a plumber the plumbing list | One-screen setup on `main` |
| S5 | The Build page switched off by a product | `packages/core/src/product.ts`, `apps/app` (the menu) | A product says the Build link is off and the menu, the route and the command list all leave it out | Nothing |
| S6 | Sending a quote or an invoice: stage 35 step 7 | `packages/core` (invoices, quotes), the mail gatekeeper's fake | `quote.send` and the invoice's send write the email through the fake provider, with the PDF; tests in `packages/core` | Nothing |
| S7 | The customer's page by link, built once for a quote, a variation and an invoice: stage 39 step 6 and stage 35 step 8 | `packages/core` (`agreements.record`, the link), `apps/app` (the public page), `blocks/web-agree` | With no account a customer opens the link, accepts or declines, pays a deposit or an invoice against the fake payments provider, and sees the visit time when a pack supplies one | Nothing; S6 puts the link in its email |
| S8 | The invoice screens, in the general Invoicing pack: stage 35 step 10 | The Invoicing pack and its blocks | The list, one invoice, recording a payment; the gym has them too | Nothing |
| S9 | Accounts by Xero against the fake: stage 61 steps 5 to 7 | `packages/core` (accounting), `apps/app` (its admin screens) | Invoices and payments go out through the outbox to the fake; no Xero account is made or used | Nothing |
| S10 | The job report as a renderer | `packages/pdf` | A renderer takes a job's facts (visits, work done, materials, photos, sign-off) as data and gives the PDF; it reads no Jobs table | Nothing |

**Tradies' own pieces, in `packs/jobs/`.** Branch from `timoconnellaus/tradies-build` and open
the pull request against it, not `main`. Three builders are in the pack at once, so: add to
`index.ts` and `tools.ts` beside what the piece is about, reorder and reformat nothing, and put
tests in a new file. Each ends in `pnpm cos ext check packs/jobs` and
`pnpm cos ext test packs/jobs`.

| Piece | Step | What it is | Done when | Where |
| --- | --- | --- | --- | --- |
| J1 | 2 | Ways to price, and urgent | A job is priced by call-out then hourly, by its type of work's fixed price, or by quote first, from step 1's settings and `jobs.price`; the sums are in the pack's tools, never a block; urgent is a field on a job and puts it first in its group in every list | Cloud |
| J2 | 10 | Time on a job | Stage 58's time entries through the Jobs seam, and stage 39 step 8b; a person's time on a visit becomes billable lines at their rate | Cloud |
| J3 | 5 | Quotes for a job, Jobs' side | Jobs supplies a quote's lines from the price list (stage 39 step 9) to core's quote operations; the deposit takes the business's default, is changed on one quote and warns over the state's limit (`depositLimit`); acceptance moves the job. Jobs keeps no quote record of its own | Cloud, after J1 |
| J4 | 7 | The schedule by crew | Crews, the week and day by crew, "To arrange", Book and Move with "Who is told", a visit that fills whole days as one bar | This Mac: checked against the recordings |
| J5 | 9, 11, 12 | The phone: the crew's day, the whole job for one person, card on the phone | | This Mac: the Android emulator. 11 needs S2; 12 is held |
| J6 | 3, 8 | Work orders; usual hours | | This Mac: they take the side panel and the weekly hours editor from branches that are not on `main` yet |

**Held, for nobody yet:** step 1's page (needs S1), step 4 (S3), step 13 (follow-ups on `main`),
step 14's invoice (S6), step 15 (S8), step 17 (S4), step 18 (Pipelines for any product, and its
boards agreed).

Numbers, as the session landing the Mac's branches set them (2026-12-22): this branch holds ADRs
1380 to 1389 (1380 to 1383 are written) and migrations 1960 to 1969 (none written; the gym
line keeps 1910 to 1929). A cloud builder takes ADRs from 1400 and stage numbers from 120. The
panel beside a page and the weekly hours editor reach `main` by pull request 964: take `main` in
to use them, and copy neither from a gym branch.

## For the product definition

What `products/tradies/product.ts` must say, in the private repository:

- Packs: Jobs, Rostering and Pipelines. The theme is `Tradies`.
- The Build link and Ask AI are off. Today stays.
- Jobs settings holds Jobs' settings page and Saved messages; the price list is on that page.
- With work ordered by other businesses on, the menu shows Work orders and Customer jobs; with it
  off, one list called Jobs. The tab under People is named for the kinds the business has.
- Team shows Hours (`rostering/hours`), not Roster (`rostering/home` is left out).
- The boards are set-up records, made with `x.pipelines.moveSave` and `x.pipelines.pipelineSave`:
  - **Quotes**, a card for each record (`oneCardFor: "record"`). Steps: Quote sent (moved by
    `quote.sent`; quiet after 3 days), Followed up (5 days), Wants changes. Endings: Accepted (won,
    `quote.accepted`), Declined (lost, `quote.declined` and `quote.withdrawn`).
  - **Past customers**, a card for each person. Steps: Job done, whose move counts `invoice.paid`
    and `jobs.serviceDue`, so a customer with no card starts one when a service comes due; Service
    due, whose own move counts `jobs.serviceDue`. Ending: Booked again (won, `jobs.serviceBooked`).
  - The words: a person is a "customer", offers are "marketing", the answers are Yes and No, and
    the question asks about texts.
- The reminder is a text at once on Service due, marked as marketing, so only a customer who said
  yes gets it. A person saves it (setup cannot, ADR 1370), and it names the work with a detail:
  "Hi {first name}, your next service is due: {type of service}. Book a time here: {booking link}".
  The type of service is the type of work's name as the business wrote it, so it reads best after a
  colon. The booking link needs the business's site and its booking page set in Settings, Routine
  email (ADR 1870); without them the reminder is not sent, and Follow-ups says why.
- Each type of work that comes round again has its months in Due again after (`dueAgainMonths` on
  the visit type).
- The booking form on the website is a Forms form whose destination is `jobs.job`, titled as the
  customer reads it ("Book a plumber"; the title becomes the job's). Questions: name, mobile,
  email (a customer's record is made from it, ADR 0721), address (filling Address given), what
  needs doing (filling the description), and the Yes or No question about marketing (`offers`),
  required, with neither chosen.

Where the menu depends on a business's settings (the last two), the pack's screen decides from the
settings it reads; a product definition is not stored per business (ADR 1000).

## The words a business chooses

A proposal, not built. Two words on Tradies screens depend on the business: what it calls a person
who does the work ("plumber"), and what it calls a business that orders work ("agency",
"account"). No screen may work these out for itself. The one way, following stage 86 Part H:

1. **A term in a message.** A pack's words say `{term:worker}`, `{term:workers}` and
   `{Term:worker}`. One formatter in `packages/sdk` fills terms and values; each pack's own `t()`
   is replaced by it.
2. **Three layers, the last winning:** the platform's neutral word; the product's
   (`Product.words`, read at last); and one a business sets, where a pack declares that a term
   comes from its settings.
3. **A pack declares a term from its settings, as data:** from a text setting (the business's own
   word), else from a choice setting through a map (the trade gives "plumber"), else a default
   ("technician"); or from switches (one kind of account on gives its word, more than one gives
   "account"). The host resolves it; a pack runs no code for it.
4. **The host gives every screen the business's words** with the answer the app already asks for
   its menu, and uses the same words in the texts and emails it sends.

Size: M. It touches `packages/sdk`, `packages/core`, `apps/app` and each pack's message file, and
the gym needs it as much (Rostering's role is labelled "Coach", and its screens carry a trade's
words). It is shared work for `main`. Step 1's page waits for it.

## Decided while building

Reversible choices, made by the builder. A product choice that is the owner's is asked, not made.

- **The trades.** The plan names seven. The list a business picks from is longer, from the
  trades Australian licensing bodies and the market list name: plumbing and gas, electrical,
  air conditioning and refrigeration, building, carpentry, painting, landscaping and gardening,
  roofing, tiling, plastering, flooring, concreting, bricklaying, fencing, glazing, locksmithing,
  handyman work, pest control, cleaning, and "another trade". Each has a word for its people and a
  starter list; "another trade" has "technician" and a short general list.
- **The trades and their starter lists are data in the Jobs pack** (`packs/jobs/trades.ts`), and
  nothing seeds them. A first cut had a tool (`addStarterWork`) and a key on the visit type; the
  reuse review counted that as a fourth way to seed starter content, and it was taken out before
  it was committed. Product setup gives a business its list once it can depend on an answer. If
  the lists belong with the product instead, they move as they are.
- **A crew is set-up data and a visit keeps no link to it** (ADR 1381). The schedule's rows are
  worked out from who is on each visit. Crews are made under Jobs settings for now; the drawn
  place is the Team pages, which step 8 builds.
- **A job booked for whole days is one visit a day**, sharing a span, so a wet day moves alone
  and nobody's shift runs through the night. The working day's start and end come from whoever
  books, until usual hours exist.
- **A work order's number and limit are a record beside the job** (ADR 1382), not fields on it,
  because a crew account reads jobs and sees no money.
- **Hourly rates stay the Rates list** (Standard, After hours, Apprentice), a rate for each kind
  of person. The drawn page prices "a plumber with an apprentice" as one figure; time on a job is
  recorded for each person (step 10), so a pair's rate would count the apprentice twice.
- **A deposit's legal limit is stated only for NSW, Queensland and WA**, the three the plan read
  from each state's own page. Victoria, SA, Tasmania, the ACT and the NT show nothing until their
  figures are read from the same kind of source.
- **A quote for a job is written on the job, not on the quote** (step 5, ADR 1386). The job's
  estimate lines are what `quoteFor` supplies to core's `quote.create`, which the office calls
  itself, because a pack's account may not write a quote. Any job not charged by the hour can be
  quoted, not only one priced "Quote first".
- **A deposit over the limit is a warning for any job in that state** (step 5), since Jobs does
  not know which jobs are home building work. Queensland's and Western Australia's limits are
  applied by the quote's price with tax.
- **A declined quote leaves the job where it is** (step 5). Marking it lost is the office's.
- **An accepted quote moves the job to the next stage that needs it accepted** (step 5), found
  from the pipeline's own stages, so a business that renames or reorders its stages is followed.
- **The quote's valid-until is the invoice settings' validity** (step 5). Jobs' `quoteValidDays`
  setting is not read; the owner chooses which of the two stays.
- **Invoice terms and reminders are not Jobs settings.** The drawn page has "An invoice is due"
  and its reminders; those are stage 35's, shown when steps 14 and 15 build them.
- **Money on the settings page is picked from amounts in steps**, because the Set-up page pattern
  has a pick and a switch and no typed amount. A typed amount is a change to the shared part, for
  the owner's review of the screen.
- **A job's way to price decides how it is charged** (ADR 1383). Call-out then by the hour is
  time and materials; a fixed price and a quote are fixed price. The way is not changed once the
  customer has accepted the job.
- **A call-out is a labour line, and a fixed price an estimate line**, each written once for a job
  by `priceJob`. A business with no call-out fee set gets no line. A fixed price given for one
  job does not change the price list.
- **Saying how a job is priced is for anyone who manages jobs; writing and reading the price is
  for those who see prices.** An office member without prices picks "Fixed price" and someone who
  sees prices writes the line. If the office should always write it, `priceJob` moves to
  everyone who manages jobs, and they then see that one price.
- **Out of hours is ticked on the job.** It is not worked out from the booked time, because a job
  is priced before it is booked and Jobs keeps no list of public holidays.
- **The call-out's included minutes cover the job once**, not each visit.
- **Urgent changes the order of a list and nothing else**: no price, no text and no alert follows
  from it.
- **A crew booked for a day is its people who work that day** (step 8). Booking a crew leaves off
  anyone whose usual hours give them none that day, and the note after booking says who. It goes
  by the day, not the hour: someone who works that day is on the visit even when it runs past
  their finish. Someone with no hours set is taken to work every day. A person named by hand is
  put on whatever their hours. A crew nobody works that day is refused, so the office names
  someone or picks another day.
- **Usual hours are when someone is at work, not a booking** (ADR 1389, amended 23 December).
  They were first built as shifts, which stopped anyone being booked on a visit inside their own
  hours; they are now the host's open hours. One result for the owner to know: a gym coach's
  usual hours and the hours they can be booked for appointments are the same hours.

## Pick-up note (2026-12-22, late evening)

Where the branch stands, for whoever builds next.

- **The order changed at 8:18 pm (the owner): the first customer comes first.** Read "First
  customer live" above: it lists what is done and not done for scheduling, stocktaking and the
  parts that are not programming.
- **Done since then:** the Schedule in the office's menu (a screen may name the other packs it
  reads, ADR 1385), booking a waiting job from it with undo, and its journey test in the running
  app; the spec for stock and stocktakes ([stage 105](105-stock-and-stocktakes.md)).
- **Next, in order:**
  1. Built: stage 105 step 1, stock in several places in the host, on the branch
     `timoconnellaus/stock-pack` (worktree `../stock-pack`, draft pull request 1033, from
     `main`). It wants CI green and a fresh security review before it merges.
  2. Built: stage 105 step 2, the Stock pack's data and tools (`packs/stockkeeping`; the id is
     not `stock`, which the host keeps for its own permission), on that same branch, pushed.
     Tests: `pnpm cos ext test packs/stockkeeping` and, in `apps/runner`,
     `vitest run --config vitest.node.config.ts test/stockkeeping.test.ts`.
  2a. Done on that branch: the security review of steps 1 and 2 and its fixes; the office's
     Stocktakes screen, run in the app (`e2e/stocktakes.spec.ts`).
  2b. Done on that branch since: a second and a third review and their fixes; a screen for a
     place's stock and opening stock; the phone's screens (step 4); counts kept with no signal
     (step 5); `main` merged in. The pull request's first full run of checks failed on three
     tests and a stale picture; those are fixed and pushed.
  2c. Done: the checks went green and pull request 1033 merged to `main` by squash on
     2026-12-23 (merge only; nothing released or deployed). The branch and its worktree are
     finished with.
  2d. Done since (2026-12-23): usual hours moved to the host's open hours and run in the app
     (step 8); a crew follows its people's hours, and the Book sheet says who is not working
     before a visit is booked (`crewDays`); the day by crew on the Schedule behind Week and Day
     tabs; the note after a booking names the business's day, not UTC's. `main` is merged in
     (the text chat and the Stock pack among it). All of it merged to `main` by squash as pull request 1042
     on 2026-12-23, after the review in 2e (merge only; nothing released or deployed). Work
     carries on from `main` on the same branch, in a new pull request.
  2e. A fresh review of the branch (two agents that wrote none of it, 2026-12-23): nothing
     critical, no hole in who may do what. Fixed and tested: the most hours entries someone
     holds counted days gone by, so changes would have stopped after about a year; the jobs
     waiting for a visit were cut at 199 open jobs before those with a visit were left out, so
     a new job could go missing from "Book a visit"; someone who does not roster booking a
     crew had only themselves left off; a crew put on a booked visit now goes through the host
     (`assignCrewTeam`: who works that day, all or none); a crew with nobody on it is refused;
     Undo takes back only what the booking made; a day's own hours leave appointment-only
     hours alone; changing usual hours writes the new before ending the old. The small ones
     left are issue 1048.
  3. Built and on `main` (2026-12-23, pull request 1050, after a fresh review): the new job
     form typed in by the office, on the Schedule, with its journey in the app. `enquire` takes a new customer, so Jobs may now ask the host for a person
     made with a job (`person.createWith`, after the host's check for someone on file) and
     writes a person no other way; the job is made before its site, so a refused job leaves
     nothing behind. Every pack screen is
     handed the host's address rules and lookup (`addresses`).
  4. Answered on 2026-12-23. The owner: a tradie moves their own visit from the phone (a mock-up
     is drawn first). The coordinator: the Tradies product definition is written in the private
     repository (ADR 1180 decision 1).
- **Running the app's journey tests here:** make a database of your own in the shared Postgres,
  export `COS_POSTGRES_URL` for it, run `node scripts/dev-setup.mjs`, then
  `E2E_PORT=<free> pnpm exec playwright test e2e/jobs-schedule.spec.ts` in `apps/app`. Delete
  `apps/runner/.dev.vars` afterwards (it breaks the runner's own tests) and drop the database.

What follows was written before the order changed and still holds.

- **Merged in:** J1 (step 2, pricing and urgent, pull request 990, ADR 1383), J3 (step 5, quotes,
  974, ADR 1386) and J2 (step 10, time on a job, 965, ADR 1384). Each was read before it was
  merged; the pack's 113 tests, the products tests, the Jobs real-host tests and `pnpm lint` pass
  on the three together.
- **Steps 1, 2, 3, 5, 7 and 10 are each part built**; their Status bullets say what is built and
  what is not.
- **The review of Jobs is in** (pull request 1000: seven faults fixed, each with a test).
- **The call-out and time on a job are joined** (the owner's answer, 2026-12-22): a call-out
  covers each person's first minutes on site, by the business's number. `draftLabour` leaves
  them out at each person's own rate, and the call-out line says "Includes the first half hour
  for each tradie" (ADR 1383, amended).
- **The CRM is the shared CRM pack** (Pipelines). The Tradies product sets up its boards, words
  and templates as the gym does; nothing here builds a second one. The owner's
  defaults: a card for each quote; service reminders only to people who said yes; no marketing
  question on the page where a customer accepts a quote; no review request yet. The marketing
  question is a Yes and a No button, neither chosen, from the shared part the gym's enquiry form
  uses; never a tick box.
- **When a service is due** (step 18): the type's months after the job was paid. A job is of a
  type by its own type of work or by a visit on it, as a job booked on the website has only the
  visit's. Nothing comes due while the customer has another open job of that type at that place, a
  later paid one, or a website booking made since that has neither a type nor a visit (it may be this
  work, and the office has not read it). The first run looks back 31 days (or, for a customer whose
  services are still being noted, to the oldest of those noted in the last 38 days), so filling in the
  months does not text years of customers at once. A visit booked for that type marks the service
  booked, and so does a later paid job of it. A service put in the Trash comes back as **Not
  needed**, so the next morning's check does not make it again, and a service marked Not needed
  sends no reminder and makes no follow-up task. Limits: a visit cancelled after the
  service was booked does not make it due again; a job with no site counts as at any of the
  customer's; the due day is counted in UTC; a job notes one service, though it had visits of two
  types; work held back for more than 31 days by a website booking left unread, or by an open job later cancelled, is not noted. A
  customer with more services due than the 31 days have weeks has every one noted, the longest due
  first, however long that takes. A card about a service marked Not needed stays on Service due
  until staff move it or another service comes due.
- **One card for a customer, a reminder for each service** (changed 2026-12-24): a second service
  coming due while the card is already on Service due starts that step again for the new service,
  and its reminder goes. What was still lined up for the first stops, so a customer has one service
  noted a week: of two that come due together the second is noted seven days later. A reminder
  still held then (quiet hours, the weekly limit) gives way to the next. Booking one service leaves
  the card alone when it is there for the other.
- **For the owner to see as a mock-up:** one bar across the days of a job booked for whole days,
  on the week by crew. Nothing draws it yet; the week says "All day · day 2 of 5" on each day.
- **A platform change sits on this branch and belongs on `main`:** a screen names the other
  packs it reads (`uses`, ADR 1385: the SDK, `screens.mine`, the admin's build and its screen
  loader). It goes up as a pull request of its own.
- **Two tests that the texting work left stale are brought up to date:** the build's list of
  screens (Texts, Saved messages) and the pack-role walk (`text.thread`, ADR 1320 as amended).
- **Next on this Mac, in order:**
  1. When pull request 964 is on `main` (the panel beside a page and the weekly hours editor),
     take `main` in. Then the new job form with Price and Urgent on it, and typing a work order
     in (step 3), in that panel with the shared name part; then step 8.
  2. Looked at, as pictures from a preview: the week by crew and the Book sheet both draw as
     built (the crews' rows; each crew's people and whether it is free). Two faults seen on the
     Book sheet, not fixed: the Window's value is cut short at this width, and with no crew
     chosen "Who is told" is empty and the button says "Book visit and tell" with no names
     (both wait on "Who is told").
  3. Built: the Book sheet says on each crew's line whether it is free for the time asked.
  4. The "To arrange" screen over `visitsToArrange`, once step 4 says what was texted.
- **Still waiting on a shared piece:** step 1's page (a product's words), "Who is told" (blanks a
  pack declares), Today for one person (Today by declaration).
- **One rule that is not Jobs' to build:** the last person qualified for a visit's work cannot
  be taken off it while others stay. Who is qualified is the roster's, and a pack does not hook
  writes, so it is a host rule on a crew place.
- **Customer jobs has no red "Urgent" yet.** Its view is generated and its row has no place for
  the mark; an urgent job is first in its group there. The product's menu chooses the lists: with
  work ordered by other businesses on, Work orders (`only="ordered"`) and Customer jobs; with it
  off, one list.
- **Running the real-host tests here:** `node scripts/bundle.mjs` in `apps/runner`, then
  `pnpm exec vitest run --config vitest.node.config.ts test/jobs.test.ts`.
- **After merging `main`:** keep this branch's `apps/docs/public/screens/screens.json`, then run
  the docs `generate` and reshoot what it names. Taking `main`'s copy marks about 160 pictures
  stale.
- **Kept off the branch:** the first cut of the Jobs settings page, on the local branch
  `timoconnellaus/tradies-held-settings-page` (not pushed). It is reworked onto a product's
  words before it is used.

## Acceptance criteria

Written for each step when it is started, in its Status bullet's words and its tests.

## Status

- **Step 1** — in progress — branch `timoconnellaus/tradies-build` — The trade's settings. Built: the settings (`packs/jobs/settings.ts`), the price list's fields on a visit type (`pricing`, `doneBy`), the fixed price record (`jobs.price`) and its tab on a type of work, the trades and their starter lists as data (`packs/jobs/trades.ts`), the client's reads (`packs/jobs/client/settings.ts`, the settings, rates and fixed price hooks). Tests: `packs/jobs/test/trades.test.ts`. Not built: the Jobs settings page, which waits for a product's words

- **Step 2** — in progress — branch `timoconnellaus/tradies-build` — Ways to price, and urgent. Built (ADR 1383): the job's `pricing`, `workType`, `outOfHours` and `urgent`; `enquire` taking them; `setPricing`, `priceJob` and `jobPrice`; the sums (`packs/jobs/pricing.ts`); urgent first in the work orders list's groups and on the crew's day (`myVisits`). Tests: `packs/jobs/test/pricing.test.ts`. Not built: the screens that show it (the new job form's Price and Urgent, a row's price words, Urgent on the schedule and the phone), and urgent first on the general board and tables, which sort by one field

- **Step 3** — in progress — branch `timoconnellaus/tradies-build` — Work orders. Built, the rules (ADR 1382): the work order beside its job (`jobs.order`: the ordering business's number, its spending limit, how it came), `enquire` taking one, the client's reads (`ordersByJob`, `useOrders`), the limit and number on each row of the work orders list, with how the job is priced and "Urgent" in red on an urgent one; the Customer jobs list (`blocks/jobs-work-orders/customer-jobs.tsx`): the open jobs with no work order, each row saying how it is priced, and Work orders able to show only the ordered ones. Tests: `packs/jobs/test/orders.test.ts`. Not built: typing one in (its form waits for the shared name part and the side panel), the six groups by what a job is waiting on (they need quotes, step 5, and what was texted, step 4; the list groups by stage until then), search and one business's orders only

- **Step 4** — not built — needs: stage 98 step 6, blanks a pack declares — Texting inside the Tradies screens

- **Step 5** — in progress — branch `cloud/j3-job-quotes` — Quotes for a job. Built (Jobs' side, piece J3): `addPriceListLine` (a type of work from the price list as an estimate line), `quoteFor` (a read: the job's estimate lines, bill-to, site and the business's usual deposit as the input of core's `quote.create`, and whether the job's quote still carries its lines), `jobQuote` (the job's quote as it stands, what a deposit comes to and a warning over the state's limit); a customer accepting the quote accepts the job, set by the host in the acceptance's own batch with the quoted lines approved (`quoted`, ADR 1850), and the job moves to its Accepted stage (`packs/jobs/automations.ts`); the deposit sums in `packs/jobs/pricing.ts`. Jobs writes no quote: its account may not, so the office calls `quote.create` with what `quoteFor` supplies. No quote record and no migration. ADR 1386. Tests: `packs/jobs/test/quotes.test.ts`, `apps/runner/test/jobs-quotes.test.ts`. Not built: one call that writes the quote (a core `quote.fromRecord`), sending (stage 35 step 7), staged payments, any screen

- **Step 6** — not built — needs: step 5, stage 39 step 6, stage 35 step 8 — The customer's link

- **Step 7** — in progress — branch `timoconnellaus/tradies-build` — The schedule by crew. Built (ADR 1381): the crew and its members (`jobs.crewteam`, `jobs.crewmember`); `bookVisit` taking a crew; `bookDays` for whole days (one visit a day under one span, all or none); `visitsToArrange` (booked visits nobody is on, and open jobs at a site with no visit); the client's rows, columns and bars (`packs/jobs/client/crews.ts`); the week with a row a crew and the day with a column a crew (`blocks/jobs-schedule`), a whole day saying which day of its booking it is; the Book sheet offering crews and whole days and saying whether each crew is free; the Schedule screen in the office's menu (`schedule.tsx`: the week, "Book a visit" from the jobs waiting, moving, and the note with its undo), given the roster's hooks by `uses` (ADR 1385). Tests: `packs/jobs/test/crews.test.ts`, `apps/runner/test/jobs.test.ts`, `packages/core/test/screens.test.ts`. The Schedule has Week and Day tabs: the day by crew opens on the day of what was just booked or moved. The note after a booking or a move names the business's day (it took the day in UTC, so a 7 am visit in Australia was named the day before; `visitWhen`, tested). Not built: one bar across a booking's days (needs a bar in the shared week grid, a screen for the owner to see); the "To arrange" screen over `visitsToArrange` (its drawn groups are by what was texted, so it waits for step 4); "Who is told" on Book and Move (waits for blanks a pack declares); dragging a visit

- **Step 8** — in progress — branch `timoconnellaus/tradies-build` — Usual hours. Built (ADR 1389, amended 2026-12-23): a person's usual hours as their weekly open hours in the host, with an unpaid break (first built as shifts, which stopped anyone being booked on a visit inside their hours; moved to the host's hours, migration 1961, before anything used it); changing them from a date; a weekday not worked with its reason (TAFE, training, RDO, other); an exception as that day's own hours, and its undo; hours on a day marked not worked refused once and let through; the week of everyone's hours with the days that differ (`usualHours`, `setUsualHours`, `hoursWeek`, `addException`, `undoException`). Tests: `packs/rostering/test/hours.test.ts` (12), `packages/core/test/staffing-hours.test.ts`, and against the real host `apps/runner/test/rostering-hours.test.ts` (6, one putting a person on a shift inside their hours). The Hours screen (`blocks/rostering-hours`, screen `rostering/hours`): the week with a row a person, Change usual hours in the side panel with the shared weekday buttons, Add an exception with its warning and Add anyway, and Undo. It has run in the app (`apps/app/e2e/rostering-hours.spec.ts`: hours set with a TAFE day, hours given on that day after the warning, and the undo), which found and fixed two faults: the warning showed as a plain refusal there, and an exception started with no break where the person's own applies. A crew follows its people's hours: `bookVisit` and `bookDays` put on a crew's people who work that day, answer who was left off (`notWorking`), refuse a crew nobody works that day (`crew_not_working`), and the Schedule's note after booking says who was left off (`packs/jobs/test/crews.test.ts`; on the real host with Rostering, `apps/runner/test/jobs-rostering.test.ts`). Before booking, the Book sheet says on each crew's line who does not work the day or days asked for, read from the host (`crewDays`, which writes nothing), so the screen holds no rule of its own. The week says the same in each crew's day (a "Not working" box naming who, or the whole crew), and a crew's line names everyone on it whether or not they are booked that week; watched in the app at the end of the hours journey. The Day says it as a line under the crew's name ("Not working: Liam Kelly"), for a crew with a visit that day, watched in the same journey. Not built: one person's hours as its own page; time off in the week and sending visits back; telling the person; whether a TAFE day is paid (the owner's)

- **Step 9** — not built — needs: step 7 — The crew's day on the phone

- **Step 10** — in progress — branch `cloud/j2-job-time` — Time on a job. Built, the data and tools (ADR 1384): `workedOn` on a job and `partOf` on a crew place, `clockIn`, `clockOut`, `jobTime`, and `draftLabour` (a draft labour line for each person at their rate, each entry on one line: `jobs.labourtime`); a person's usual rate on their crew member record. Tests: `packs/jobs/test/job-time.test.ts`. Not built: Start and Finish on the phone (step 9), a job's time on the office's screens, approving time through Jobs where Rostering is not installed, and a test against the real host

- **Step 11** — not built — needs: step 5, step 6, step 9, Today by declaration — The whole job on the phone, for one person

- **Step 12** — not built — needs: step 11, the payments provider's phone kit — Card on the phone

- **Step 13** — not built — needs: step 3, follow-ups on main — Over the limit

- **Step 14** — not built — needs: step 3, stage 35 step 7 — Job report and invoice

- **Step 15** — not built — needs: step 14, stage 35 step 10 — Getting paid

- **Step 16** — not built — needs: stage 61 step 6, a Xero test organisation — Xero

- **Step 17** — not built — needs: step 1, step 8, one-screen setup on main — Setting a business up

- **Step 18** — built — PRs #1107, #1108, #1110, #1113, #1116, #1117, #1119, #1120, #1121, #1123, #1130 — The CRM. Built: a card for each quote and the general board, sheet and set-up (stage 103 steps 13 and 14); a customer's yes accepting the job (step 5); and the job's own page (`packs/jobs/blocks/jobs-job`): tabs Overview, Visits, Quote, Invoice and Photos, laid out by the pack (ADR 1880); Send quote beside the job's name, then Book a visit once it is accepted, or New quote after one that was declined, ran out or was withdrawn (a send or a draft whose answer was lost is asked again with the same key, so it is never done twice); and on Overview **Customer**, **Quote** (the lines, the total and its dates), **Pipelines** (where the quote's card stands, who looks after it, Open card) and **Visits** (when each is and who goes), above the job's details, history and changes. A job a website form made says so in its history, with the answer about marketing. The Pipelines section is listed only where that pack is installed. A screen's write now reads the other open screens again, so the card shows as the quote goes. `apps/app/e2e/jobs-quote.spec.ts` walks it from the job to the customer's yes. Service reminders: each morning Jobs notes the work that is due again (`jobs.service`, a type of work's Due again after), which moves or starts the customer's card on a board and sends the step's text, naming the work, to those who said yes; Follow-ups says why the others got none (ADRs 1370 and 1471 as amended 2026-12-24, migration 2050, `apps/runner/test/jobs-service-reminders.test.ts`). A customer has one card there, so with two services due at once, booking either ends it and the other sends no more. The booking form: a form on the website makes a job (`jobs.job` as a Forms destination), named after the form, with its site made from the address typed (`bookingSite`), and the job's **Customer** section shows their answer to marketing with where, when and the words they read (the Pipelines pack's `pipelines-offers`, which the card's sheet draws too; ADR 1860, `apps/runner/test/jobs-website-booking.test.ts`). A card says the job's number, the visit coming up and who goes, or the last job and what was paid, and the reminder ends with the page where the customer books (ADR 1870).
