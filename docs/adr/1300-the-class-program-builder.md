# ADR 1300: The class program builder

Status: accepted, 2026-12-13 (stage 93, decisions 46 to 58).

Amends [ADR 0448](0448-programs-the-layout-assignments-and-the-log.md) (Programs' layout and
assignments) and stage 93's decision 29 (the builder's design is the sheet). Builds on
[ADR 1290](1290-class-programs-follow-the-timetable.md) (numbered sessions). Records the owner's
decisions 46 to 58 of stage 93, made step by step in the interview of 2026-12-13 about the program
builder. The mockups are in `.kim/mockups/class-builder-*.html`, and the interview's plan is
`.kim/plans/2026-12-13-class-program-builder.md`.

## Context

The sheet (decision 29, built in PR #902) drew a program as a flat page: a block was a letter in
the margin, an exercise was a row, and its sets were a grid of cells. Beside each level it showed
how many of the class were at it. When the owner used it on Ghetto's two live programs, it was too
busy to read at a glance. A clean-room design came back busy too.

The owner then designed the builder one step at a time. He wanted it to feel like Hevy: dark,
cards, one accent colour. It is extended where a gym's class programs need more than a workout
log. One rule held throughout: show what something is through the interface, not with words
explaining it. Extras such as how many people are at a level come later.

## Decision

The builder for class programs is two screens a tap apart: the session, and the whole program.
Publishing, assigning, the exercise bank and a person's history live elsewhere.

1. **Getting around (46).** A strip of the program's phases runs across the top, one tile per
   week. Under it are the week's sessions, as numbered pills with their names (ADR 1290).
2. **Phases are the gym's labels (47),** like Trello's labels. The gym has one list of phases,
   each with a name, a colour and optionally what it is for. A phase is picked on the strip and
   looks the same in every program. Editing one changes it everywhere it is used. Deleting one
   that is in use asks which phase replaces it. A new gym starts with Base, Build, Peak, Deload
   and Test.
3. **Repeats look looped (48).** A phase's first week is solid, and its repeated weeks are striped
   with ↻. A striped week can be made different, which splits it off as its own copy.
4. **Editing the weeks (49).**
   - "+" at the end of the strip adds a week, and "+" between two phases inserts one there.
   - The phase menu has rename, colour, number of weeks, make a week different, duplicate after
     and delete. A phase is moved by dragging its name.
5. **Reordering (50)** happens in a reorder view (⇅), where everything folds to one line.
   - Blocks are dragged by their letter, and exercises within a block or across blocks. Letters
     and numbers renumber.
   - Dropping an exercise below every block makes a new block, and a block left empty is removed.
   - In a repeating phase, a reorder applies to every week of the phase.
   - Dragging over a session pill or a week tile holds for 0.7 seconds while a bar fills, then
     opens it so the item can be dropped there. Dropping outside goes back to where it started.
6. **Progressions (51).**
   - A progression always shows all its levels. Level bars under its name mark it: solid for one
     from the library, outlined for one written in the program.
   - A library progression has a faint tint, a link icon by its name, and starts folded. Tapping
     it opens it. The bars widen on hover and stay wide while it is open. It has no caret.
   - Editing a library progression's exercise offers two choices: change it in the library, or
     make a copy for this program. "Save to library" promotes a program's own progression.
   - *Amended 2026-12-28 (ADR 1270):* a level holds one to five exercises in the library too, so
     "Save to library" and the copy keep them all, with their mode, sets and notes. Levels are
     numbered from 1 when saved. What everyone does beside the levels becomes its own card after
     the progression; a block with no room for it refuses the save and says so. Before this, a
     save kept only each level's first exercise. A level's exercises read "then" (together) and
     "or" (alternatives), as on the class TV.
7. **The exercise card (52)** is a summary (4 × 8, 5 · 4 · 3 · 2, 0:20, 8–12, max, each side,
   tempo) that opens to edit.
   - *Changed by the owner, 2026-12-16:* a card is always open on its set table, and a library
     progression always shows its levels. A summary hid how to edit a card, so nothing in a
     session folds any more; the summary remains in the reorder view and the warm-up.
   - **A class program carries no weights:** what a person lifts is set when they do the session.
   - % of best and RPE are optional, per set (5@70% · 3@78%).
8. **Editing an open card (53).**
   - Sets are a table. Tapping the column's name picks what is counted: reps, time or distance.
     "8–12" and "max" are typed straight in.
   - "+" at the end of the header row adds a column: % of best, RPE or tempo.
   - Changing set 1 changes the sets below it that still matched it. A set already made
     different keeps its value.
   - Rest is set from the clock under the exercise's name.
   - A card has two notes: one members see, marked with an eye, and one for coaches only, marked
     with a lock.
   - In a rounds block a card shows one amount per round. "Change by round" in its ⋯ menu splits
     that into R1, R2, R3.
9. **Adding (54).** An exercise search opens where the new card will go, with the full picker one
   tap away. A new card starts with that exercise's last-used sets.
10. **Blocks (55).**
    - Exercises done together are joined by a blue line on the left.
    - Kinds of block: Rounds, Every minute (EMOM, or every 2 or 3 minutes), AMRAP, Intervals (work
      and rest, such as Tabata), For time (with an optional cap), Practice, Ladder and Death by.
      Each has a tooltip in "+ Block".
11. **Sessions (56).**
    - "+" adds a session to every week of the program, and deleting a session removes it from
      every week (ADR 1290: each weekly class runs one session number).
    - Dragging a pill reorders the sessions and renumbers them.
    - The warm-up is its own card above block A, with no letter, folded at first. It can be a
      saved warm-up reused across sessions.
12. **The whole program (57)** is a grid: phases across, sessions down, and each cell lists its
    blocks and exercises. Repeated weeks are thin striped columns. Tapping a cell opens the
    session. Tapping a session's pill shows that session's exercises across the weeks, so a coach
    can check that it builds through the phases.
13. **Empty, saving and the phone (58).**
    - **Empty states:** no words explain what to do.
      - A new program opens straight in the builder: the name focused, one Base week, session 1,
        then "+ Block" or "Copy a program". No separate set-up steps.
      - A search with no match offers "Create". That adds the exercise to the bank by name only;
        the rest of its details come later.
    - **Saving:** the working copy saves as you go. A live program's changes wait for Publish.
      Publish lists what changed, with Discard. One undo covers the whole page, and its tooltip
      names the change it will undo.
    - **On a phone** a coach can do everything they can on a computer.
      - "+ Block" is a sheet with each kind's explanation under its name.
      - A long-press starts reordering.
      - The whole program is a list of weeks, with repeats folded into one striped row.

    - *Changed by the owner's corrections, built 2026-12-23* (`.kim/design-rules/corrections`):
      - "Add a session" opens the Add box on the new session, as adding a block does.
      - An exercise is picked in the same Add box as everything else, not in a sheet of its own;
        Shift+Enter adds one and keeps it open.
      - A class program's sessions are named by the days its class runs (Tue, Sat), when the class
        has a weekly timetable and its sessions follow the days.
      - The program's name changes where it stands, by a double click or from its menu.
      - A row's grip, add and menu buttons always show, not only when it is pointed at.

## Consequences

- **The sheet's look gives way to this design** for class programs. Decision 29's rules (no boxes,
  flat rows, the set grid, the count of the class at each level) no longer apply to them.
  Decision 30 still stands: one editor serves a class, one person and online. Their differences
  (the header, the "where they are" column, kilograms from a one-rep max for one person) are
  redrawn on this design before those screens change.
- **The frames come first.** The kim mockups are the agreed design. Before a screen is built it
  is drawn in FigCraft from the library's components, and the owner agrees the frame
  (`design/README.md`; the owner, 2026-12-13: "FigCraft must be done"). The pictures of the
  sheet's frames stay as a record.
- **New data:**
  - the gym's phase list (name, colour and purpose, used by reference from a program's phases);
  - a block's kind and its settings (rounds, rest, minutes, cap, ladder range);
  - a card's two notes;
  - "made different" on a repeated week;
  - saved warm-ups.
  These are added to the layout schema and the pack's objects when the build step comes, with
  migrations of the layout as ADR 0448 lays down.
- **What changes for class programs:** they stop accepting kilograms, and `programSave` refuses a
  load on a class program's set. % of best and RPE stay.
- **"Create" adds to the exercise bank** through the bank's own operation, named and nothing else.
  The builder never writes the bank directly.
- **Undo** is the client's: a stack of the working copy's edits. Publish makes a version as
  today. Nothing changes in how versions are kept.

**Amended 2026-12-23** ([ADR 1830](1830-figcraft-is-retired-and-every-view-is-hand-owned.md)):
FigCraft is retired. "The frames come first" is history; a later change to these screens is agreed as
a mock-up (ADR 1770).
