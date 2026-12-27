# Program builder usability: what goes wrong, and what to fix first

27 December 2026, issue #1405. No product code was changed. This is the list the fixes will be
taken from.

## How it was checked

The gym product ran on a laptop with the demo gym, in Chromium at 1440 x 900 and at 390 x 844,
signed in as an admin and as a coach. The jobs were: build a four-week strength program, build a
class with a warm-up, a superset and a conditioning piece, copy a week and make it heavier, swap an
exercise all the way through, undo a mistake from five steps back, reorder and move exercises, give
a program to a client and change it for them alone, and read a week through. Building a session was
also done with the keyboard only.

A fresh reviewer then repeated the faults in the running app. What didn't repeat was taken out or
corrected.

- **Seen** means it happened in the browser. **Read** means it was only read in the code.
- **How bad:** loses work, blocks a job, slows, or cosmetic.
- **Size:** small (one place), medium (a few files), large (a new part or a change to the data).
- Pictures are PNG files kept on the owner's Mac in `~/.cos/builder-catalogue/shots/`.
- File names without a folder are in `packs/programs/blocks/programs-builder/`.
- "Loading…" and the side menu are being changed in other work and are left out.

Findings 1 to 5 are the owner's own.

## The numbers

How much fits at 1440 x 900:

| Where | One exercise, 4 sets | On one screen | How sure |
| --- | --- | --- | --- |
| **Our builder** | 480 px (a set is 53 px) | **1 exercise** | measured |
| Our Reorder view | 108 px | 5 to 6 exercises | measured |
| Spreadsheet, a row for each exercise | 21 px | about 33 exercises | worked out from the row height |
| Spreadsheet, a row for each set | 84 px | about 8 in each day's column, several days across | worked out |
| TrueCoach calendar, shortened | 61 px | about 11 a day, 6 to 7 days across | measured on their picture |
| TrainHeroic calendar | 37 px | about 17 a day, 7 days across | estimate, picture from about 2020 |
| TrueCoach editor | 90 to 133 px | 7 to 8 | estimate |
| TrainHeroic editor | 300 px (a set is 29 px) | 2 to 3 | estimate, picture from about 2020 |
| Everfit week planner | 365 px | 2 a day, 3 days across | estimate |
| Everfit editor | 400 px (a set is 43 px) | 2 | estimate |
| Hevy Coach | 590 px (a set is 51 px) | 1 | estimate from a marketing picture |

In ours, the page's top takes 253 to 281 px and the first exercise starts 405 to 433 px down. Four
exercises of three sets are 2,727 px, three screens. On the phone the first set starts 617 px down
an 844 px screen, and four exercises are 3,073 px.

## The owner's five

### 1. ⌘K opens the main search
"⌘K" is printed on the Add button you are at, but the key opens the main search every time (4 of 4).
**Repeat:** open a program, press ⌘K. `cmdk-after-reload`
Blocks a job. Bug. Seen. **Cause:** the app's own ⌘K (`apps/app/src/routes/_app.tsx:565`, and
`fixed-role-shell.tsx:60`) listens on the window before the builder's (`use-add-box.ts`) and always
answers. The builder's test opens the block without the app around it, so it passes. **Size:** small,
with a test inside the app. **Fix straight away.**

### 2. A set can't be removed
There is "+ Set" and nothing to take one off. Hovering and right-clicking do nothing, and emptying
Reps, or typing 0, puts the old number back. ⌘Z straight after "+ Set" does remove it, but nothing on the
screen says so.
**Repeat:** press "+ Set", then try to remove it. `set-hover`
Blocks a job. Bug. Seen. **Cause:** `SetTable` in `class-session.tsx` has no remove, and
`client/class-builder.ts` has `addSet` with no opposite. **Size:** small. **Fix straight away.**

### 3. A column can't be removed
% of best, RPE, Tempo and Weight can be added and not taken off. Undo doesn't help: adding an empty
column isn't counted as a change, so ⌘Z took away the set added before it and left the column. An
emptied column goes only when you change session and come back.
**Repeat:** press "+" beside Reps, choose % of best, press ⌘Z. `percent-added`, `after-undo-percent`
Blocks a job. Bug. Seen. **Cause:** the added column is held in the table's own state, outside the
layout and its undo. **Size:** small. **Fix straight away.**

