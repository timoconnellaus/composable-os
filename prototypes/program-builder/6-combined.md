# The combined builder

**The idea.** A week you can read from across the room, where any exercise opens in place to be changed. Beside it, "All weeks" shows the whole program as a sheet. You choose how far a change goes first (this week, this phase, every week), and the same choice is offered again after each change.

**What came from which design**

| From | What it uses |
|---|---|
| 1. 60 seconds | Several exercises and their numbers can be typed in one go |
| 2. 5 seconds | The large week view, the strip of all weeks drawn as bars, and editing on the exercise's own line |
| 3. No buttons | Dragging an exercise, a superset or a day to move it. Every drag also has a button |
| 4. One action | One change for a whole phase or program, the all-weeks sheet, and taking out one old change while keeping the later ones |
| 5. Beats a spreadsheet | "Also weeks 2–12" and "Every week", offered after a change |

**Measured** (an AI agent in a real browser at 1440x900, on a design it hadn't made, before the last round of fixes). The seconds are worked out from the keys and clicks, as in `TEST-RESULTS.md`. No coach was timed.

| Job | Combined | Best of the five |
|---|---|---|
| Write 12 weeks × 3 days | 231 keys, 5 clicks, 114 s | 109 s |
| +2.5 kg, weeks 5 to 8 | 3 clicks, 8 s | 5 s |
| Swap an exercise in every week | 9 keys, 3 clicks, 14 s | 7 s |
| Class session | 54 keys, 9 clicks, 51 s | 43 s |
| Remove a set, a column, an exercise, a day | 7 clicks, 19 s | 22 s |
| Undo five changes, then redo them | exact | exact in four of five |
| Write a day with no shorthand | every detail, 96 s | not tested |

It is slower than the best single design at four of these jobs. Choosing which weeks to change, and seeing the week in large type, costs a click or two.

- **Reading a week.** A text-reading program read the main text of 18 weeks, drawn at the size they'd look from each distance. Laptop at 2 m: 94%. Laptop at 3 m: 63%. A 55-inch TV at 5 m: 98%. Across a room it needs the TV; a laptop is good to about 2 m.
- **One action, one key.** A 10% cut to the squat, a lighter week 8 and a swap in every week were each one change, and one key undid each exactly.
- **What fits.** 15 exercises on screen without scrolling. A closed exercise is 71 to 122 px tall. In today's builder one with four sets is about 480 px.
- **The usability findings.** 44 automatic checks pass, covering 38 of the 44 findings in `docs/research/program-builder-usability.md`, with the owner's five first. Numbers 23, 26, 42 and 43 are about giving, publishing and clients, which this demo doesn't have. Numbers 32 (menus always in view) and 44 ("Saved" is true) are built and have no check of their own.
- **Random use.** Eight runs of 200 random actions each found no broken program and no undo that went wrong.

**What the reviewer broke.** A fresh reviewer found 19 faults. Among them: the last of five days was squashed, "Start again" wiped every program, Escape threw away a note, and dragging out of a superset lost the rest time. All are fixed. 19 new checks cover most of them; the rest were checked by eye.

**Compared with the owner's corrections by hand.** `kim compare` only takes files under `.kim/`, so it couldn't run on this one.

**Gives up.** Agents tested it, not coaches. The phone layout was tested in a browser at phone size, not on a phone. Only Chromium was tried. The week view shows one week, so comparing weeks means going to "All weeks". Nothing leaves the browser it's open in.

**How to use it**
1. A 12-week program is already in it. Click an exercise and use − and +, or type over a number.
2. Choose "This week", "Every week" or "Other…" at the top right before a change, or press the offer beside Undo after it.
3. "Add exercise" or ⌘K searches the exercises. You can type `back squat 5x5 100`, or pick the name and fill in the boxes.
4. Press the program's name for the class program or a new one.
5. ⌘Z undoes and ⇧⌘Z redoes, also after a refresh. "Changes" lists every change. "Start again" puts this program back as it was, and Undo brings your work back.
