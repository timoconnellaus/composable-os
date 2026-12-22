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
