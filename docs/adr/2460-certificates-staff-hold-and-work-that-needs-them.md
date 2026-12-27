# ADR 2460: Certificates staff hold, and work that needs them

Status: accepted, 2026-12-25 (stage 186). Builds on ADRs
[0621](0621-the-staffed-behaviour-and-the-time-claim.md), [0622](0622-warnings-in-a-writes-answer.md)
and [0834](0834-record-files.md). Amends 0622 (a warning that can refuse),
[0623](0623-offers-and-takes-the-race-and-the-cut-off.md) (who may take a shift) and
[0624](0624-the-rosters-notices-uncovered-shifts-and-leaving.md) (two notices).

## Context

A gym must not put somebody with children whose working with children check has run out, and wants to
know two months ahead that a first aid certificate is ending. A qualification (ADR 0622) says somebody
may do a kind of work. It has no end date, no evidence and nobody who checked it. The papers are
private: a member may know that a coach has first aid, never when it ends or its number.

## Decision

1. **The records are the host's**, in core tables in no `rec_*` view: `core_certificate` (the business's
   list), `core_certificate_need` (who needs each) and `core_staff_certificate` (what a person holds).
   They are read and written only through the tool-only `staffing.certificates.*` operations, which a
   shipped pack's tools call. Rostering's do.
2. **A need is a role or a kind of work**: a class type, a duty, or a staff role. "Every coach on a
   children's class needs a working with children check" is a need on that class type. A certificate that
   is not `needed` is listed and never stops anyone.
3. **A certificate counts once somebody else has checked it.** One that whoever rosters enters for
   another person is checked by them. One a person enters for themselves waits, except an admin's own: in
   a business of one there is nobody else. Once checked, its holder can't change or delete it; they add
   the new one beside it, so there is no gap while it waits.
4. **It has to cover the whole shift**, by the shift's local dates, first and last day included.
5. **What a missing one does is a setting of the pack that rosters** (`staffing.settings.certificateRule`).
   `warn` answers a `certificate` warning (ADR 0622) and the write goes on. `block` refuses it
   (`rule: "certificate"`) on every path that puts somebody on a shift. Two writes are let through in
   `block`: one to a shift that has ended, and one that leaves the same person on a shift they already
   lacked the certificate for, so a class can still be renamed or moved while a stand-in is found.
6. **Taking an offered shift needs the certificates in either mode.** Nobody reads a warning on a take.
7. **A series' own generation never fails.** Under `block` it makes the date with nobody on it and tells
   whoever rosters.
8. **Who is told why.** Whoever rosters, and the person: which certificate, and that it is missing or
   when it ran out. Other staff: "can't be put on this class. Ask whoever rosters." A customer
   choosing a time: the time is not free, as any other. **Which one and when is a person's to read at
   the screen**: an assistant, an MCP client or an automation acting for whoever rosters is told only
   "Mei lacks a certificate this needs", in a check, the roster, the list of people, a write's answer
   and its refusal. The audit log's row for a refusal holds no more than other staff are told.
9. **Free times leave out somebody without a certificate only under `block`.**
10. **Work already given is listed, not taken away.** `staffing.certificates.team` answers each person's
    standing and the shifts in the next four weeks that need a stand-in.
11. **Reminders** go once at each of two numbers of days before the end (`certificateRemindFirst`,
    `certificateRemindLast`: 60 and 14), from 07:00 in the business's time zone, unless a later one is
    held and checked. The person gets one; each person who rosters where they work gets one notice listing
    everybody. While the later one waits to be checked, the person gets none and whoever rosters is told
    that it waits: on the first day it does, and at each reminder.
12. **The file is a record file** (ADR 0834) of the object type `staffCertificate`. `file.serve` answers
    its holder and whoever rosters, writes each opening to the audit log, and refuses everybody else.
13. **A person acts, never the assistant**: every write is `humanOnly` or waits for a person.

`staffing.certificates.start` adds names from a list that the business does not ask for yet, none of them
needed. A product's set-up calls it.

## Consequences

Nothing changes for a business that marks nothing as needed. The migration only adds tables.

Giving a coach's profile to another account does not check the certificates of the classes it brings.
Those classes are listed for a stand-in. `staffing.plan`'s check does not report certificates either.

Nothing asks a government register whether a number is real. "Checked by" is a person's word.

## Considered

- **An end date on a qualification.** A qualification is for one kind of work and held by whoever may do
  it. First aid is one paper behind many kinds of work, with a file, a number and a check.
- **A pack's own object.** Its records would be in a `rec_*` view, in search, in exports and open to
  every reader of records. The rule has to sit in the shift's write, which is the host's.
- **Taking people off their classes when one runs out.** A class with nobody on it is worse than a class
  whose coach renews on Monday. A person decides.
