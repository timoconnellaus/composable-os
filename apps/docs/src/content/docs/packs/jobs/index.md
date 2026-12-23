---
title: "Jobs"
description: "Jobs and projects moving through pipelines of stages, with sites, visits booked with a crew who are never in two places at once, lines of what is quoted, added and used, variations, charge-out rates and a download of what is unbilled."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Jobs and projects moving through pipelines of stages, with sites, visits booked with a crew who are never in two places at once, lines of what is quoted, added and used, variations, charge-out rates and a download of what is unbilled.


## What it is for

Jobs runs the work of a trades or services business (an electrician, a plumber, a cleaner, an
installer) from the first call to what is owed. An enquiry becomes a job; the office records that
the customer accepted the work; visits are booked with a crew; on site the crew records the
materials they used and proposes extra work (a variation), which the customer approves on the
business's phone or the office records on the customer's word; when the work is finished, the
customer, or whoever is there for them, signs it off on the phone; and the office downloads what is
owed for its accounting system. A business with
no site visits (an agency, a studio) uses the same record as a plain project, with tasks and a
board of stages.

It requires no other pack. Beside Rostering, a crew member's place on a visit is on the same
roster as everyone's shifts.

## Concepts

- **Job** (`jobs.job`): a piece of work for a customer (a Person), or an internal project: its
  number (`J-1001` and up, given by the host), title, customer, organisation, site, pipeline and stage, how it is charged (**fixed price** or
  **time and materials**), default rate, owner, description, **work done** (what was done, in the
  words the customer signs off) and lost reason. It keeps three facts
  the host sets: **accepted** (when, and whether by a quote or by the office on the customer's
  word), **signed off** and **invoiced**.
- **Parties on a job**: besides its customer, a job can have an **agency**, a **property manager**,
  a **landlord** and a **tenant** on it, each a Person or an Organisation, with a note. They are
  the platform's parties (`party.add`, `party.list`), not a Jobs record, and being one gives no
  access to the job.
- **Pipeline** and **job stage** (`jobs.pipeline`, `jobs.stage`): a kind of job and its steps,
  edited under Settings. The pipeline, the stage, and the job's pipeline, stage, status, closed
  date, lost reason and owner are the staged archetype's, the shape Deals takes too. Seeded: **Trades** (Enquiry, Site visit, Quoting, Quote sent, Accepted,
  Scheduled, In progress, Complete, Signed off, Invoiced, Paid, Lost, Cancelled) and **Projects**
  (Planning, In progress, Review, Done, Cancelled).
- **Site** (`jobs.site`): where the work is: an address, its customer and any hazards the crew
  should know of. It keeps no access codes. The address is typed once, in the one address field,
  which suggests addresses as they are typed (ADR 1690).
- **Visit type** (`jobs.visittype`): a kind of visit (Site visit, Electrical, Plumbing, Clean): its
  usual length, the checklist each person on it ticks, and what someone must be qualified for.
- **Visit** (`jobs.visit`): one booked time at a job's site, with an arrival window for the customer
  and notes for the crew. Booked, on the way, on site, then done, missed or cancelled. Its times,
  zone, visit type and crew are the scheduled archetype's, the shape a class and an appointment
  take too: booked, on the way and on site are its scheduled, done and missed its done.
- **Crew place** (`jobs.assignment`): one person's place on a visit, a shift at the visit's time,
  booked or cancelled, as the scheduled archetype gives a crew.
- **Line** (`jobs.line`): something quoted, added, used or owed: an **estimate**, **variation**,
  **material** or **labour** line, with a quantity, unit, unit price, cost and tax code. Draft,
  approved, billed or void. A line on an invoice names it (**invoice**, set by the host).
- **Photo** (`jobs.photo`): a picture taken on a visit, kept on the visit's job: who took it and
  when, and the picture as a record file (ADR 0834). A picture chosen from the phone that does
  not say when it was taken keeps the time it was sent (`timeIs`: `sent`), and the phone shows
  that time as "Sent". Kept, or removed by the person who took it,
  which deletes the picture.
- **Variation** (`jobs.variation`): a change to agreed work (why, who asked, its lines), proposed,
  then approved, declined or withdrawn.
- **Rate** (`jobs.rate`): a charge-out rate per hour (seeded Standard, After hours, Apprentice,
  with no price until the business sets one).
- **Type of work**: a visit type, read as a row of the price list: its usual length, how it is
  priced (**call-out, then by the hour**, a **fixed price** or **quote first**) and who does it
  where it takes a licence. It holds no price, because a crew account reads visit types.
