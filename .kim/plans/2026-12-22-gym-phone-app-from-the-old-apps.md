# The gym phone app: what the old apps give us, and the build order

Written 2026-12-22 for the owner. A find-and-plan job: nothing was built or changed. It sits beside
the launch readiness note of 2026-12-22 (`.kim/plans/2026-12-22-gym-app-launch-readiness.md`, on
the `overnight-gym-readiness` branch), which has the dates and the must-haves; this note adds the
old apps and the "every gym publishes its own" part.

## 1. What was found

The first gym has two earlier phone apps. Both are in private repositories and stay there.

| | The July app | The November app |
| --- | --- | --- |
| Built with | Flutter 3.38, Dart, Riverpod, a local database on the phone (drift) | Expo 58, React Native 0.88, TypeScript: the same as our template |
| Size and age | About 22,000 lines, 60 commits over six days in July 2026 | About 9,500 lines, 11 pull requests, 19 to 26 November 2026 |
| Talks to | Its own Supabase project (sign-in, programs, sessions, comments, a private media store) and a small MCP server | The gym website's own app API and a live room per client; tickets already through Composable OS blocks |
| Sign-in | Google | Google; emailed code built but switched off |
| Released | One Android build handed out as a file in July. Not in a store | Installed by hand with a debug key. Not in a store |
| Look | Near-black, heavy display type, a lime-to-cyan gradient on the main button, rings, haptics, count-up numbers, drawn art for 63 moves | Black, one purple accent, a condensed capital display face, plain and dense |

The July app is the "nice" one: it was built to a written design system with a "feel" brief
(haptics on every set, an animated rest timer bar, a full-screen hold timer with a ring, a
"session complete" page with personal-record cards). The November app is the newer and the more
useful code: it is already React Native, already half on the platform, and a draft pull request in
the gym's repository rebuilds its training, courses, tickets and sign-in on platform blocks.

So: nothing is ported from Flutter. The July app is a design reference. The November app and its
draft pull request are the code starting point.

## 2. Each old screen: covered, bring the design across, or drop

"Shared" means a block any gym gets. "Bring across" means redraw the shared block to that design
through the usual mockup the owner agrees; it never means copying Dart.

### July app (design reference)

| Screen | Verdict |
| --- | --- |
| Today: active program, Start, this week, streak, recent bests | Covered by `programs-native-today`. Bring across: the week and streak tiles and the one big Start button |
| Session: set rows, steppers, notes, add load, add set | Covered by `programs-native-session`. Bring across: the stepper rows and the tick animation |
| Rest timer bar (+15 s, skip) and full-screen hold timer with ring | Bring across into the shared session block. The strongest part of the old design |
| Session complete: duration, sets, reps, hold time, personal records | Bring across as a shared block; ours ends more plainly |
| History and a finished session | Covered by `programs-native-history` |
| Library: exercise page, progress chart, best sets | Covered by `programs-native-progress`. The member-facing exercise bank is later |
| Skills: progression ladders, goals, art for 63 moves | Later, shared, behind a setting. The art belongs to the first gym and stays in its repository |
| Programs: list, builder, day editor, assign to a member | Drop from the phone. The builder is in the staff app (stage 93) |
| Trainer: clients, a client's sessions | Later: `programs-native-coach-client` exists; needs a role the app can hold |
| Comments on a session with photos and video, trim and crop | Later, with messaging (stage 36). Not a January item |
| Media on a set, offline upload queue | Later. The save queue idea is already in the shared session block |
| Sign-in with Google, account | Covered: emailed code and the account shell. Google sign-in dropped |
| Splash, icon, graffiti picture | The first gym's brand. Its repository only |

### November app

| Screen | Verdict |
| --- | --- |
| Today, Workout, Done, History, Progress, Exercise | Covered by the Programs native blocks (the draft pull request already swaps them in) |
| Hold timer with "get ready", buzz and beeps; RPE per set | Check against the shared session block; bring across what it lacks |
| Tickets, a ticket, door scanner | Covered: Ticketing native blocks |
| Online program | Covered: Courses native blocks. Not needed in January |
| Chats: coach chat with replies, reactions, cards, photos and video | Not covered: the platform has no chat. Later, as shared work (stage 36). Coached clients keep the old app until then |
| Coach: clients, session builder, "copy the last one" | Later. Builder stays in the staff app |
| Staff mode: TVs, class remote, timers, slides, team | Not a members' app matter. Stays where it is until the TV moves (stage 83) |
| You | Covered: the account shell |

### What neither old app has, and January needs

Timetable, booking and cancelling, waitlist, my bookings, my membership. All exist as shared
blocks (`bookings-native-timetable`, `bookings-native-class-list`, `memberships-native-mine`) and
have never been in an app a member can install.

## 3. One gym app, published by each gym as its own

