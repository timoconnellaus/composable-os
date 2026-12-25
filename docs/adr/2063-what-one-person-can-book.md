# ADR 2063: What one person can book

Status: accepted, 2026-12-25 (stage 146).

## Context

A gym lets one member come only to Mobility for six weeks, or only while staff are in, without
changing what they pay for. A plan can't say it, because it is about one person.

## Decision

1. **One limit a Person** (`core_person_limit`): only these things, only these hours, or both, until
   a day or until staff clear it. Setting one replaces the last.
2. The things are records the installed objects say their bookings are of (`personRules.what`:
   Bookings' class types and services). A limit that lists things refuses every booking of anything
   not listed, of any object.
3. Hours are days of the week and times in the zone of what is booked. A booking is inside when it
   starts inside.
4. The person reads one sentence whatever refused them: "Talk to the desk before you book this one."
   Staff may book them anyway ([ADR 2060](2060-one-place-that-says-whether-a-person-may-book.md)).
5. Bookings they already have stay. A limit on a child does not limit the parent.
6. A merge keeps the surviving person's live limit, else the other's.

The hours a business is staffed (piece 05 of the gym app plan) can be offered as a choice here once
they exist. A rule for a whole age group is piece 04's.
