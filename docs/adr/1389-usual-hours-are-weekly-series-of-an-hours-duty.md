# ADR 1389: Usual hours are weekly series of an hours duty

Status: accepted, 2026-12-22; amended 2026-12-23 (at the end: usual hours are the host's open hours, not shifts).

Amends [ADR 0626](0626-the-rostering-pack-and-bookings-additions.md) (Rostering gains usual hours). Records the rules
[stage 104](../stages/104-tradies-first-version.md) step 8 built first: the data and the tools.
Its screens follow.

## Context

The owner chose usual hours over a roster for a trade (2026-12-22, choice 10): a crew works the
same hours every week, so each person has usual hours and a day that differs is an exception.
Rostering was built for a gym that fills shifts. It already keeps a weekly pattern with its
regular person (a duty series), makes that pattern's dated shifts ahead, refuses anyone being on
two shifts at once, and totals a person's hours for a pay period.

## Decision

1. **Nothing new is kept for when someone works.** A person's usual hours are weekly duty series
   of one duty marked as hours (`duty.usualHours`; the first use makes it, named "Work"), with the
   person as the regular person. The host makes their shifts ahead as it does any series'. So
   the roster, the time claim, time off and pay periods read usual hours with no change.
2. **One line of hours is one series:** some weekdays, a start, a length and an unpaid break
   (`dutyseries.breakMinutes`, copied to each shift). A person with a half day on Fridays has two
   lines.
3. **Hours change from a date, never in the past** (`setUsualHours`). A line that goes on
   unchanged is left alone, so a day already changed by hand stays as it is. A line that stops
   has its last date set to the day before; one that had not started yet is ended. New lines
   start on the date.
4. **An exception is one day** (`addException`). On a day already worked it changes that day's
   shift; on a day not worked it makes a shift of its own. Usual hours stay as they are. It
   answers what the day was, and `undoException` puts that back.
5. **A weekday not worked can carry a reason** (`rostering.dayoff`: TAFE, training, RDO, other),
   set with the usual hours. Hours on such a day are refused once (`usually_off`, with the
   reason) and go ahead when the caller says so (`anyway`), as the owner asked: a warning that
   can be gone past, for that day only.
6. **A day differs when it does not match the line that applies that day** (`hoursWeek`): its
   start, its length or its break. Nothing is stored to say so.
7. **Whoever rosters sets hours** (`rostering:manage`), and changing them is a person's act: an
   assistant may ask and a person applies it. The reason for a day not worked is read by those
   who roster and by nobody held to a role, since a reason can be private.

## Consequences

- A person's shifts for new hours appear when the host's job has made them, moments after the
  change, eight weeks ahead.
- A day not worked that should be paid (a TAFE day under an award) is not counted as hours here.
  That is the owner's to decide and is not built.
- The person is not told when their hours change. The texts the mock-ups show are not built.
- Time off is not read into `hoursWeek` yet: a day off shows by its shift being gone.
- The gym keeps its roster: nothing changes for a business with no hours duty.

## Amended 2026-12-23: usual hours are the host's open hours, not shifts

Decision 1 was wrong, and decisions 2 to 4 and 6 change with it. It kept usual hours as duty
series, so each working day was a shift. The host lets nobody be on two shifts at once, and a
visit's crew place is a shift (ADR 0751): a tradie with usual hours of 7 am to 3:30 pm could not
be booked on a visit inside them. Found while building the screens, before anything used it.

Hours say when someone is at work. A shift says what they are on. The host already keeps the
first, apart from the second: open hours (`core_staff_hours`, `staffing.hours.*`,
[ADR 0762](0762-open-hours-and-free-times.md)), weekly entries with weekdays, a start, an end and
first and last dates, which claim nobody's time. So:

1. **A person's usual hours are their weekly open hours in the host**, those open for every kind
   of work. One line is one weekly entry. No duty is marked as hours and no shift is made;
   `duty.usualHours`, `dutyseries.breakMinutes` and `shift.breakMinutes` are gone (they were
   never on `main`).
2. **An entry carries its unpaid break** (`break_minutes`, migration 1961). Free times do not
   read it; it is taken off when hours are added up.
3. **An exception is a day's own hours** (kind `day`, migration 1961): hours on one local date
   that stand in place of the weekly hours starting on it. One a person a date; a second changes
   the first. `addException` answers what the day's own hours were, and `undoException` (by
   person and date) puts that back, or removes them so the usual hours apply again.
4. **Hours still change from a date, never in the past**: an entry that goes on unchanged is left
   alone, one that stops has its last date set to the day before, one not yet started is removed.
5. **A day differs when it has hours of its own** (or extra hours). Nothing else is compared.

Decisions 5 and 7 stand: a weekday not worked with its reason, refused once and let through, and
whoever rosters sets hours, a person applying an assistant's change. The host's own rule is the
same (`staffing.hours.set`: a person's own, or anyone's for someone who rosters).

What follows:

- A business that takes appointments (a gym's coach) and sets usual hours has one set of hours:
  the hours a coach is at work are the hours they can be booked in. Hours for some kinds of work
  only are an appointment book's, and usual hours leave them alone.
- Pay periods do not read usual hours: they count shifts and what was worked. A trade's time is
  recorded on its jobs (stage 104 step 10).
- A day with no work at all for one date is time off (`staffing.away`), not hours.
- The roster does not show hours. The Hours screen does.