- **How a job is priced**: a job says its type of work and how it is priced, which starts as the
  type's own way and the office changes on one job (`setPricing`) until the customer accepts. The
  way decides how the job is charged: call-out then by the hour is time and materials, a fixed
  price and a quote are fixed price. `priceJob` writes the starting price as one draft line: the
  business's call-out fee as a labour line that says what it includes (the out-of-hours fee for a
  job **out of hours**), or the type of work's fixed price as an estimate line. The call-out
  includes each person's first minutes on site, which labour drafted from time then leaves out. A quoted job gets
  no line, since its quote carries the price. `jobPrice` says what the job comes to so far. Every
  sum is in the pack (`packs/jobs/pricing.ts`); no screen does one (ADR 1383).
- **Urgent**: a switch on a job. An urgent job is first in its group in the lists of jobs, and its
  visits say so on the crew's day.
- **Fixed price** (`jobs.price`): the price of a type of work charged at a fixed price, one for
  each visit type. A crew account does not read it.
- **Service due** (`jobs.service`): work a customer had done that is due again. A type of work says
  how many months after a job is paid the next one is due (**Due again after**), and a check each
  morning notes the customers it has come round for, leaving out anyone with a newer job of that
  type at that place, or a website booking nobody has read. One a customer a week, the longest due
  first: the others wait their turn. A job's type is its own or that of a visit on it. It is **booked** once a
  visit of the type is booked on a new job, or a newer job of the type is paid, and **not needed**
  when the office says so or puts it in the Trash, and then no reminder is sent for it. A crew account does not read it.
- **Trade**: what the business does (plumbing and gas, electrical, painting and the rest), chosen
  in the settings. Each trade has a word for its people and a list of the types of work a new
  business of that trade starts with (`packs/jobs/trades.ts`).
- **The trade settings** (`packs/jobs/settings.ts`): whether other businesses order work and which
  kinds (agencies, strata managers, builders, insurers, facilities managers); how a time is first
  asked for and a visit's window; how long a quote is valid, the usual deposit, payment in stages
  and whether work off the quote waits for the customer; the call-out fee, the labour it includes
  and the out-of-hours prices.

## How the pieces fit

