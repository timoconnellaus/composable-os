# Pick-up note: the gym phone app (updated 2026-12-22, evening)

Branch `plan/gym-phone-app`.

## Done

- Find and plan: `.kim/plans/2026-12-22-gym-phone-app-from-the-old-apps.md`. The first gym's two
  earlier apps are in private repositories; where they are is in the coordinator's own notes, not
  here.

## Under way: step 1, mock-ups only

Asked for by the owner on 2026-12-22:

- The members' app in the July look, a neutral theme and the gym's own theme side by side, as
  named looping recordings in Kim.
- Order: Today; doing a session (sets, rest timer, hold timer, session complete); then timetable
  and booking.
- Built from the shared blocks that exist, with the ones that would change marked.
- Every screen gets a wording check before the owner sees it. No explanatory text on screens.
- The shared-shell question is with the owner and unanswered: nothing is built on it.
- The gym-themed version stays local or in the gym's private repository. Only the neutral theme is
  pushed here.

## Not done from the find-and-plan job

- Apple guideline 4.3 was read through a summary, not word for word. 4.2.6 was read on Apple's page.
- Google's white-label page and Apple's roles page were not read.
- Neither old app was run. The look comes from a demo video and the two theme files.
- Whether a customer theme from host settings reaches the phone app was not checked in code.
- The January goal was not found written down; the plan leans on the launch readiness note.

## Step 1 so far (2026-12-22, 8:45 PM)

- Drawn: `.kim/mockups/gym/members-app-two-themes/the-members-app.html`, one click-through with two
  phones side by side: the Gym product theme, and a gym's own theme. In git the second phone is a
  made-up sample brand; a local file beside it that is kept out of git (`brand.local.js`) switches it
  to the first gym's theme on the owner's machines.
- It is hand-written HTML over the shared theme tokens, not drawn by the code from the blocks. The
  line under the phones names the block each screen comes from and whether it would change.
- Recordings: "Session with rest timer", "Demo video in a session", "Hold timer to session done",
  "Booking in two themes". Wording checked and written down with `kim words`.
- Found: the phone session block shows no exercise video. The member's session already carries each
  exercise's video link, and the website's session shows it as a link that opens a new tab.
- The owner said shared screens: yes. The first gym has its Apple developer account.
- The owner wants to think the online side through first: these mock-ups are for him only.

Next: his review; then the same look for my bookings, my membership and account; then the
generated mock-ups from the blocks once the look is agreed.

## The build (2026-12-23)

The owner watched the four recordings and said "Yes, build them".

- **Merged:** PR 1060 (ac75254ac). The rest and a timed set keep time through a lock, the
  background and leaving the session; a hold belongs to its exercise; finishing ends the clocks.
  No look changed.