### 4. Undo and redo are there but hard to find or trust
Both exist and go back many steps. They are two small icons at the top right that scroll away after
about 100 px, and they aren't shown on a new program until it has a name or an exercise. The tooltip names the
change but not where it is: undoing five changes made in week 2 while looking at week 4 changed week
2 with nothing to show for it.
**Repeat:** change week 2, go to week 4, press ⌘Z. `scrolled`, `undo-tooltip`, `undo-elsewhere`,
`class-new`
Loses work. Bug and design. Seen. **Cause:** the header isn't sticky (`program-page.tsx`), and an
undo step doesn't hold its week and session. **Size:** medium. **Fix straight away:** keep the header
in view, and go to the place that changed.

### 5. It takes far too much room
One exercise fits on a laptop screen. The height goes on a 53 px row for each set, even when every
set is the same, a full-width Note and a full-width Target in words (48 px each) that are always shown
empty, a block heading with an empty Name, an Add bar after every block, and the 253 px top. The boxes
in a row are about 520 px apart. `one-exercise`, `real-session-top`
Slows. Design. Seen. **Cause:** ADR 1300 keeps every card open on its set table (owner, 16 December).
**Size:** large. **Needs a new layout.** The Reorder view already shows "3 × 8 @ 80 kg" on one line and
fits a whole session (`reorder-mode`).

## Fix straight away

Plain bugs, with nothing to decide. Most serious first.

### 6. Leaving or refreshing quickly loses the last change
Press "‹ Programs", refresh or go back within about 0.8 seconds of a change and it is gone, with no
message.
**Repeat:** change a number, press "‹ Programs" at once, open the program again.
Loses work. Seen. **Cause:** `useWorkingCopy` (`client/index.ts:2991`) waits 800 ms and drops the save
when the page closes. **Size:** small.

### 7. Two tabs overwrite each other
Tab A's saved change was lost when tab B saved a change to a different exercise. Neither tab says so.
Two coaches in one program would have the same.
**Repeat:** open a program in two tabs, change one exercise in each. `two-tabs-b`
Loses work. Seen. **Cause:** each save sends the whole program and doesn't check it is still the
version it opened. **Size:** medium.

### 8. Offline changes aren't sent when the connection returns
"Not saved · Retry" shows after a second or so. It doesn't try again by itself, and a refresh loses
the change without warning. Making another change once online does send both.
**Repeat:** go offline, change a number, go online, wait, refresh. `offline`
Loses work. Seen. **Cause:** the same hook tries once. **Size:** medium.

### 9. One number that is too big stops everything saving
Type 1200 reps, 5000 kg or 200 in % of best and the page says "Not saved · Retry" with no reason. Retry can't work, and
no later change is saved until that number is put right.
**Repeat:** type 1200 in Reps, then change something else. `too-big`
Loses work. Seen. **Cause:** the limits (999 reps, 1000 kg) are checked only on the server, and the
field doesn't show the answer. **Size:** small.

### 10. Clicking a number and typing adds to it
Click an 8 and type 5 and it becomes 85 or 58, depending on where you clicked, which is copied down to the sets below and saved.
**Repeat:** click the first set's reps, type 5, press Enter. Tab or a double-click does select it. `phone-edited`
Loses work. Seen, laptop and phone. **Cause:** `TypedCell` doesn't select its number when you click in.
**Size:** small.

### 11. Undo in a message can undo the wrong thing
Delete Session 3, change a number, then press Undo beside "Session 3 deleted". The number goes back
and the session stays deleted.
**Repeat:** as above, within the message's 8 seconds. `toast-undo`
Loses work. Seen. **Cause:** the message's button is the ordinary undo, and a later change doesn't
take the message away. **Size:** small.

### 12. Replace exercise throws away the sets
3 × 5 at 100 kg became 3 × 8 with no weight. The rest and the note go too.
**Repeat:** put weights on an exercise, then ⋯, Replace exercise. `replaced`
Loses work, though undo brings it back. Seen. **Cause:** `cardFor` (`class-session.tsx:378`) gives the
new exercise the sets it last had, or 3 × 8. **Size:** small: keep the sets, reps, rest and note.

### 13. Two things are overwritten without a word
- Copy to another week replaces a session that already has exercises in it. `copied-over`
- New warm-up replaces the warm-up already there with an empty one. `warmup-one`, `warmup-two`

**Repeat:** do either onto something filled.
Loses work, though undo brings it back. Seen. **Cause:** `copySessionInto` and the warm-up menu write
over what is there. **Size:** small: say what was replaced, with Undo.

### 14. A quick Enter puts a misspelt exercise in the bank
In Add exercise, type "weighted chi" and press Enter before the results arrive. The gym's bank now has
"weighted chi".
`fast-enter`
Loses work (it dirties the shared bank). Seen. **Cause:** Enter in
`ExerciseSearch` (`class-session.tsx`) makes a new exercise when no results are in yet. The Add box
already waits. **Size:** small.

