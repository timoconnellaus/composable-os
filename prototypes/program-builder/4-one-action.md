# Every total can be edited

**The idea.** The whole program is one sheet: a row for each exercise, a column for each week, and totals along both edges (a column for all weeks, a column for each phase, a row for every exercise). Where you make a change is how far it goes. Press + on the "5–8" total and weeks 5 to 8 go up; type `rest 2:00` on "Every exercise" and every rest changes. The sheet shows the result while you type. Every change is also a chip along the bottom, and any one can be taken out without losing the later ones.

**Ideas weighed.** (1) Type a sentence for each change: about 30 presses, and you must know the words. (2) Select, then a toolbar: two actions. (3) A dial that sets the reach first: you forget where it is set. (4) Every edit spreads to all weeks: surprising, and exceptions take a second action. (5) Edit one week, then "do the same to the rest?": two actions. (6) A program made of formulas: the first exception breaks it. (7) Draw the load curve: only good for weight. (8) **One sheet where every total can be edited.** Built.

**Measured** (Playwright, Chromium, 1440x900, real clicks and keys; `src/measure.mjs`)
- 24 kinds of whole-program change: 24 of 24 took one action, and 24 of 24 came back exactly with one key (Z).
- 12 of the 24 are one click or one drag. The middle one is 2 presses, the longest 29 (typing a warm-up).
- A mistake found five changes later: click the cell, press X. That is a click and a key, not one key, unless the cell is already selected.
- 130 mixed changes undone and redone, each step checked. 150 kinds of edit checked for undo and redo.
- New 12-week, three-day program (15 exercises, three lighter weeks): 387 keys, 7 clicks, 15 changes. Class session with a warm-up and a 12-minute AMRAP: 133 keys, 3 clicks.
- 15 of 15 exercises, all 12 weeks, on screen without scrolling. In the class program, 17 of 17 rows.
- **A coach's time, worked out and not observed:** 0.28 s a key, 1.2 s a click, 1.35 s to decide, 1.35 s to read the result, 0.4 s for each move between mouse and keys. Middle change about 4 s, longest about 13 s, new program about 3 minutes. Each change has two decisions (where, what) and one line of 5 to 10 words to read.

**Gives up.** Looks: it is dense and small. A superset holds for every week. Day and block names are the same in every week. No notes on a single level, no saved warm-ups, no week names. In a warm-up, words always come before exercises. + always adds 2.5 kg, so a 16 kg dumbbell becomes 18.5. New programs can't be deleted. On a phone it works by tapping, but shows about one week at a time, and there is no dragging.

**Worth keeping.** Totals you can edit. Taking one old change out and keeping the later ones. The live preview in the sheet before Enter.

**How to use it**
1. Click a cell, a phase, "All weeks" or "Every exercise"; use − and +, or the boxes at the top.
2. Or start typing: `+2.5`, `5x5`, `80%`, `pull-up to chin-up`. The box lists examples; "Keys and words" lists the rest.
3. Drag a name to move it; drop it on another to superset. Drag a phase's edge to change its length.
4. Z undoes, ⇧Z redoes, X undoes the last change to what's selected, × on a chip takes that change out.
5. "Details" has each set, notes, levels and timed blocks.
