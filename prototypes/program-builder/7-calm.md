# 7, the calm builder

**Stopped.** The look was too bare for a coach's work, so `8-cards.html` takes over, starting from one
exercise card. The working parts here (undo, changing other weeks, search, dragging, saving) are to be
reused there.

A fresh start on the look and the interaction. Look 1 was built: `7-calm.html`, from `calm-src/`
(`node build.mjs`). `7-calm-interim.html` is the earlier copy that was tried.

## What goes from the first screen of 6

Looked at at 1440 x 900 and 390 x 844, as a coach opening it for the first time. On a phone, about
a third of the screen is bars before the day starts. None of this is needed in the first minute:

- The Week and All weeks switch.
- Redo, Changes, Start again and Saved.
- The strip of twelve weeks with its coloured phases and small bar charts. The week's name and two
  arrows are enough.
- The phase menu, Whole week and the week's own menu.
- The Change bar (This week, Base 1–4, Every week, Other). The question comes after an edit.
- A drag handle on every day, heading and exercise, and a menu on every day.
- Set counts for the week and for each day.
- Each day's focus, which says its name again ("Squat day, Squat strength").
- The headings Strength and Accessories, and the letters B1 and B2. A line beside two exercises
  shows they are done together.
- Percent, RPE, tempo, rest and notes. They show when the exercise is open.
- The full warm-up. One line is enough until it is open.
- The box around each day, and the rules between exercises.
- Bold on everything. When it is all bold, nothing stands out.

## The three looks

In `calm-looks/`, the same week 6 in each. Add `?open` to the address for one exercise open.
Pictures are in `calm-looks/shots/`. The colours are the gym's own navy and lime; the typeface is
the staff app's Inter.

1. **Columns.** The three days side by side, straight on the page with no boxes. The open exercise
   is the only raised thing on the screen: three large numbers, minus and plus, and one menu.
2. **One day.** The week and its days on a navy side; one day at a time in large type beside it.
   The open exercise shows a row for each set.
3. **Across.** Each day is a band and its exercises run left to right, the sets and reps largest.

## The pick: 1, columns

- It shows the whole week and is still quiet. In 2 the coach can't see Bench day while changing
  Squat day, and moving something between days is hidden.
- What has been clicked is unmistakable, because nothing else has a surface.
- It becomes a phone screen without a new layout.

Against it: it is the plainest of the three, and at rest the numbers are a little pale beside the
names. On a phone the third day is a long way down.

2 is the most striking, but a navy side next to the staff app's own navy menu would be two menus.
Its rows for each set are the clearest way to give sets different numbers. 3 also shows the whole
week, but it reads numbers first and names last, is boxes inside boxes, and cuts exercises off on a
phone.

Built from 1, it would borrow two things from 2: a row for each set, only when the sets differ, and
the days along the top on a phone.
