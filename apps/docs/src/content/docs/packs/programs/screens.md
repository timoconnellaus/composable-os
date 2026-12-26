---
title: "Programs: screens"
sidebar:
  label: "Screens"
  order: 4
editUrl: false
---

Screens a shipped pack declares are built into the admin and shown to whoever could call every tool in `opens`. A screen suggests the place of the menu it goes in by a key packs share, and a record screen names the tab of the record page it is a section of. Blocks are the pack's screens for client apps, copied with `cos add`.

## Staff screens

| Screen | Label | Block | Suggested place | Opens | On a record |
| --- | --- | --- | --- | --- | --- |
| `bank` | Exercise bank | [programs-bank](/reference/blocks/programs-bank/) (`ExerciseBank`) | `programs`, 10 |  writes `programs.exercise` |   |
| `builder` | Programs | [programs-builder](/reference/blocks/programs-builder/) (`ProgramWorkspace`) | `programs`, 5 |  writes `programs.program` |   |
| `plan` | Plan | [programs-builder](/reference/blocks/programs-builder/) (`ClassPlan`) | `programs`, 6 | [classQueue](/packs/programs/tools/#classqueue), [classNext](/packs/programs/tools/#classnext), [classUnqueue](/packs/programs/tools/#classunqueue) |   |
| `library` | Library | [programs-builder](/reference/blocks/programs-builder/) (`LibraryScreen`) | `programs`, 7 |  writes `programs.libraryitem` |   |
| `clients` | Clients | [programs-builder](/reference/blocks/programs-builder/) (`ClientsScreen`) | `programs`, 8 | [clients](/packs/programs/tools/#clients), [clientProgram](/packs/programs/tools/#clientprogram), [clientRefresh](/packs/programs/tools/#clientrefresh), [clientUndo](/packs/programs/tools/#clientundo), [clientDid](/packs/programs/tools/#clientdid) writes `programs.client` |   |
| `online` | Online | [programs-builder](/reference/blocks/programs-builder/) (`OnlineScreen`) | `programs`, 9 | [onlineList](/packs/programs/tools/#onlinelist), [onlineStartWaiting](/packs/programs/tools/#onlinestartwaiting), [keyDateSet](/packs/programs/tools/#keydateset) writes `programs.program` |   |
| `updates` | Weekly updates | [programs-updates](/reference/blocks/programs-updates/) (`UpdatesScreen`) | `programs`, 9 | [updates](/packs/programs/tools/#updates), [updateReply](/packs/programs/tools/#updatereply), [updateExcuse](/packs/programs/tools/#updateexcuse), [updateMessage](/packs/programs/tools/#updatemessage), [updateSetUps](/packs/programs/tools/#updatesetups), [updateSave](/packs/programs/tools/#updatesave) |   |
| `updatesToday` | Weekly updates | [programs-updates](/reference/blocks/programs-updates/) (`UpdatesToday`) |   | [updates](/packs/programs/tools/#updates) |   |
| `client` | Programs | [programs-coach-client](/reference/blocks/programs-coach-client/) (`CoachClient`) |   | [logAdd](/packs/programs/tools/#logadd), [logRemove](/packs/programs/tools/#logremove), [sessionComplete](/packs/programs/tools/#sessioncomplete) | `person`, tab `training` |

## Blocks

Each drawn with dummy data.

### programs-bank

Web. The exercise bank (stage 41; its view stage 96, BankView from the design): browse, search and filter the gym's exercises, open one to read it, add one, and edit one with its easier and harder versions. [The block](/reference/blocks/programs-bank/).

<img class="cos-screen" src="/screens/programs-bank.png" alt="programs-bank, drawn with dummy data" width="1280" height="1709" loading="lazy" decoding="async" />

### programs-builder

Web. The program builder (stage 96 step 11, redrawn as the sheet 2026-12-12; a class program's is the class builder, class-builder.tsx, stage 93 step 21): the designed screens over one program's working copy. [The block](/reference/blocks/programs-builder/).

<img class="cos-screen" src="/screens/programs-builder.png" alt="programs-builder, drawn with dummy data" width="1280" height="1340" loading="lazy" decoding="async" />

### programs-class-today

Web. A class type's session for a day (stage 41): its plan with every level, for a member to choose the level they take and log their numbers, or for a coach running the class. [The block](/reference/blocks/programs-class-today/).

<img class="cos-screen" src="/screens/programs-class-today.png" alt="programs-class-today, drawn with dummy data" width="880" height="1230" loading="lazy" decoding="async" />

### programs-coach-client

Web. The coach's view of one client (stage 41): their sessions, newest first, each opened to see what was logged and to log on their behalf, and their progress. [The block](/reference/blocks/programs-coach-client/).

<img class="cos-screen" src="/screens/programs-coach-client.png" alt="programs-coach-client, drawn with dummy data" width="880" height="879" loading="lazy" decoding="async" />

### programs-history

Web. A person's past sessions (stage 41): newest first, each with its date, its name and how many of its sets were logged; one opened shows it set by set, read-only, with the target beside what was done, and a logged set can be corrected. [The block](/reference/blocks/programs-history/).

<img class="cos-screen" src="/screens/programs-history.png" alt="programs-history, drawn with dummy data" width="880" height="1327" loading="lazy" decoding="async" />

### programs-native-class-today

Native. A class type's sessions for a day, for the mobile app (stage 41): pick the class, open its session to choose the level taken and log (`onOpen`, the app's navigation, to the session screen). [The block](/reference/blocks/programs-native-class-today/).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-class-today.png" alt="programs-native-class-today, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### programs-native-coach-client

Native. The coach's view of one client, for the staff app (stage 41): their sessions, newest first; pressing one opens it to log on their behalf (`onOpen`, to the session screen with `personId`). [The block](/reference/blocks/programs-native-coach-client/).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-coach-client.png" alt="programs-native-coach-client, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### programs-native-history

Native. A person's past sessions, for the mobile app (stage 41; its look stage 96 step 10): newest first by month, each with its day, its name and how many of its sets were logged; pressing one shows it set by set, and pressing a logged set corrects or removes it. [The block](/reference/blocks/programs-native-history/).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-history.png" alt="programs-native-history, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### programs-native-own

Native. A member's own workouts, from the draft on the phone to the views (stage 143). [The block](/reference/blocks/programs-native-own/).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-own.png" alt="programs-native-own, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### programs-native-parts

Native. The parts of a member's progress photos in the app: a row of photos and one photo's tile. [The block](/reference/blocks/programs-native-parts/).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-parts.png" alt="programs-native-parts, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### programs-native-progress

Native. A person's progress, for the mobile app (stage 41; its look stage 96 step 10): sessions done of those planned, this week's, and per exercise the best the host worked out; pressing an exercise shows its trend and each day's heaviest set. [The block](/reference/blocks/programs-native-progress/).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-progress.png" alt="programs-native-progress, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### programs-native-session

Native. One session to do, for the mobile app (stage 41; its look stage 96 step 10): the session's blocks and exercises; an exercise's sets, ticked one tap each with the numbers shown (the suggestion), a done set changed on its own screen; the rest after a set; a timed set's clock; finishing, which says what was not ticked; and the session done. [The block](/reference/blocks/programs-native-session/).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-session.png" alt="programs-native-session, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### programs-native-today

Native. A member's training, for the mobile app (stage 41; its look stage 96 step 10): today's session said large (pressing it opens it, the app's navigation, `onOpen`), the rest of today's, the sessions still to come this week, and the way to their history and progress. [The block](/reference/blocks/programs-native-today/).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-today.png" alt="programs-native-today, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### programs-native-training

Native. The Training tab of a gym's phone app (agreed mock-ups: .kim/mockups/gym/members-app-two-themes/the-members-app.html, and for their own workouts .kim/mockups/gym/own-workouts/mock.html): today's session first, and the session, the member's history and their progress opened from it, each over the whole phone; and the member's own workouts (stage 143): started, set up for a day, kept to do again, with a weekly goal. [The block](/reference/blocks/programs-native-training/).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-training.png" alt="programs-native-training, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### programs-native-updates

Native. A client's updates, opened from Training: answering one a question at a time, reading one that was sent with the coach's reply, and the list of them. [The block](/reference/blocks/programs-native-updates/).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-updates.png" alt="programs-native-updates, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### programs-parts

Web. The parts the programs screens share: the program document's rows and set grid, the exercise picker, the phases and weeks strip, exercise levels, and progress and history rows. [The block](/reference/blocks/programs-parts/).

<img class="cos-screen" src="/screens/programs-parts.png" alt="programs-parts, drawn with dummy data" width="1024" height="355" loading="lazy" decoding="async" />

### programs-progress

Web. History and progress (stage 41): per exercise, a person's sets over time and their bests; per program, sessions done against planned. [The block](/reference/blocks/programs-progress/).

<img class="cos-screen" src="/screens/programs-progress.png" alt="programs-progress, drawn with dummy data" width="820" height="1256" loading="lazy" decoding="async" />

### programs-screen-class

Web. A class's program on a wall screen (stage 83 step 5): today's class types to pick from, then the chosen one's session a page at a time (the warm-up, then each block), to coach from across the room. [The block](/reference/blocks/programs-screen-class/).

<img class="cos-screen" src="/screens/programs-screen-class.png" alt="programs-screen-class, drawn with dummy data" width="1248" height="723" loading="lazy" decoding="async" />

### programs-session

Web. One session to do (stage 41): the workout logger, built on the web base layer. [The block](/reference/blocks/programs-session/).

<img class="cos-screen" src="/screens/programs-session.png" alt="programs-session, drawn with dummy data" width="820" height="1568" loading="lazy" decoding="async" />

### programs-today

Web. A member's day (stage 41): their own sessions on a date, each opened to do it. [The block](/reference/blocks/programs-today/).

<img class="cos-screen" src="/screens/programs-today.png" alt="programs-today, drawn with dummy data" width="880" height="1708" loading="lazy" decoding="async" />

### programs-updates

Web. What a coach asks and when (stage 176): their clients, and the plans everyone on is asked, each with its day; and one opened to change its questions, how often it is due and by what time, or to stop it. [The block](/reference/blocks/programs-updates/).

<img class="cos-screen" src="/screens/programs-updates.png" alt="programs-updates, drawn with dummy data" width="1024" height="524" loading="lazy" decoding="async" />