### What every gym shares, and what is one gym's

| Shared by every gym (public, built once) | One gym's own (its private repository) |
| --- | --- |
| Every screen: the blocks and the app shell with its tabs | Name under the icon, store ids, URL scheme |
| Operations, typed client, sign-in, save queue, timers, sounds | Icon, splash, logo |
| The Gym product's menu and wording | Three colours today (`mobile.app.colours`) |
| The build and upload workflow, `cos app` commands | Store listing text and screenshots |
| Release notes template | Signing keys and push keys, held as CI secrets |
| | Its own photos and exercise art |

Today a client copies blocks into its repository and restyles them. That is how one gym's app
drifts from the next, and it is why the first gym's copies carry "Local change" marks. For "update
every gym's app at once" the gym app's shell and screens must come from the release, with a gym's
repository holding settings and pictures only.

**Decided by the owner on 2026-12-22 (by voice, relayed): "Yeah, share screens."** Screens and tabs
come from the release; a gym's repository holds settings and pictures only. Still open: where the
shell lives (recommendation: with the Gym product, built once, per ADR 1002), which gets its ADR
when step 3 starts, and the exact list of what a gym can change.

### How a new gym's app gets made

1. The gym opens its own Apple and Google developer accounts (below) and invites us.
2. `cos create` makes its private repository. `product.ts` gets the name, ids, icon, splash,
   colours and the listing folder. `cos app check` refuses what the stores would refuse.
3. A person makes the signing and upload keys in the gym's accounts and sets them as CI secrets
   (`cos app credentials` says which).
4. CI builds both apps and uploads to the testing tracks; the gym says yes to each release.
5. **Updates to every gym:** a platform release, then each gym's CI rebuilds and uploads. Each
   store reviews each gym's app separately. The minimum-build warning and the forced update screen
   are stage 63 steps 4 and 6, not built.
6. **Push:** one key per app, from the gym's own Apple account and its own Firebase project, held
   by the gym's host through the push gatekeeper. Stage 30 step 4 and stage 63 step 8, not built.
7. **Sign-in:** emailed code against that gym's own host; the app's URL scheme and return
   addresses are per app. A sign-in for the store reviewer is stage 63 step 5, not built.

Stage 63 (spec agreed 2026-11-24, steps 1 to 3 built, never tried on a real store account) already
says all of this. No new stage is needed for publishing; steps 4 to 9 are the work.

### The store rules, read on 2026-12-22

