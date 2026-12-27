# A 12-week program in 60 seconds

**The idea.** The page is never empty. New program opens with all 12 weeks already written in grey. The coach goes down the lines once: Enter keeps a line, two or three letters change it, → offers another exercise like it, ⌫ drops it. Each line settled writes all 12 weeks, with its climb and its lighter week. Change a day's first lift and the grey lines under it change to suit.

Twelve weeks is about 190 boxes and 16 exercises. In 60 seconds there is time for about 45 decisions, so only the exercises can be decided one by one. Eight ideas were weighed (`src/ideas.txt`); a faster grid came to about 4 minutes and one line of typing per exercise to about 110 seconds.

**Measured.** Real key presses in Chromium, slowed to 0.25 s a key and 1.35 s a decision. Three days, 12 weeks.

| Program | Time | Presses | Decisions |
|---|---|---|---|
| Keep every suggestion | 0:01 | 1 | 1 |
| 3 lines typed, rest kept | 0:31 | 40 | 16 |
| All 16 exercises typed | 0:49 | 107 | 17 |
| All 16 typed, 6 with sets and weights | **1:03, a miss** | 159 | 17 |

These are a script's times, not a coach's. A coach reads about 16 exercise names. At 2.5 s a decision, the second row takes about 50 s and the third about 70 s, over the target. No coach has tried it. The first go will be slower.

All 15 exercises and all 12 weeks fit on 1440x900 without scrolling. 75 kinds of change were each undone and redone exactly, then 120 in a row (it keeps 400). No console errors.

**What it gives up**
- The suggestions come from one small made-up table. Real ones need the coach's past programs, and poor ones lose the time saved.
- Keeping every line in one press makes it easy to send out a program nobody read.
- An exercise written in % loses its kg when swapped until a best lift is entered. The % stays.
- If one week uses another exercise, its box shows that exercise's name and hides the weight; the panel shows it.
- Sets that differ within a week are cut short in the sheet; the panel shows them in full.
- On a phone, exercise names stay put, weeks scroll sideways and the panel opens from the bottom. Fine for changes, slow for writing.

**Worth keeping**
1. Grey suggestions, settled line by line.
2. One line per exercise with every week across. Bold means it differs from the week before.
3. Pick anything (a box, a line, weeks, a phase), then type `+2.5` or use the boxes on the right. Both do the same job.

**How to use it**
1. Press New program. Enter keeps a line, letters change it, Shift+Enter keeps the rest.
2. Click or drag over boxes, then type `5x5`, `+2.5`, `rpe 8`, or use the panel.
3. Click an exercise, day, week or phase to move, copy or remove it. Shift-click two exercises, then Superset.
4. ⌘Z undoes and ⇧⌘Z redoes. Keys lists the rest.
5. The menu at the top left opens the class program. Start again puts everything back.