### 15. The Add box makes an empty block out of an unknown word
Type "amrap", or any word that isn't an exercise, press Enter, and you get an empty block with that
name. "amrap" isn't an AMRAP. Add exercise, with the same word, offers a new exercise. `amrap`
Slows. Seen. **Size:** small.

### 16. Numbers are refused without saying so
The old value comes back with no message for 82.5 or "3x5" in Reps, -5 or "80,5" in Weight, "slow" or
"3-1-1" in Tempo, words in % of best, and "80kg", "8+" or "10 each". ("8-10", "max", 30X1 and 3011 are accepted.)
**Repeat:** type any of them and press Enter. `tempo`
Loses work. Seen. **Cause:** `commit()` in `TypedCell` puts the old text back. **Size:** small.

### 17. ⌘Z after typing and Tab leaves the sets uneven
Change set 1 from 8 to 6 and the sets below follow. Press Tab, then ⌘Z: set 1 says 8 again and the
others still say 6. The browser has undone its own typing in one box, and the builder's undo didn't
run. After Enter it works.
Loses work. Seen. **Cause:** `editorKey` (`client/library.ts:260`) leaves ⌘Z to whichever field you are
in. **Size:** small.

### 18. The keyboard loses its place
- From the top of the page it takes 40 Tabs to reach Add. 21 go through the menu hidden behind the
  builder. `kb-1`
- Nothing has focus after naming a program, choosing an exercise, Replace, removing the last exercise in
  a block, or Enter in a number or a note. After Enter in a number, Tab does carry on to the next one.
- After adding an exercise, the next Tab goes past its sets to Add exercise.
- After adding a column, focus stays on "+" and doesn't move into the column.

Blocks a job for someone using the keyboard. Seen. **Size:** medium.

### 19. The phone brings up the letter keyboard for numbers
Reps and Weight open the ordinary keyboard. Several targets are small: Rest and session names are 24 px
high, "Programs" 20 px, Add exercise 36 px. There is Undo but no Redo, and "Saved" isn't shown.
`phone-top`, `phone-scrolled`
Slows. Seen. **Cause:** no `inputMode` on `TypedCell`; `sheet-cell.tsx` already has it. **Size:** small.

### 20. Dropping a block on another session does nothing
Hold a block over Session 2 and Session 2 opens, as if it will take it. Drop it and it goes back, with
no message. Moving a single exercise works.
**Repeat:** ⋯, Reorder, drag a block over Session 2. `drag-block`, `drag-block2`
Blocks a job. Seen. **Cause:** `onDrop` in `program-page.tsx` returns early for a block that changed
session. **Size:** medium.

### 21. A block's kind can't be cleared
Choose AMRAP by mistake and the menu offers only other kinds. Undo is the only way back. `kinds`
Slows. Seen. **Size:** small: add "None".

### 22. Removing an exercise shows no message
Removing a block or a session shows "… removed · Undo"; removing an exercise shows nothing.
`card-removed`, `block-removed`
Slows. Seen. **Size:** small.

### 23. Give: the person isn't picked, and nothing says it worked
- Type a name so one person is left, press Enter, and Assign says "Choose a person". `assigned`
- A program made for a client still opens Give with nobody chosen. `give`
- Afterwards nothing on the screen confirms it (only a screen reader is told) or shows who has the
  program. `assigned2`
- The menu says "Give to a person" and the dialog says "Assign".
- The Clients page says "No program" for someone just given one. `client-page`

Blocks a job. Seen. **Cause** of the last: Clients reads only programs given to a client record
(`liveOf`, `client-tools.ts`), and Give records the person without one. **Size:** medium.

### 24. A refresh goes back to week 1
Refresh in week 3, session 2 and you are in week 1, session 1, with undo empty. A client's own program
has no address of its own (it stays `/s/programs/clients`), so a refresh there leaves the builder.
Slows. Seen. **Size:** small, for the week and
session in the address.

### 25. The heading repeats itself, and two sessions share a name
"Week 1 · Session 1 · Session 1" in a one-person program, where the session is named "Session 1". Duplicate leaves two sessions
called "Session 2".
Cosmetic. Seen. **Size:** small.

### 26. The first Publish happens at once
There is no question and nothing on the screen to say it worked. Only a screen reader is told. `published`
Slows. Seen. **Size:** small: say it was published.

## Needs a new layout

To be drawn for the owner first. Finding 5 leads this group.

