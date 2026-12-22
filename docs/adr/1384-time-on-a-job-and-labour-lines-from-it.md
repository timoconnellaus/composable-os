# ADR 1384: Time on a job, and labour lines from it

Status: accepted, 2026-12-22.

Amends [ADR 0756](0756-the-jobs-pack.md) (Jobs gains its time tools) and
[ADR 0757](0757-billable-lines-taken-once-released-on-void.md) (where the time a labour line
stands for is kept). Records what [stage 104](../stages/104-tradies-first-version.md) step 10
built of [stage 39](../stages/39-jobs.md) step 8b, through the Jobs seam of
[stage 58](../stages/58-timesheets-leave.md) step 7 (ADR 0850).

## Context

Stage 58 keeps one record of time worked, the time entry, and lets a pack declare what time is
recorded against (`workedOn`) and what it counts to (`partOf`). Jobs had declared neither, so a
job had no time and a labour line was typed by hand.

Stage 39 step 8b asked for the host to keep which entries a labour line covers in a core table
(`core_billable_cover`, unique an entry). That is a migration and a change to `billable`, and
the Jobs builders of stage 104 were given no migration.

Stage 104 decided that hourly rates stay the Rates list (Standard, After hours, Apprentice), a
rate for each kind of person, because time is recorded for each person.

## Decision

1. **Jobs declares the seam and holds no hours.** `jobs.job` declares `workedOn` (live while its
   stage is open, read by `jobs:manage`); the crew place declares `workedOn` with
   `partOf: "visit.job"`. A visit moved to another job takes its time with it.
2. **Starting and finishing are the person's own act.** `clockIn` records against the caller's
   own booked place on a visit, or against a job; `clockOut` finishes it. Both are `humanOnly`
   and call stage 58's operations, which keep every rule of an entry. Approval stays stage
   58's: a rosterer where Rostering is installed.
3. **`draftLabour` makes one draft labour line for each person** from the job's approved time
   that is on no line: hours at a rate, with the person, the minutes and the rate kept on the
   line. The rate is the one named in the call for that person, else the person's usual rate
   (a new field on their crew member record), else the job's default rate. With none, the line
   has no price and an invoice refuses it. `notCharged` drafts the time at zero, so it is
   accounted for. The quantity is the minutes over 60 to a millionth, so the amount is rounded
   once.
4. **The time a line stands for is a Jobs record, not a core table.** `jobs.labourtime` holds
   one record for each entry on a line, unique by entry while it is counted, so the database
   refuses an entry on two live lines. This replaces `core_billable_cover` for now: no
   migration, and no other pack bills time yet.
5. **Time is taken when the line is drafted, not when it is approved** (stage 39 said approved).
   Two people drafting at once then cannot both hold an hour; the loser's line is voided whole.
   Voiding a labour line releases its time. A void that stopped half way is finished by the next
   `voidLine` or `draftLabour`.
6. **A labour line made from time is not rewritten.** `editLine` refuses it (void it and draft
   again with another rate), and `approveLine` refuses one that no longer holds all its minutes.
7. **The line a customer reads names the rate, not the person**: "Labour (Standard)". Whose
   time it is stays on the line for the office.

## What it is not

- Not pay. Pay rates and payroll are stages 58 and 45; a charge-out rate is what the customer
  is charged.
- Not a pair's rate. A plumber with an apprentice is two people's time at two rates.
- Not the phone's Start and Finish buttons, which stage 104 step 9 builds on these tools.

## Consequences

- If a second pack bills time, the record moves to the host as stage 39 drew it, and
  `jobs.labourtime` is read into it.
- A person on no crew has no usual rate and is charged at the job's default. The Team pages
  (stage 104 step 8) are the better home for a person's rate; the field moves there then.
- Where Rostering is not installed, nobody approves time through Jobs yet: the approver's tools
  for a `jobs:manage` holder are not built, since the Tradies product lists Rostering.
- An entry approved after a draft waits for the next `draftLabour`, which makes a further line.

## Amended 2026-12-22: a call-out's minutes are left out

On a job priced by call-out, `draftLabour` leaves each person's first minutes out of the hours
charged, as ADR 1383's note of the same date says. `coveredMinutes` on the line and in the tool's
answer says how many.
