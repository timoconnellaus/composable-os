# Stage 144: Date of birth and ages

Read first: [`AGENTS.md`](../../AGENTS.md); ADRs [0803](../adr/0803-a-birthday-as-day-and-month-on-person.md)
(a birthday), [0540](../adr/0540-the-family-link.md) (the family link),
[0642](../adr/0642-acceptances-a-record-nobody-changes-and-who-may-agree-for-whom.md) and
[0644](../adr/0644-enforcement-nobody-pays-or-books-without-what-is-due.md) (agreements), stage
[44](44-agreements.md) decision 20 (who is a minor). Decisions made here: ADRs
[2040](../adr/2040-a-date-of-birth-and-who-is-a-child.md) and
[2041](../adr/2041-ages-checked-wherever-someone-books-or-buys.md).

Status: **spec agreed (owner, 2026-12-25)**. Piece 04 of the gym app plan. Progress is in the
Status section.

## Goal

A person can have a date of birth. A class, a one to one, a plan and a pass can say "Ages 6 to 12",
and a business can say how old someone must be to join. The host checks it wherever someone books
or buys, and says the age when it refuses.

A business that sets no ages is as it was: nobody is asked for a date of birth.

## What is built

1. **The date, kept apart** (ADR 2040). Its own core table, `core_person_birth_date`, one row a
   person. In no view, list, search, export, dashboard or assistant's answer. Read by the person,
   someone they are linked to as a child, and a person on the staff. Staff lists show an age. The
   birthday's day and month follow it.
2. **Who is a child** (ADR 2040). With a date held, the date decides, against the age the business
   sets (18, or 16). With none, a linked child, as before. Someone staff marked is a minor whatever
   their age. A linked child stops being one on their birthday with no write.
3. **Ages on a thing** (ADR 2041). The behaviour `ages` gives an object a youngest and an oldest age,
   in years, or in months for little ones. Bookings' class type and one to one, and Memberships'
   plan and pass, declare it.
4. **Checked everywhere** (ADR 2041): a class booked by a member, staff, an app or an AI; joining a
   waitlist and being moved off it; a drop-in paid for online, before any money moves; a one to one;
   a plan started or changed to; a pass bought or given. A class counts the age on its own day, in
   its own time zone. A plan or pass counts the age of the person who will hold it, never who pays,
   today.
5. **No date held.** The member is asked once, in place, and carries on. Staff see "No date of birth"
   and add it there.
6. **Book anyway.** A person on the staff is told ("Zoe is 15. Barbell Basics is for 16 and over.")
   and may let that one person past, with a reason or none. It is kept on the booking and in the
   audit log. Never an AI's.
7. **Settings → Ages and families**: the youngest who may join (any, to begin with), and the age
   under which a parent or guardian signs first (18 to begin with, or 16).

## Acceptance criteria

- A 15 year old is refused a class for 16 and over on the web, in the app, on the waitlist and by an
  AI, and told the age. Staff can book them anyway, after a warning, and the booking says so.
- Someone who turns 16 the day before the class can book it a month ahead.
- A plan for ages 6 to 12 cannot be started for a 13 year old, and their parent sees the plans that
  fit.
- A date of birth is in no staff list, export, report, search or AI answer, and is erased with the
  person.
- A business with no ages set never asks for a date of birth.
- Under the signing age, a parent or guardian agrees before the child finishes joining; over it, a
  linked child agrees for themselves.

## Not here

An adult who must stay with a young child (piece 27), a parent adding a child (piece 23), what
happens at a birthday (piece 23), and ages by location (piece 28).

## Status

- **Step 1** — built — PR pending — migration 2240, ADRs 2040 and 2041.
