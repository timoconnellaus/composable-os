# ADR 0852: Pay counts approved recorded hours: the switch date, lines from entries, not recorded counted and flagged, leave lines, the lock's refusals, the export's added columns

Status: accepted, 2026-12-04 (stage 58, build step 3: pay). Builds on
[ADR 0850](0850-time-entries-the-hosts-clock-overlaps-refused-and-worked-on.md) (time entries),
[ADR 0851](0851-differences-from-the-roster-and-approval-of-time.md) (approval) and
[ADR 0853](0853-leave-types-requests-the-balance-ledger-and-approved-leave-as-unavailability.md)
(leave). Amends [ADR 0627](0627-pay-periods-the-basis-the-totals-the-lock-and-the-export.md) (pay
periods) and [ADR 0626](0626-the-rostering-pack-and-bookings-additions.md) (Rostering's settings),
and stage 45's decisions 10 and 18. Spec: [stage 58](../stages/58-timesheets-leave.md), decision 1
and "Platform: pay counts approved recorded hours".

## Context

Hourly staff are to be paid from the hours they recorded and had approved, not from the roster
(the owner's decision 1, 2026-11-24). A rostered shift with nothing recorded still counts its
rostered time and is flagged for the manager, so nobody goes unpaid for a shift they forgot to
record. Payroll also needs each approved leave day, of everyone, salaried staff included. Pay
periods are the host's (ADR 0627): this changes what their lines count, not who reads them, how a
period is placed, or that nothing beyond summing minutes is computed.

A business that does not record time must see nothing change: its totals, its locked periods and
its export, byte for byte.

## Decision

- **The switch** is a date: Rostering's `recordedFrom` (a text setting, empty by default, a person
  approves it), declared in its `staffing.settings` beside the pay period's and read by the host
  (`recordedFromDeclaration` in `staffing/rosterers.ts`, `recordedFromOf` in `staffing/pay.ts`).
  Empty, or not a date, pays from the roster exactly as before. It may be set only to a date after
  the last stored (locked or reopened) pay period ends (`extensionSettings.update` refuses it,
  `pay_period_held`), so nothing a locked period counted moves. A shift or entry dated before it is
  counted as before. The SDK's contract check refuses `recordedFrom` without `staffing.pays` (it is
  a pay holder's).
- **The lines** (`periodLines`): for a person counted **by time** on a date on or after the switch:
  - a shift with approved entries of its own person against it is one line, `source: entry`,
    counting the entries' minutes (end minus start as instants, whole minutes each) less their
    break minutes; its set-up and pack-down minutes are not added (the entries cover them), and
    `rosteredMinutes` (shift plus set-up and pack-down) is kept beside;
  - a shift with no approved entry (none, waiting, rejected or withdrawn) counts its rostered time
    as before, `source: roster`, and is flagged `notRecorded` (for review);
  - a shift marked not worked counts nothing, as before; an approved entry against it puts it for
    review;
  - an approved entry against a `workedOn` record, against nothing, or against a shift that is no
    longer its person's is a line of its own (`source: entry`): the record's object and id (the
    entry's own, `core_time_entry`, for other work), its kind's name or "Other work", its title or
    "Other work", no shift minutes.
  The approved entries are read once, by local date (a day either side) and then exactly by the
  period's instants, so a year of entries reads the period's rows only. By-class lines and
  evidence are unchanged; a per-class coach's entries change nothing. An entry belongs to the
  period its start is in, as a shift does.
- **Each line gains** `source`, `rosteredMinutes`, `recordedMinutes`, `breakMinutes`, `entries`,
  `notRecorded` and `approvedBy` (names; "Matched the roster" for the host's own approval).
  Migration 1272 adds them to `core_pay_line` with defaults that read every line locked before it as
  a roster line, nothing recorded (`rostered_minutes` null reads as the shift plus its set-up and
  pack-down). A line is **for review** when someone else took its list, it was not recorded, or it
  was marked not worked with an approved entry.
- **Leave lines**: every approved leave day dated in the period, of anyone (counted or not): name,
  email, date, type, paid (a label), unit and the amount approved, and who approved it. Not in the
  totals: a section of its own. Stored at the lock in `core_pay_leave_line`, written only into a
  version being locked and never changed or removed (as `core_pay_line`).
- **The lock** is refused while any entry dated in the period is open or waiting (`time_waiting`,
  saying how many and whose, to the pay holder) or a leave request with a date in it is not yet
  decided (`leave_waiting`). Its fingerprint adds the period's entries, its leave requests, days and
  the ledger's entries for them, the leave types and the settings: anything written between the
  read and the batch fails the lock whole. The fingerprint is read before what waits, and the batch
  also guards that no entry in the period is open or waiting and no request with a date in it is
  requested, so an entry opened or reopened, or leave asked for, while the lock runs refuses it
  (`roster_changed`) rather than being locked undecided. After it, triggers refuse every insert, replace, update
  and delete of an entry dated in the period, of a leave request or day with a date in it, and of
  the ledger's entries for such a request (`pay_period_locked`). They are created after each table's
  own triggers, so SQLite fires them first and the refusal says it is the lock.
- **The export** is byte for byte as before while the business has no switch date and no leave
  type. Otherwise every column stays where it was; each line gains at its end source, rostered
  minutes, recorded minutes, break minutes, not recorded and approved by; "for review" also says yes
  for a line not recorded; and a blank row and a third section, leave, one row per leave day
  (name, staff email, date, type, paid, unit, amount: hours or days to two places). Formula cells
  are neutralised as before.
- **A person's own totals** (`staffing.myPay`) give, under the same condition, their lines' source,
  rostered, recorded and break minutes, entries and not-recorded flag, and always their own leave
  days; never who approved (another person's name).
- **The pay holder's totals** give each line's new fields, the leave lines, and for an open period
  what its lock waits for (entries per person, leave requests).

## Consequences

- Stage 45's decisions 10 ("the host totals rostered hours") and 18 ("what counts is the roster as
  it stands at the lock") hold until the switch date, and after it for people not counted by time;
  decision 19 (set-up and pack-down count for pay) holds for roster-counted lines only.
- Unchanged: who is counted, the period and `periodFor`, `hoursOf`, reopening and versions, the
  shift lock triggers, the not-worked mark, the 10,000-line limit (entry lines count toward it, and
  leave days have the same limit), who reads pay, and that nothing is computed beyond summing
  minutes. Subtracting a break the person entered is arithmetic on what they entered, not a break
  rule.
- Rostering gains the `recordedFrom` setting; its tools, the other recording settings and the
  screens are steps 5 and 6.
