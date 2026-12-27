---
name: import-programs
description: Load a gym's or coach's training programs onto its Composable OS host as data, through the host's operations over MCP - read the coach's documents, make sure the exercise bank and class types have what they name, save each program with x.programs.programSave under a key (a dry run first, then for real), read it back with x.programs.programGet and check it against the document, re-run safely, then have a person publish and assign. Use when asked to move a gym's programming, workouts or a coach's program documents onto the host.
---

# Load programs

Describes extension contract version 1.

## When to use it

A gym's programming lives in documents (a coach's Word or Google documents, spreadsheets, PDFs,
another app's export) and should be on its host as Programs pack records. Programs are data: the
product has no text form of a program, and no import command. You, an agent outside the product,
read the documents and save each program through the Programs pack's operations, connected to the
host over MCP as the staff member who asked you (ADR 0448, amended 2026-12-09). Coaches then edit
the programs in the builder.

## What you call

Connect to the host's MCP server (`docs/mcp.md`), signed in as yourself. Find each operation and
its input schema with `describe_operations` and call it with `call_operation`:

- `x.programs.programSave`: makes or changes a program from data (dry run, key, problems).
- `x.programs.programGet`: reads a program back as the same data, with its exercises' names.
- `record.list` and `record.create` on `programs.exercise` (the exercise bank) and
  `bookings.classtype` (class types: Programs requires Bookings, ADR 0980).
- `record.publish` and `x.programs.assign`, only as step 7 says.

## The steps

1. **Check the host** has the Programs pack (with Bookings, which it requires) and that you are
   staff. `describe_operations` lists `x.programs.programSave` when it does.
2. **Read every document in full** and list the programs in it. For each, note everything it says:
   title; whether it is a class program (run in a class type's classes), a client's or a course's;
   guidance for coaches; weeks; each session's name, its day of the week (Monday 1 to Sunday 7),
   focus and warm-up (its words, and exercises with numbers); blocks (A, B, …) with their rounds,
   as a number and as written ("About 3-5 rounds"); items with their labels exactly as written
   (A1, B3, B4: numbers may skip); for each item the exercises for everyone, its levels (1 to 12,
   which may skip), or both; for each exercise its sets (reps or a range, seconds, holds, load,
   tempo such as `32X1`, rest) and the coach's words beside the numbers; and every note, with who
   it is for.
3. **The exercise bank.** List it (`record.list` on `programs.exercise`, every page). For each
   exercise the documents name, find the bank's exercise. When the bank has none, add one
   (`record.create` with its `name`, `measure`: `reps`, `weight_reps`, `time` or `hold`,
   and what else the document says), unless it is a bank exercise under another name: then use the
   bank's name, and ask the person when you are not sure. Never rename the bank's exercises to fit
   a document.
4. **Class types.** A class program runs in a class type's classes. List `bookings.classtype`;
   when the class type the document is for is missing, add it by name (its booking rules are set in
   Bookings by a person).
5. **Save each program**, one per document section, with `x.programs.programSave`, giving its
   `key` (the document's name, the same on every run) and `dryRun: true` first. Fix every problem
   it names (each with its path: an exercise the bank does not have, an item with nothing in it,
   two levels with one number) in the data or the bank, until there are none. Then save without
   `dryRun`. It is a working copy: nothing is published.
6. **Check each program** with `x.programs.programGet` against its document, session by session:
   every block's rounds, every item's label, levels and mode, every exercise and its number of
   sets, reps, seconds, load and tempo, and every note and who sees it. Tell the person what you
   could not express and how you wrote it instead.
7. **Publish and assign are a person's.** A person with the publish permission publishes each
   program (your own publish request waits for a person, ADR 0480), and a published version is
   assigned (`x.programs.assign`) to a person or a class type from a start date. Assign only when
   the person asks you to, with the start date they give.
8. **Re-run** after a document changes: saved again under its key, a program is `updated`, or
   `unchanged` when nothing changed; a `conflict` means someone edited it since (in the builder):
   it is left alone, and you tell the person rather than overwrite it.

## Writing a program as data

- **Sets:** one entry per set. An exercise in a block of 4 rounds has four sets: 4 rounds of 8
  reps is four `{"kind": "reps", "reps": 8}`. A range is `reps` and `repsMax` (8-12). A timed
  exercise is `time` with `seconds`; a static hold is `hold` (`holds` when a set is several).
- **A target as written:** when the document says more than the sets can ("20-30 sec", "12, the
  last one held for 8 sec", "45 sec easy, then 4 x 6 sec hard", "2+1"), give the
  coach's words as the exercise's `rx` and keep the sets as the nearest numbers. The gym's TV and
  the app show `rx` in place of the sets. At most 160 characters: a longer sentence is the target
  in `rx` and the rest in `note`. `programGet` returns it; send it back when you save again.
- **Rounds:** `rounds` is a number; when the document says more ("About 3-5 rounds", "EMOM 10
  min"), give that as `roundsText` too, as written. Members see it.
- **Levels:** a level is one exercise, or two to five `together` (all of them) or
  `alternatives` (written "or" or "|": the member does one). An item with an exercise everyone
  does after the level they took has both `exercises` and `levels`. A library progression's level
  is the same: `progressionWrite` takes `exercise`, or `exercises` with `mode`.
- **Notes:** a note is for coaches only unless `members: true`; only words meant for members (on
  the TV and in the app) are marked so. Guidance is for coaches. A coach's word beside an
  exercise's numbers is that exercise's `note`.
- **Nothing dropped:** what has no place (a test day, a superset written as prose, a body
  measurement) goes in a note for coaches, or is listed to the person. Never left out silently.

## The rules

- Never guess an exercise: a name the bank does not have is a problem the save names, not a near
  match. Fix it in the bank or the data.
- Never work around a refusal (an exercise not found, a field the schema does not have, an option a
  field does not offer) by changing the host or the pack. When the data cannot say what a coach
  wrote, say so to the person: that is a change to the pack, made properly.
- Past training (what members did before, set by set) has no import: say so if asked, and do not
  write sessions or sets to stand in for it.
- What you write is audited as you, and the approval policy applies to it: a change that waits
  for a person is not done until it is approved.

## The check

Every program saved again under its key reports `unchanged`, and `x.programs.programGet` of each
matches its document.