### 27. Changing a repeating week changes the others
Choose Week 3, set reps to 3, and weeks 1 to 4 all say 3. The heading says "Week 3" and nothing warns
you as you type, though the week tiles are marked "repeat". "Make this week different" is in the week's
right-click menu and the phase's menu.
**Repeat:** in a phase with repeating weeks, change a number in week 3. `repeat-week`,
`repeat-week-edited`
Loses work. Design. Seen. **Cause:** a repeating week has no sessions of its own. **Size:** medium. See
choice 2.

### 28. You can't read a whole week at once
Whole program shows exercise names only. Pressing a session's name there does show its sets and weights
across the weeks, but one session at a time, and nothing says it can be pressed. On the phone it shows
only week and session numbers. The full view takes about three screens for each session.
`whole-program`, `phone-whole`
Blocks a job. Design. Seen. **Cause:** `whole-program.tsx`. **Size:** medium.

### 29. Making a week heavier is all by hand
There is no "+2.5 kg" or "+5%". Four exercises, three sessions and three weeks is 36 separate changes.
The harder rules (2.5%, 5%, one more rep) exist only when copying a client's whole program.
Blocks a job. Design. Seen; the rules were also read in `client/sheet.ts:236`. **Size:** medium.

### 30. There is no way to copy a week
Sessions are copied one at a time. A three-session week into three more weeks is 27 presses. "+" gives
an empty week, or a repeat when there is a phase. The way round it is a repeat, then "Make this week
different", or duplicating the whole phase. `copy-session-week`
Slows. Design. Seen. **Size:** medium.

### 31. An exercise can't be swapped all the way through
Replace changes one card. In a four-week, three-day program that is up to 12 replacements, then the sets
and weights again (12). Issue #172 has asked for changing several at once.
Blocks a job. Design. Seen. **Size:** medium.

### 32. Week and session menus are hidden
Duplicate, Copy to another week, Delete and Remove week are found only by right-clicking, or by a long
press on the phone. Rename also opens with a double-click, and the phase has a menu of its own. No button
shows any of this. `week-menu`
Blocks a job for anyone who doesn't guess. Design. Seen. **Size:** small, once drawn.

### 33. Adding or deleting a session does it in every week
Delete Session 3 in week 1 and week 2 loses it too. The message says only "Session 3 deleted". There is
no way to give an easy week fewer sessions. `session-deleted`
Loses work. Design. Seen. **Cause:** `addSession`, `removeSession`, `moveSession`, `duplicateSession`
and `renameSession` act on every week
(deleting and duplicating were seen, the rest read). **Size:** medium. See choice 3.

### 34. Reorder is a separate view, and only for a mouse or finger
You leave the normal view to move an exercise or a block. The Undo button isn't shown there (⌘Z works),
and the handles can't be used with the keyboard. A dragged exercise must be held over a session until it
opens, then dropped on a block; dropped on the session itself it goes back with no message. `reorder-mode`, `drag-over-session`
Slows. Design. Seen. **Size:** medium.

### 35. Weight has to be added to every exercise by hand
A one-person strength program starts with Reps only, so each exercise needs "+", Weight.
Slows. Design. Seen. **Size:** small.

### 36. Rest can only be stepped
It opens at 0:00 with − and + in steps of 15 seconds, so two minutes is eight presses. You can't type
it, and the box covers the Note. `rest`
Slows. Design. Seen. **Size:** small.

### 37. The Add box opens far from where the thing goes
It opens at the top of the screen and covers part of the page. On the phone, with nothing typed, it lists
dozens of whole sessions first. The up and down arrows move the place to add, but nothing says so.
`addbox-full`, `phone-add`
Slows. Design. Seen. **Size:** medium.

## Later

### 38. No superset, and a block's menu can't copy or move it
A superset is two exercises in one block, and nothing on the page uses the word. A block's menu has only
Kind and Remove. A block can be copied from the Add box or the library. `superset-plain`, `block-menu`
Slows. Design. Seen. **Size:** medium.

### 39. A level can't be taken off
Make a progression turns an exercise into levels. Levels can be added and changed, not removed or put in
another order. After you leave, the only way
back to a plain exercise is Replace exercise, which loses the levels.
`progression`
Slows. Design. Seen. **Size:** medium.

### 40. Undo is forgotten on a refresh
The stack is only in the page. Finding 24 covers losing your place. Slows. Design. Seen. **Size:** large.

### 41. A coach's start is narrower than an admin's
New program takes a coach straight to a one-person program, and they can't make a class program. It
starts at 8 weeks, so four weeks is four presses. `new-1`
Slows. Design; the permission may be meant. Seen. **Size:** small.