- **The facts are the host's, not a drag on the board.** Accepted needs the accepted fact, Signed
  off the sign-off and Invoiced an invoice ([stages](/reference/behaviours/#stages)). A person, the
  assistant, an MCP client or an import moving a job into one of them is refused, naming the
  missing fact, and nobody writes a fact on a form. The stages that wait on a fact are changed only
  by an admin in person. A customer accepting the job's quote accepts the job: the host sets the
  fact and approves the lines quoted ([quoted](/reference/behaviours/#quoted)), and the job moves to
  the next stage that needs it. Where the customer says yes another way, the office records it with
  `recordAcceptance`: a person's own act, recorded as the office's, approving exactly the estimate
  lines the customer accepted.
- **A booking form on the website makes a job.** A form in the Forms pack can name a job as what it
  makes. The customer is the person who sent it, found or made from their email; the job is named
  after the form, comes from the website, and keeps the description and the address they typed
  (**Address given**). Its history says "Booking request from the website", with what they answered
  about marketing. Its site is the customer's own at that address, or a new one; where two of theirs fit, the office chooses. With no email
  there is no customer and no job; the form's answers are kept either way. With Pipelines
  installed, the job's page shows what the customer answered about offers, where and when. A no counts
  at once even when they booked without signing in; a yes from a customer already on file does not.
- **A crew follows its people's hours.** Booking a crew (`bookVisit`, `bookDays` with
  `crewTeamId`) puts on its people who work that day, by the hours the host keeps for each
  (`staffing.hours.list`): someone with usual hours and none that day is left off, and the answer
  names them (`notWorking`). Someone with no hours set works every day; a person named by hand goes
  whatever their hours; a crew nobody works that day is refused (`crew_not_working`).
  `assignCrewTeam` puts a crew on a visit already booked by the same rule, all of them or none.
  `crewDays` answers the same before anything is booked: who of each crew does not work each day
  asked about, which the Book sheet shows on the crew's line.
- **A crew moves with its visit.** Each crew place takes its visit's start, end, time zone and type
  from the host, in the visit's own write ([staffed](/reference/behaviours/#staffed)): moving a
  visit, by any path, moves its whole crew, and a move that would put anyone in two places at once
  is refused whole, naming them. Two people putting one person on two overlapping visits at once:
  one succeeds. A crew place is saved with its warnings (the person away, or not qualified for the
  visit type), which never stop it. Cancelling a visit cancels its crew places. Crew places are on
  the roster and in each person's calendar feed as any shift is, shown to other staff as the visit
  type, since a job's title can name the customer.
- **Who books.** Booking, moving and cancelling visits and putting crew on and off them are a
  person's acts: the assistant and MCP clients ask, and a person approves. With Rostering
  installed, only someone who rosters says who works a shift, by any path.
- **A visit's moves are its tools'.** On the way, on site, done and missed are marked by someone on
  the visit or the office, a person's own act; cancelling is the office's. No record write moves a
  visit, and a booked visit goes to the Trash only by a person who may use those tools.
- **The office moves a visit to a time that works.** The Schedule's Move sheet asks `moveTimes`
  for a day: what else the crew has on, and only the times that work for all of them. A time
  the office chooses itself is judged by the host (`check`): one that would put someone in two
  places can't be used, and anything less (someone away or outside their hours, a short drive
  between sites) is shown and moves only once "Move anyway" is ticked. A reason, when given, is
  kept on the visit (`movedReason`). A visit booked for a whole day moves by its day and keeps
  its hours; only someone away counts against it. A move clears the arrival window the
  customer was told. The Schedule says what moved, with Undo (ADR 1780).
- **A tradie moves their own visit.** Someone on a booked visit moves it from the phone
  (`moveMyVisit`), only to a time `moveTimes` offers within 21 days: everyone on it free, inside
  usual hours, nobody away, the travel gap clear. There is no moving anyway; that is the
  office's. The visit says who moved it and from when (ADR 1840).
- **The crew sees only its own jobs.** A crew account (the **Crew** role) reaches the jobs, visits
  and crew places of its own booked crew places, from a week before the visit to a week after;
  any other job is not found. It reads no line, rate
  or site record; `myVisits` and `myJob` show it the site's address and hazards for its own jobs,
  and quantities, never prices. It marks its visits, records materials and proposes variations on
  its own jobs only.
- **A line never changes once written.** What a line is, for which job, how many and at what price
  are written only by the pack's tools, when the line is made. Correcting a draft (pricing a
  material the crew recorded) voids it as replaced and makes a corrected copy. Approving a line,
  voiding it and billing it are moves only the tools and the host make, so an approved line is
  never edited, moved to another job, or put in the Trash by a record write.
- **A variation is decided before the work.** Only the job's customer approves extra cost: on the
  business's phone (the crew confirms it is them, and the page asks "Are you …?"), or the office
  records their word (a person's own act, recorded as the office's, never as the customer's). Its
  lines are approved or voided with it, in the same write. On a fixed-price job every line is
  priced first, and the customer sees each price and the total; on time and materials, unpriced
  lines are "charged at the job's rates".
- **The customer agrees to exactly what was shown.** Approving a variation and signing a job off
  are [record points](/reference/behaviours/#agreements) (`variation`, `signoff`), asked for each
  record, once the business has attached its wording at the point. The acceptance keeps a
  fingerprint and a copy of what was shown, the wording's version, who and how; if anything shown
  changed since, it is refused ("Look again") and nothing is written. Once accepted, a variation's
  title, why, who asked and its lines' words and numbers, and a signed-off job's title and work
  done, are held: every writer is refused a change (voiding an approved line, charging less, stays
  possible). The customer is emailed a copy with a PDF of what they agreed to.
- **The phone page.** `startApproval` and `startSignOff` (the crew on the job or the office; a
  person's own act) answer a link on the business's desk address that opens once, within 15
  minutes, holding no staff sign-in: open it in the phone's browser or show it as a QR code.
  Starting another ends the earlier one. A sign-off is signed by whoever is there for the customer
  (a tenant, a site manager), recorded as signed on site, never as the customer's own act; it shows
  no prices or lines, and has no decline. Signing off sets the job's signed-off fact; the office
  moves the stage. A deployment without the desk address has no phone page.
- **What is owed.** A fixed-price job owes its approved estimate and variation lines; a time and
  materials job its approved labour and material lines. Each line's amount is its quantity times its
  unit price in cents, rounded once, and every total is a whole number of cents.
- **Invoiced once.** Lines are billable: "Invoice this job"
  (`invoice.fromRecord`) makes a draft invoice of what the job owes and is on no other invoice (a
  fixed-price job's approved estimate and variation lines, a time and materials job's approved
  labour and material lines), each at its price before tax with its tax code's rate, billing the
  job's organisation with its customer as contact (whether or not the customer is linked to it),
  or the customer. A line is held by one invoice
  at a time, refused to a second even at the same moment; while a draft holds it, it cannot be
  voided. Taking it off the draft, or deleting the draft, gives it back. Issuing the invoice bills
  the lines and records the job as invoiced, so the Invoiced stage takes it. Voiding the invoice,
  or a credit note for a whole line, makes the lines unbilled again; once no invoice holds any of
  the job's lines, the job is no longer invoiced (its stage stays, and the office is told). A line
  with no price is refused, and only someone with `jobs:prices` puts a job's lines on an invoice.
- **Prices are the office's.** Pricing, approving and voiding lines and reading what is owed need
  `jobs:prices`, held by admins and whoever an admin grants it to. The download is a person's own
  and is in the audit log every time. `jobs:manage`, `jobs:schedule` and `jobs:crew` are every
  member's.

## Main flows

1. **Take an enquiry.** `enquire` with a title, the customer and a site (an existing one, or a new
   address), on Trades unless another pipeline is named. A project names the Projects pipeline and
   no site; its tasks are ordinary tasks linked to the job. The customer is a person on file, or a
   new one (a first name with a mobile or an email): the host checks for someone already on file
   and refuses with who (`possible_duplicates`, `person_exists`), and the call is sent again with
   that person or with `confirmNew`. The office does this on the Schedule's New job form.
2. **Estimate and accept.** Someone with prices adds estimate lines with `addLine`; when the
   customer agrees, the office calls `recordAcceptance` with how they agreed and the lines they
   accepted, and the job may move to Accepted in the same call.
   Or on the job's page: **Quote** shows the lines and the total, and Send quote, beside the job's
   name, writes the quote and sends it as the person signed in. The customer's yes accepts the job,
   and the button becomes Book a visit, which opens the Schedule on that job. After a quote is
   declined, runs out or is withdrawn, the button is New quote, which writes a draft from the job's
   prices to check and send. If the connection drops while a quote is sending, the page says whether
   it went, and pressing again never sends it twice. Where the customer already has another quote for
   the job, or the job has another draft, the page says so before a quote goes. With the Pipelines
   pack installed, **Pipelines** says where the quote's card stands and opens it. The page's tabs
   are Overview, Visits, Quote, Invoice and Photos.
3. **Book the work.** `bookVisit` with the job, visit type, start (the end defaults to the type's
   usual length) and crew; `assignCrew` and `removeCrew` change the crew; `moveVisit` moves it all;
   `cancelVisit` cancels it. `moveTimes` gives the times on a day a visit can move to: its whole
   crew free, inside their usual hours, nobody away, and the travel gap (the setting
   `travelGapMinutes`, 30 to start) clear either side of a visit at another site, a visit just
   over midnight on the day before or after included. `moveVisit`
   says what a move goes against, and with `onlyIfClear` refuses it instead. `moveMyVisit` is a
   tradie's own move of a visit they are on, only to an offered time. A moved visit keeps
   its last move, written with the move: who moved it, when, and when it was to start and end. Put
   back where it was (the Schedule's Undo), it keeps none.
4. **A day on site.** The crew reads `myVisits` and `myJob`, marks the visit with `markOnTheWay`,
   `markOnSite` and `markDone` (or `markMissed`), records materials with `addMaterial` (taking
   back their own draft with `removeMaterial`) and proposes extra work with `proposeVariation`.
   A visit's Parts used lists the job's materials (the newest 50, without those taken back); where the app has the Stock pack's picker, a
   part chosen from the van is recorded on the job as it comes off the van (ADR 1810). A visit's
   Photos takes a picture or chooses some from the phone, sends each to the host and puts it on
   the visit with `addPhoto` (`removePhoto` takes back one's own); the crew reads when a photo was
   taken and by whom, and the office sees the picture (ADR 0834, amended 2026-12-23): the job's
   page has a Photos tab (`jobPhotos`, the `jobs-job` block's `JobPhotos`) with the photos under
   each visit's day and who took them; one opens with when it was taken, by whom and on which
   visit, a Download button, and Previous and Next between the job's photos (the arrow keys on a
   computer, a swipe on a phone). On the phone (`jobs-native-my-day`) the day lists the
   visits; a visit has one main button, Start driving, then Start visit, then Finish visit, which
   asks what was done. Once on the way, a map button opens directions to the site's street
   address (no unit; a lot has none); a site's Getting in note says how to find it. Finish visit
   starts from what the job already says was done.
5. **Decide a variation.** Someone with prices prices its lines with `editLine`; on site the crew
   calls `startApproval` (the customer in front of them) and hands over the phone; or the office
   calls `approveVariation` or `declineVariation` with how the customer said so, or
   `withdrawVariation`.
6. **Approve what was used.** `approveLine` approves a material line; `voidLine` voids a line.
7. **Sign the work off.** The crew or the office writes what was done with `writeWorkDone`; with no
   variation waiting, `startSignOff` starts the phone page, and the person there signs it off.
8. **What is owed.** `unbilled` lists it by job with totals; `exportUnbilled` downloads it as a CSV.
   A billed line is left out, and one on a draft invoice says "on a draft invoice". `jobSummary`
   shows a job, its visits and crew, variations and lines without prices.
9. **Invoice the job.** `invoice.fromRecord` with the job (or some of its lines) makes the draft;
   `invoice.addLine` with a line adds one more; `invoice.issue` bills them; `invoice.void` gives
   them back.

## What is built

Jobs, pipelines and stages (seeded Trades and Projects), the four party roles on a job, sites, visit types, visits, crew places,
lines, variations and rates; the Crew role; `jobs:manage`, `jobs:schedule`, `jobs:crew` and
`jobs:prices`; the jobs board, open jobs, my jobs, the schedule, upcoming visits and variations
waiting views (the schedule a calendar of visits); tabs on a job, a visit, a site, a Person and an
Organisation; New buttons for sites, visit types, rates, pipelines and stages, while jobs, visits,
crew places, lines and variations are made by the tools; the default pipeline setting and the
trade settings; the price list's fields on a visit type and the fixed price record; a work order's number and spending limit
beside its job; crews and
their members, and a job booked for whole days (one visit a day, one bar); and the
tools `enquire`, `jobSummary`, `jobPhotos`, `recordAcceptance`, `bookVisit`, `bookDays`, `visitsToArrange`, `moveTimes`, `moveVisit`, `moveMyVisit`,
`cancelVisit`, `assignCrew`, `removeCrew`, `myVisits`, `myJob`, `markOnTheWay`, `markOnSite`,
`markDone`, `markMissed`, `addMaterial`, `removeMaterial`, `addPhoto`, `removePhoto`, `addLine`, `editLine`, `approveLine`, `voidLine`,
`proposeVariation`, `approveVariation`, `declineVariation`, `withdrawVariation`, `writeWorkDone`,
`startApproval`, `startSignOff`, `unbilled` and `exportUnbilled`; `importJob` and `importVisit`,
which bring in a job and a visit already booked from another system by its key (stage 132); time on a job (ADR 1384): a job
and a crew place declare stage 58's `workedOn`, `clockIn` and `clockOut` start and finish the
caller's own time on a visit or a job, `jobTime` reads a job's time, and `draftLabour` turns its
approved time into a draft labour line for each person at their rate, each entry on one line; the `variation` and `signoff`
record points, their hold and copy, and the phone page on the desk address; its lines billable
by stage 35's invoices; and the office's Work orders screen (stage 96): the open jobs by stage.

Work that is due again: the automations `servicesDue` (each morning), `serviceBooked` (a visit
booked) and `serviceDeleted` (one put in the Trash is kept as not needed), the journey signals `serviceDue` and `serviceBooked` a board's moves can count, and the
**Type of service** detail a follow-up's text can hold.

Not in the code yet: Start and Finish on the phone, a job's time on a screen; the customer's
private link and approving or signing off in My account; access notes; notices to the customer
and staff; files other than photos; the office's other screens (a work order, properties, agencies, job
reports, invoices, Jobs settings: generated and waiting on their wiring), and the crew and My
account screens.


## Reference

Generated from the code:

- [Data model](/packs/jobs/data-model/)
- [Operations and tools](/packs/jobs/tools/)
- [Permissions and roles](/packs/jobs/permissions/)
- [Screens](/packs/jobs/screens/)
- [Messages](/packs/jobs/messages/)
- [Settings](/packs/jobs/settings/)
- [Decisions](/packs/jobs/decisions/)

The specification is stage 39's, [39-jobs.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/39-jobs.md).

This page is [jobs/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/jobs/docs/overview.md), written by hand beside the code.
