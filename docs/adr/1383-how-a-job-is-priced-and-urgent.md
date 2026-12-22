# ADR 1383: How a job is priced, and urgent

Status: accepted, 2026-12-22.

Amends [ADR 0756](0756-the-jobs-pack.md) (a job gains how it is priced, its type of work, out of
hours and urgent) and builds on [ADR 1380](1380-a-trades-settings-and-price-list-in-jobs.md) (the
settings and the price list). Records what [stage 104](../stages/104-tradies-first-version.md)
step 2 built.

## Context

Step 1 gave a business its call-out fee, what the fee includes, its out-of-hours prices and a
price list in which each type of work says how it is priced. Nothing used them: a job knew only
whether it was charged at a fixed price or by time and materials (`billing`), which is what
decides the lines an invoice takes (ADR 0757).

## Decision

1. **A job says how it is priced** (`pricing`: call-out then by the hour, fixed price, quote
   first) and its type of work (`workType`, a visit type). The way starts as the type of work's
   own and the office changes it on one job.
2. **The way to price decides how the job is charged, in one place.** Call-out then by the hour is
   time and materials; a fixed price and a quote are fixed price (`BILLING_OF`,
   `packs/jobs/pricing.ts`). `pricing`, `workType` and `outOfHours` are written only by the
   pack's tools (`enquire`, `setPricing`), which write `billing` with them, so the two cannot be
   set apart through those tools. Invoices and what is unbilled keep reading `billing` and are unchanged. A
   job with no way to price (a plain project, a job made before this) is as it was.
3. **The way is not changed once the customer has accepted the job.** `setPricing` refuses it;
   extra work is a variation.
4. **The starting price is one draft line, written by `priceJob`.** A call-out is a labour line at
   the business's fee whose words say what it includes; a fixed price is an estimate line at the
   price list's price for the type of work, or at an amount given for that job. Each is marked by
   its item code (`call-out`, `fixed-price`) so that a job has one live line of each. A quoted
   job gets no line: its quote carries the price (step 5). The line is approved as any line is:
   a labour line by the office, an estimate by the customer's acceptance.
5. **Saying the way needs no sight of prices; the money does.** `setPricing` is for anyone who
   manages jobs. `priceJob` and `jobPrice` are for those who see prices (`jobs:prices`).
6. **Out of hours is said on the job.** A job marked out of hours takes the out-of-hours call-out
   where the business has out-of-hours prices. `outOfHoursAt` works out whether a time is out of
   hours by the business's rule, for the steps that know a time (time on a job); it is told
   whether the day is a public holiday, because Jobs keeps no list of them.
7. **Every sum is in the pack** (`packs/jobs/pricing.ts`, used by the tools): the call-out, the
   minutes of labour it covers, labour by the hour, and what a job comes to from its lines. A
   block shows what a tool answered.
8. **Urgent is a switch on the job**, the office's to set. The pack's lists put an urgent job
   first in its group (`urgentFirst`, used by the work orders list's groups) and the crew's day
   carries it for each visit.

## Considered

- **Replacing `billing` with the way to price.** One field, and every invoice rule, the unbilled
  statement and stored jobs would move with it. Not needed to price a job three ways.
- **A call-out as its own kind of line.** A fifth kind would need a place in what an invoice
  takes; a call-out is labour the customer is charged for, so it is a labour line.
- **Working out out of hours from the visit's time alone.** A job is often priced before it is
  booked, and a public holiday is not known to Jobs.

## Consequences

- The call-out's included minutes are taken off the job's labour when time on a job becomes
  labour lines (step 10): `chargeableMinutes` is there for it. Until then labour lines are
  written by hand.
- The general Jobs board and tables sort by one field, so they show Urgent as a column and do not
  put urgent jobs first. Doing that there needs a view that sorts by two fields, which is the
  platform's to add.
- `billing` can still be changed on the job's own form, apart from the way to price. Holding the
  two together against every writer would be a behaviour of the host.

## Amended 2026-12-22: the call-out covers each person's first minutes

The owner settled which minutes a call-out includes when more than one person is on the job: each
person's first minutes on site (each tradie's first half hour, by the business's own number), not
a share of the job's total time.

- `draftLabour` (ADR 1384) leaves each person's covered minutes out of the hours it charges, at
  that person's own rate. The labour line keeps the whole time in `minutes` and what was left out
  in `coveredMinutes`, so a later draft for the same person covers only what is left of their
  first minutes. A person there for less than the covered time gets a line of no hours.
- A business with no call-out fee includes nothing, and so does a job priced another way or
  labour marked not charged.
- The call-out line says it, from the business's number: "Call-out. Includes the first half hour
  for each tradie". A labour line with minutes left out says "Labour (Standard), after the first
  half hour the call-out includes". These are the lines an invoice and a quote carry, so the
  customer reads it there.
