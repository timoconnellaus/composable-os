# Program builder: what the page must do

**Status: design locked, 13 Dec 2026.**

## Decided
- **Scope this round:** class programs only. Two screens a tap apart, each calm on its own: the session, and the whole program. Publishing, versions, assigning, starting a program, the bank and history live elsewhere.
- **Feel:** Hevy-like (dark, cards, one accent), extended with what we need. Subtle, not literal: the UI shows what things are, with no words explaining them. Extras like people counts come later.
- **Getting around:** the phase strip across the top, then the week's sessions as numbered pills with their names. "A · The builder so far" carries every decision.
- **Phases are the gym's labels** (like Trello): one list for the gym, each a name, a colour and optionally what it's for. They're picked on the strip, look the same in every program, and editing one changes it everywhere. Deleting one in use asks which phase replaces it. A new gym starts with Base, Build, Peak, Deload and Test.
- **Repeats look looped:** a phase's first week is solid and its repeats are striped with ↻. A striped week can be made different, which splits it off as a copy.
- **Editing the weeks, as drawn in "The weeks":** "+" at the end adds a week, and "+" between phases inserts one. The phase menu has rename, colour, number of weeks, make a week different, duplicate after and delete. Drag a phase by its name to move it. Every change can be undone.
- **Reordering, in a reorder view (⇅):** everything folds to one line. Drag blocks by their letter, and exercises within or across blocks. Letters renumber. Dropping below every block makes a new block, and an empty block is removed. In a repeating phase, a reorder applies to every week of it.
  - Dragging over a session pill or week holds for 0.7 s with a filling bar, then opens it to drop there. Dropping outside goes back. The drag shows a small chip.
- **Progressions:**
  - Always the whole progression. Level bars under the name mark it: solid for a library one (with a faint blue tint and a link icon, folded at first), outlined for a program's own.
  - Hover stretches the bars, and they stay stretched while open. No caret.
  - Editing a library exercise offers: change it in the library, or make a copy. "Save to library" promotes a program's own.
- **Exercise card:** a summary (4 × 8, 5 · 4 · 3 · 2, 0:20, 8–12, max, each side, tempo) that opens to edit. **No weights in class programs**; % of best or RPE are optional (per set, as 5@70% · 3@78%).
- **Editing an open card:**
  - A set table. Tap the column's name to pick what's counted: reps, time or distance. "8–12" and "max" are typed straight in.
  - A "+" at the end of the header row adds a column: % of best, RPE or tempo.
  - Changing set 1 changes the sets below that matched it; a set made different keeps its value.
  - Rest is set from the clock under the name, with − / +.
  - Two notes: one members see (eye), one for coaches only (lock).
  - In a rounds block a card shows one amount; "Change by round" in ⋯ splits it into R1, R2, R3.
  - ⋯ also has each side, make a progression, replace exercise, duplicate and remove.
- **Sessions:**
  - "+" adds a session to every week of the program; its pill takes a name straight away, then + Block or "Copy a session". Deleting removes it from every week, with Undo.
  - Right-click or long-press a pill: rename, duplicate, copy to another week, delete.
  - Dragging a pill reorders the sessions and renumbers them, so session 2 is always the second pill.
  - The warm-up is its own card above A, with no letter, folded at first. It can be a saved warm-up reused across sessions (link icon).
- **The whole program screen** (the grid button next to ⋯): phases across, sessions down, each cell lists its blocks and exercises; repeats are thin striped columns. Tap a cell to open that session. Tap a session's pill to see that session's exercises across the weeks, to check it builds through the phases.
- **Empty states**, with no words explaining what to do:
  - A new program opens straight in the builder: the name focused, one Base week, session 1, then + Block or "Copy a program". No separate setup steps; the class type is set when it's scheduled.
  - An empty session offers + Block or "Copy a session". A new block opens the exercise search at once.
  - A search with no match offers "Create", which adds the exercise to the bank by name; video and cues come later.
  - Empty cells in the whole program show a dashed "+".
- **Saving and undo:**
  - The working copy saves as you go ("✓ Saved" by the title; "Not saved · Retry" if it fails).
  - A live program's changes wait for Publish: a blue dot by the title and a count on Publish. Publish lists what changed, with Publish and Discard, and makes a version. Versions are in ⋯.
  - One undo for the whole page (cards, blocks, sessions, weeks, phases), ⌘Z / ⇧⌘Z, its tooltip naming the change.
- **On a phone:** everything a computer can do. The strip and pills scroll sideways. + Block is a sheet with each kind's explanation under it (no hover). Long-press starts reordering (⇅ is also in ⋯). The whole program is a list of weeks, repeats folded into one striped row, a session's number opens it. A bottom bar shows changes and Publish.
- **Adding:** type-ahead where the new card goes, with the full picker one tap away. A new card starts with that exercise's last-used sets.
- **Blocks:**
  - Exercises done together show a blue rail line.
  - In a rounds block, cards show what's done each round; a block of one exercise shows sets.
  - Kinds in + Block, each with a tooltip: Rounds, Every minute (EMOM, or every 2/3), AMRAP, Intervals (work/rest, e.g. Tabata), For time (optional cap), Practice, Ladder, Death by.
- **Scheduling (to write up once the design is locked):** sessions numbered 1, 2, 3 with optional names, no weekdays. Each weekly class runs one session number. A class type has a queue of programs, each from a start week. No two programs on one class type in the same week. Blocks keep letters.

## Design locked
Every step is decided. Next: a short brief and a clean-room design round, then the ADR and spec amendment.