- **Apple, guideline 4.2.6**
  (<https://developer.apple.com/app-store/review/guidelines/#4.2.6>): "Apps created from a
  commercialized template or app generation service will be rejected unless they are submitted
  directly by the provider of the app's content. These services should not submit apps on behalf
  of their clients". The other allowed way is one app with a picker for every client, which is
  not what a gym wants.
- **Apple, guideline 4.3 Spam** (<https://developer.apple.com/app-store/review/guidelines/#spam>):
  no several bundle ids of the same app, and nothing indistinguishable from what is already there.
  (Read through a summary tonight, not word for word; read it again before the first submission.)
- **Apple's fee and enrolment** (<https://developer.apple.com/support/enrollment/>,
  <https://developer.apple.com/programs/enroll/>): US$99 a year. An organisation needs to be a
  legal entity (not a trading name), a D-U-N-S number (free), someone with authority to sign, an
  email and a working website on its own domain. Apple's own words for our part: "Although the
  organization must be the one to submit the app for review, you can assist them."
- **Google Play, Spam: repetitive content**
  (<https://support.google.com/googleplay/android-developer/answer/9899034>): "Creating multiple
  apps with highly similar functionality, content, and user experience" is named as a violation.
  That is the risk of putting many gyms under one account of ours, so each gym has its own.
  Google's white-label page (<https://support.google.com/googleplay/android-developer/answer/15884185>)
  was not read tonight.
- **Google's fee** (<https://support.google.com/googleplay/android-developer/answer/6112435>):
  US$25 once. A new personal account must run a closed test with 12 testers for 14 days before
  going public (<https://support.google.com/googleplay/android-developer/answer/14151465>); the
  rule is written for personal accounts, so the gym opens an organisation account.

**What each gym does and pays:** opens an Apple organisation account (US$99 a year) and a Google
Play organisation account (US$25 once) in the business's legal name, gets a D-U-N-S number,
invites our person, and says yes to each release. **What we do for it:** everything else: build,
sign, upload, the listing text and screenshots from its brand, the answers to review. The gym is
the seller in the store and keeps its app if it leaves us. This is stage 63 decision 2 as agreed.

### What a gym can change (a suggestion, for the owner to confirm)

| A gym changes | Composable OS today |
| --- | --- |
| Colours | Yes: `mobile.app.colours` (primary, background, text) in `product.ts`, written to `brand.ts`, read by the native base theme, contrast checked. Set at build time, so a colour change is a new build |
| Font | No setting. The old apps bundle their fonts in code. Needs a short list of bundled display faces to pick from |
| Logo and app icon | Icon: yes (`mobile.app.icon`). A logo shown inside the app: no setting seen |
| Splash screen | Yes: `mobile.app.splash` |
| A photo or two on the home screen | No setting |
| Wording (classes, sessions or WODs) | A product has `words`; the Gym product's are empty and are the product's, not one gym's. Class type names are already the gym's own data. Per-gym wording goes against the standing rule that words belong to the product, so this one needs the owner's say |
| Which tabs show | Not a setting. Tabs should follow what the gym has switched on (no plans in the shop, no Shop tab), decided by the host, not chosen in the app |

Stopping at this list is right. Recommendation: colours, font from a short list, logo, icon,
splash and home photos are build settings in the gym's `product.ts`; tabs follow the host; wording
stays the product's except names the gym already types (class types, plan names).

## 4. Build order

Hours are agent hours unless a person is named. Steps 1, 2 and 4 are the January work.

| # | Step | Size | Who else |
| --- | --- | --- | --- |
| 1 | **Mockups for the members' app from the July look**: Today, session with both timers, session complete, timetable, a class, my bookings, my membership, account. HTML from the shared parts; a neutral default theme and the first gym's theme side by side, to prove the look survives a change of colours | 6 to 10 h | Owner passes each screen |
| 2 | **Shared blocks brought up to the agreed pictures**: session (stepper rows, rest bar, hold timer, haptics and sounds), a new session-complete block, Today's tiles. Timetable, bookings and membership blocks checked against their pictures | 15 to 25 h | – |
| 3 | **The shared gym app shell** (decided 2026-12-22; ADR first): tabs and navigation from the release, a gym's repository adds settings only. Template and `cos create` follow | 10 to 16 h | – |
| 4 | **The first gym's app on today's release**, in its private repository: take the draft pull request up from its old release, add timetable, booking, my bookings, my membership and the account shell, point it at the current host, give the test build its own package id so the old app stays beside it. Development build on the owner's Android phone | 25 to 40 h (the readiness note's M4; less once step 3 exists) | Owner reviews on his phone, 2 or 3 rounds |
| 5 | **Brand settings the list needs**: font from a short list, in-app logo, home photos; tabs from the host | 8 to 12 h | Owner confirms the list |
| 6 | **Publishing, stage 63 steps 4 to 6 and 9**: build header and minimum build, review access, the update-required screen, the first gym through both stores' testing tracks | 20 to 30 h | Owner and the gym: accounts, keys, listing sign-off |
| 7 | **Push**: stage 30 step 4, then stage 63 step 8 | 15 to 25 h | Gym: Apple push key, Firebase project |
| 8 | **Coach's clients in the app, then chat** (stage 36), then skills and ladders. The old app retires when chat lands | Weeks | – |

### Only the owner (or the gym) can do

- The first gym already has its Apple developer account (the owner, 2026-12-22), so it only needs
  to invite us. Whether it has a Google Play account is not known: find out, and open an
  organisation account if not. A later gym enrols with Apple first: D-U-N-S, then enrolment, one
  to three weeks.
- Sign-off of each mockup (step 1) and review on the Android phone (step 4).
- The "what a gym can change" list.
- Store listing wording, screenshots sign-off and a yes to each release.
- Signing: a person makes the keys in the gym's accounts. An Android upload key for the first gym
  already exists on the owner's Mac from July; decide whether to reuse it.
- Whether the test build sits beside the old app (recommended) or replaces it.

### Early January against later

The gym talked about members' online side for around March. So early January is not "members
book and pay on their phones". What a phone app can honestly be in the first week of January:

- **Realistic:** a small group on Android with a file sent to them, no store, no money: sign in
  by code, timetable, book and cancel, my bookings, my membership, today's training and logging.
  That is steps 1, 2 and 4, about 45 to 75 agent hours plus the owner's reviews across the
  holidays. It also needs main green and a host to point at, which the readiness note covers.
  Step 2 can be thinned to the session block alone if the holidays eat the review time.
- **Not in early January:** iPhones through TestFlight (possible once the gym invites us, but a second platform to review), any store listing, push, payments in the
  app, chat, the coach's side, every-gym publishing (steps 3, 5, 6, 7).
- **Worth starting in January anyway because it is slow and not ours:** the Google Play account,
  if the gym has none.
- **By March:** steps 3, 5 and 6 done, so the first gym is in both stores under its own name and
  a second gym is settings and pictures, not a build project.

If the January goal is staff-side only (front desk, classes, members on the admin), the phone app
is not on its critical path at all, and steps 1 and 2 can run behind it as design work.