### 42. Two ways to give a client a program, with different results
Clients, Add program makes the client's own copy, and changing 80 to 70 there changed only theirs. Give
is another way in and doesn't say which it does. Add program also started it on the Monday
just past (`nextStart`, `clients.ts:80`).
`client-program`, `client-edited`
Slows. Design. Seen. **Size:** medium.

### 43. Adding a client who is already on file
Typing their full name and pressing Add gives "Already on file". They were listed under the name as you
typed, but that is easy to miss, and the message says to type the name again.
`add-client-typed`
Slows. Design. Seen. **Size:** small.

### 44. "Saved" can show too early
When a save finishes while a newer change is waiting, the page can say "Saved" before the newer one is
sent. Read, not seen. **Cause:** `store` in `useWorkingCopy`. **Size:** small, with finding 6.

## What can be done to each thing

A number is the finding for that gap or fault. "–" means it doesn't apply.

| | Add | Change | Remove | Reorder | Copy | Undo |
| --- | --- | --- | --- | --- | --- | --- |
| Program | yes | yes | yes, to the Trash (not pressed) | – | a client's (read) | title only, 40 |
| Phase | yes | yes | yes | yes (read) | yes | yes |
| Week | yes | 27 | yes | with its phase only | 30 | yes (read) |
| Day / session | every week, 33 | name: every week, 33 | every week, 33 | every week, 33 (read) | 13 | yes, 11 |
| Block | yes, 15 | yes, 21 | yes | within a session, 20 | from the Add box or library, 38 | yes |
| Exercise | yes, 14 | 12, 31 | yes, 22 | yes, 34 | yes | yes |
| Set | yes | yes, 10 | **2** | no | the last one, by + Set | yes, 17 |
| Column | yes, 35 | yes, 16 | **3** | no | no | **3** |
| Note | yes | yes | yes | – | with its exercise | yes |
| Rest | yes, 36 | yes, 36 | yes | – | with its exercise | yes (read) |
| Tempo | yes | yes, 16 | the value yes, the column 3 | – | with its exercise | yes (read) |
| Target in words | yes | yes | yes | – | with its exercise | yes (read) |
| Warm-up | yes | yes (read) | yes | no | with its session, 13 | yes (read) |
| Progression | yes | yes | all of it yes, one level 39 | 39 | with its exercise | yes |

## What works well

Dragging one exercise to another session, Duplicate, redo, changing a client's copy alone, and Escape in
a number all worked. A program of 12 weeks, 4 sessions a week and 8 exercises a session opened in 1.8
seconds, changed week in 0.14 and typed without delay.

## Beside the others

From public pages and pictures only; nobody signed up. We found no mention of an undo, or of a way to
add kilos or a percentage to a whole week, in any of the four. A spreadsheet does both, and swaps with
find and replace.

| | Ours | Others |
| --- | --- | --- |
| Reading | every exercise open | [TrueCoach](https://help.truecoach.co/en/articles/3047966-reduce-clutter-with-the-truncate-button) shortens each workout; [Everfit](https://help.everfit.io/en/articles/10448762-introducing-program-master-planner) hides what you don't want to see |
| Days | one session at a time | TrainHeroic, TrueCoach and Everfit put days side by side |
| Sets | added one at a time, never removed | [Everfit](https://help.everfit.io/en/articles/4620472-create-a-workout) adds several at once and removes one on hover; [TrainHeroic](https://www.trainheroic.com/create) has − and + |
| Columns | add only | Everfit adds and removes them |
| Copying | one session to one week | [TrueCoach](https://help.truecoach.co/en/articles/3047930-dragging-and-dropping-workouts), TrainHeroic and Everfit copy days or weeks and paste them many times |
| Keyboard | ⌘K is taken | [TrueCoach](https://help.truecoach.co/en/articles/3047997-quick-guide-to-truecoach-s-keyboard-shortcuts) lists its shortcuts: arrows and Enter to choose, Shift+Enter for the next |

## Choices for the owner

1. **What does an exercise look like when you aren't changing it?** One line ("Back squat, 4 × 8 @ 80
   kg") that opens in place, or a shorter version of the open table. **Pick: one line.** It changes the
   16 December decision that cards are always open.
2. **What happens when you change a repeating week?** All the repeating weeks change, or only that one.
   **Pick: all of them,** with the heading saying "Weeks 1–4" and a button beside it, "Change this week
   only".
3. **Does adding or deleting a session apply to every week?** **Pick: only this week,** with "Every week"
   offered in the same menu, so an easy week can have fewer sessions.