- **Waiting on the owner** (Kim question "Gym app build: FigCraft or not for the session
  screens?"): the session and Today views on main are generated from the FigCraft file and lint
  fails when they differ (`design/tools/gen.mjs --check`); a new shared phone part must have a
  library component or be listed code-only (`design/tools/parts-links.mjs`). His decision of
  15 December takes FigCraft out of the flow, but the rules and lint still say FigCraft. My pick:
  hand-write the changed views from the shared phone parts, record the new parts as code-only,
  say why in the PR.
- **Then, in this order, one small PR each:** the shared parts (rest bar, timer dial, number
  tile, set card with steppers, demo video strip); the exercise and timed views; session done;
  the demo video (the session already carries each exercise's video link; the app passes its
  player in, as the course player does; no video or a failed one leaves the sets as they are);
  Today.
- **Today's tiles need the host:** nothing answers "sessions this week", "weeks in a row" or
  "sessions in all" today. That is a change to `x.programs.progress` or `today`, before the tiles.
- **Bookings against the mock-up:** the built screens take both themes from the tokens. Two
  wordings differ from what was approved: the button says "Book" (approved: "Book class"), and
  the membership is a line above it ("Booked with …") where the mock-up has a row. Both are
  words or layout in generated views, so they wait on the same answer.
- **A choice to confirm:** in the mock-up a hold ends itself at its target and logs the target.
  Today it runs until Stop and logs what was held, which lets a member beat the target. My pick:
  keep counting past the target, with the ring full and a buzz at the target.
- **Not drawn, for later, with my pick:** my bookings in full (pick: as built, restyled only),
  my membership (pick: as built until the membership questions in PR 994 are answered), account
  (pick: the shared account shell as built).

## Built without the FigCraft answer (2026-12-23, afternoon)

- **Today's tiles, host side: merged (PR 1063).** `x.programs.progress` returns `tally`: sessions
  this week (Monday to Sunday in the organisation's time zone), weeks in a row, sessions in all,
  for the signed-in member only. Follow-ups in issue 1064: an exact total past 2,000 logged sets,
  and a planned session done late counting in the week it was planned for.
- **Demo video, logic only (PR 1065).** `demoVideoOf` and `DemoVideoProps` in the pack's client:
  what the app's player is given, and none when there is no video, the address is not a web
  address, or the player could not load it. `SessionScreen` does not take the player yet: the
  generated exercise view has no place for it.
- **To raise with the owner:** the exercise bank's video is "a link". A YouTube or Vimeo page
  link cannot play in the app's own player, so on the phone it would never show. Pick: open such
  a link in the browser, as the web session does, and play a video file in place.
- **Not acted on:** a message saying the owner answered "stop using FigCraft" arrived inside a
  command's output, not as its own message. The rule and lint are unchanged until it is confirmed.

## The screens, hand-written (2026-12-23, evening)

The owner answered "Yes stop using figcraft" (confirmed by the relay in its own message). So:

- **ADR 1770 merged (PR 1066):** a screen is built from the mock-up the owner agreed, its view
  written by hand from the shared parts. A view still generated from a frame is held to it until
  its screen changes; the PR that changes it removes the file's `@generated` markers and its entry
  in `design/frames.json`. A new shared part is listed `codeOnly` in `design/parts-checks.json`.
  No lint check was removed. What is left to retire is listed in that PR.
- **Shared parts merged (PR 1067):** `RestBar`, `TimerDial`, `NumberTile`/`NumberTiles`,
  `SetCard`, `VideoStrip`; later `DoneMark` (PR 1069).
- **Exercise and hold merged (PR 1068):** the set in hand is a card with weight and reps and
  "Log set N"; the rest is a bar with "+15 s" and "Skip rest"; a hold gets three seconds to get
  ready, fills a dial and stops itself at its length (the owner's approved behaviour).
- **Session done merged (PR 1069).** It says "Heaviest and longest" and "up from" last time, not
  "Personal best": the session's read has only the last time, not an all-time best.
- **Demo video merged (PR 1070, a93dad1cb) and Today merged (PR 1071, ed530b698).**
- **Bookings merged (PR 1080, a6fa88c65):** Classes, a class, Bookings and a booking, by hand: one
  list view and one class view. "Book class" is the phone's own word. A booking goes through at
  the press with Undo on the list; a cancel asks on the page; the waitlist's join and leave come
  from the host's numbers (leaving uses `x.bookings.leaveWaitlist`). The line "Booked with your
  membership or pass." stays, a difference from the mock-up for the owner to see.
- **Session overview, finish list and change-a-set (PR 1082):** by hand; the rest bar shows on the
  overview; the foot is "Finish session". This also puts back the way to finish a session, which
  PR 1068 had lost.
- **What the host does not say yet** (why some things differ from the mock-up) is issue #1085.

## The app's tabs on the shared shell (2026-12-23, night)

- **Shell:** a tab opens another and Android's back goes back (PR 1086); a screen opened from a tab
  can take the whole phone (PR 1087).
- **The gym's four tabs (PR 1088, merged as 9058865b8):** Training, Classes, Bookings and Account
  (`bookings-native-member-app`, `programs-native-training`). It also fixes a booked class looking
  unbooked while bookings load, and "Save set again" not sending a refused set.
- **Agreeing before a booking: drawn, not built.** `.kim/mockups/gym/agree-before-booking/`, three
  pages, on the owner's review list. Until it is agreed and built, a class says what must be agreed
  to first, and the member agrees in Account, Agreements. When it is built: First name and Last name
  (the built step has one box), a message at each field, and the last button books the class.
- **The app's own pieces** (demo video player, buzz) are on a draft in the gym's private repository.
- **Before members can install:** the owner's yes to the agreements drawing; a platform release with
  the shell; the gym app moved onto it; a run on a real phone; a build signed under the gym's store
  accounts.
