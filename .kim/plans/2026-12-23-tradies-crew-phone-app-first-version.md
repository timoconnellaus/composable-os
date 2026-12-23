# The crew's phone app: the smallest first version

Written 2026-12-23 for the owner. Made-up names throughout. Changed the same evening on his
decision: "no- app right away". It is a real phone app from the start, not a website on the home
screen first. He has approved the drawings of sign in, start and finish a visit, parts and photos,
count the van, and directions as redrawn; the build of those has started. The two Move visit
screens are drawn and not yet seen by him, so they are not built.

## What is drawn

One click-through, `.kim/mockups/trade/crew-app-first-version/the-crew-app.html`, in the Tradies
theme at phone size. Eleven recordings go with it:

| Recording | What it shows |
| --- | --- |
| Sign in with a code | Email, a 6-digit code, then the day's four visits |
| Start and finish a visit | Start driving marks Sam on the way (drawn staying in the app; built to open directions too, see below); then Start visit, and Finish visit with a line on what was done |
| Get directions to a visit | On an iPhone: after Start driving, the map button by the address asks Google Maps or Apple Maps once and opens directions; a unit's visit sends only its street address |
| Directions on an Android phone | Nothing is asked: the map button opens the phone's own maps app |
| Change the maps app | On an iPhone, Account shows which app directions open in, and it is changed there |
| A site with no address | No map button after Start driving; Getting in says how to find the lot |
| Use a part and take photos | Two power points taken from the van's list, with Undo; two photos on the visit |
| Move the afternoon visit | Sam picks Wednesday, sees his and Dale's other visits that day, and chooses one of the times that work for both |
| No time works that day | Thursday has no time that works, so Sam goes to the next day that has one |
| Someone booked that time first | The save is refused, the time goes from the list and Sam picks another |
| Count the van | The office has started a stocktake of Van 1; Sam counts two parts |

The screens: Sign in · My day (a list of today's visits) · a visit (address, what the job is,
customer, phone, crew, notes, Parts used, Photos, and one main button that goes Start driving,
Start visit, Finish visit) · Parts used and Add a part · Photos · Move visit · Van stock and the
van's stocktake · Account. Three tabs: My day, Van stock, Account.

Left out on purpose, each already drawn elsewhere for later: the map and the run
(`crew-app-my-day`), the on-the-way text and Running late, transfers and deliveries, time on a
job, checklists, signatures, quotes and payment on site, the one-person business.

Van stock is one more screen than the list asked for. It is in because the January goal is
scheduling and stocktaking, and a tradie counting their own van is the half of stocktaking that
has no screen today.

## Directions to a visit

Added 2026-12-23 on the owner's review ("I don't see a way to open google maps / apple maps to
navigate"). It was already agreed in the walkthrough plan (flow 4, "Start driving opens
directions") and had been left out of this drawing. This reuses that design.

- **Where** (changed 2026-12-23 on the owner's second review: "They would press start driving
  first and then on the next screen would be maps... It should just be a little map icon"). Before
  driving, Start driving is the one main button and the address is plain text, so nobody opens
  maps and forgets to press it. Start driving marks the visit on the way and stays in the app.
  From then a map button sits beside the address (48 by 48, read out as "Open directions in
  maps") and opens the maps app. Coming back lands on the same screen, where the next press is
  Start visit.
- **Corrected the same evening (the owner's relay, a check against 22 December).** The drawing
  above lost half of what he asked for on the 22nd: the press of Start driving itself opens
  directions. As built, Start driving marks the visit on the way and, once the host has taken
  it, opens directions in the phone's maps app (an iPhone asks which app the first time). The
  small map button beside the address stays, to open them again. A visit the host refuses, or a
  site with no street address, opens nothing. The click-through and its recordings still show
  the press staying in the app: to redraw.
- **Android.** The address is handed to the phone, which opens its default maps app (or shows
  its own list when no default is set). The app asks nothing and has no setting for it.
- **iPhone.** In Australia a plain address link always opens Apple Maps; Apple lets people change
  the default navigation app only in the EU and Japan (Apple's support page 121430). So the first
  time, the app asks "Open directions in": Google Maps or Apple Maps. The answer is kept on that
  phone and is changed under Account, "Directions open in".
- **From a website on the home screen.** The same links work from a website: one address link
  for Android, Apple's and Google's own map links on an iPhone. The choice is kept in the
  website's storage on that phone, so clearing website data, or removing the home-screen icon on
  an iPhone, means being asked once more. To try on a real iPhone before it is relied on: that
  Google's link opens the Google Maps app, and not a browser page, when pressed inside a
  home-screen website.
- **The chosen app is not installed.** A website cannot see which apps a phone has, so both are
  always offered. Google's link opens Google Maps in the browser when the app is missing, and
  directions still work there. If Apple Maps was deleted, the iPhone offers to put it back. The
  phone app, later, can list only what is installed.
- **A unit number or an access note.** Only the street address goes to the maps app (88
  Placeholder Parade, not Unit 4), because maps apps handle unit numbers unevenly. The unit stays
  in the address on the visit, and the site's access note shows under it as "Getting in".
- **No address.** No map button. The visit says "No street
  address for this site yet, so there are no directions." with Getting in below. Start driving
  still marks the visit on the way. A pin on the site (walkthrough, flow 4) is later.
- **What leaves the app.** The address only. No customer name, job or note.
- Not in this drawing: Waze (in the walkthrough's list; one more row), and the on-the-way text
  that Start driving sends.

## Moving a visit: only times that work

Added 2026-12-23 on the owner's answer (yes to "should it only offer times when the whole crew is
free?"). Drawn the same way for the crew (in the click-through) and for the office
(`.kim/mockups/trade/move-a-visit/times-that-work.html`, recordings "The office picks a time
that works", "The office moves it anyway", "Never two places at once").

- Pick a day; see that day's other visits for the people on this visit; choose from the times
  that work: everyone free, inside usual hours, nobody away, and 30 minutes clear either side of
  a visit at another site.
- When no time works that day the screen says so and offers the next day that has one. The
  office is told why ("Dale Nguyen is away"). A tradie is not, because other staff are never told
  that someone is away.
- The host checks again on saving. If someone booked that time first, the move is refused and the
  time goes from the list.
- The office can choose another time and move anyway past hours, leave or the travel gap, after a
  warning that names each one. Nobody is ever put in two places at once. A tradie has no override.
- The travel gap is a Jobs setting, 30 minutes to start. Real driving times come later.
- No text goes to the customer yet. Both screens say so and give the number to ring.

The host side is planned in `.kim/plans/2026-12-23-tradies-move-times-host.md`.

## Reusing the gym members' app, not a second shell

Read first: `.kim/plans/2026-12-22-gym-phone-app-from-the-old-apps.md` and its pick-up note (the
`plan/gym-phone-app` branch). What the crew app takes from it:

- **The same drawing shell.** This click-through uses the gym click-through's phone frame, tabs,
  cards, rows, buttons and notice, over the same shared theme file. Only the Tradies colours differ.
- **The same app shell when it is built** (the gym plan's step 3): sign-in by emailed code, the
  tab bar, the Account tab, the save queue for no signal, and the build, signing and upload path
  (stage 63). A product supplies its tabs and screens; the shell is built once.
- **The same publishing rule.** Each business publishes its own app under its own Apple and
  Google accounts, for the reasons the gym plan gives (Apple 4.2.6, Google's repetitive-content
  rule).

The gym plan recommended the shell live "with the Gym product". For Tradies to reuse it, the
shell is the platform's and takes a product's tabs. The owner has not answered this one; it is
easy to change, so this plan goes with the shared shell and records it here (2026-12-23).

Who writes what, agreed on 2026-12-23 with the session building the gym members' screens (the
owner to confirm):

- **That session:** the shared phone parts it added in `blocks/native-base` (rest bar, timer
  dial, number tile, set card, video strip, done mark) and the Programs phone screens.
- **This session:** the Jobs and Stock phone screens, and the app shell, built once as the
  platform's. The gym's tabs go on it when its screens are ready.
- A new shared part the crew screens need is named to that session before it is written, and is
  listed as code-only with the mock-up it was agreed in (ADR 1770).

What is already built for the crew, as native blocks no app runs yet: My day
(`jobs-native-my-day`), the trade app's tab bar (`jobs-native-parts`), van stock and the holder's
stocktake (`stockkeeping-native-*`).

## A real phone app from the start

Decided by the owner on 2026-12-23. The website on the home screen is no longer the first
version. What "Directions to a visit" above says about a home-screen website stands only as
the fallback.

### The shell

One app shell, the platform's (the block `native-app`, ADR 1790): sign in by emailed code, the
tab bar, the Account tab and signing out. A product gives it its tabs and screens; the crew's
are `jobs-native-crew-app`. Saves that wait for signal come with piece 7. The client template's phone app
becomes a few lines that start the shell with the product's tabs, so a business's own repository
holds its name, icon, colours and store ids and no screens (the owner's "share screens" of
2026-12-22).

What is already there to build it from:

- Staff sign-in by emailed code for a phone (`staffSession` in the template, ADR 0455), which no
  app uses yet, and the shared sign-in screen (`blocks/native-sign-in`).
- A typed client that holds only the crew role's operations (`mobile.roles: ["jobs.crew"]`,
  ADR 0451).
- The tab bar and the other shared phone parts (`blocks/native-base`).
- The save queue (`createOutbox`, ADR 1388). Only the van count uses it. No app gives it storage
  on the phone, and nothing sends by itself when signal comes back.
- App settings, `cos app check`, the build workflow and the Android upload (stage 63 steps 1 to
  3), never tried on a real store account.

### The build, in order

| # | Piece | State today |
| --- | --- | --- |
| 1 | The shell: sign in, tabs, Account, signed out | Built as blocks and tested (`native-app`, `jobs-native-crew-app`). No app starts it yet: that is piece 8 |
| 2 | My day as a list of the day's visits, and the visit screen with Start driving, Start visit, Finish visit and what was done | Built and tested (`jobs-native-my-day`) |
| 3 | Directions: Start driving opens them, the map button opens them again once on the way, Android's default, the iPhone's choice kept on the phone and changed in Account, Getting in, no address | Built and tested. A site has Getting in; the host gives the street address without a unit |
| 4 | Van stock and the van's count | Built and tested as phone screens, with counts that wait for signal. Goes on the shell as its tab |
| 5 | Parts used, picked from the van's list, coming off the van, with Undo | Not built. `addMaterial` takes typed words and does not touch stock: a new tool in the host first |
| 6 | Photos on a visit | Not built. No pack role can upload a file today: a change to the platform first, then a place on the visit to keep them, then the phone's camera |
| 7 | Marks, parts and photos waiting for signal | Not built: the mark tools take no request id yet |
| 8 | A build a phone can install: Android first, then iPhone | The workflow exists; no app has been through it |

Pieces 1 to 4 are a usable first build: sign in, the day, a visit start to finish, directions,
the van's count. Pieces 5 and 6 each need host work that has its own review, so they follow in
their own pull requests. Move visit waits for the owner to see its drawings.

### Getting it onto phones

Read on 2026-12-23. Each business publishes its own app in its own accounts (stage 63 decision
2; Apple's guideline 4.2.6).

**Android, no store.** A signed file is sent to each phone and installed by hand. No account,
no review, no fee. An update is a new file. This is the quickest way onto an Android phone.

**Android, Google Play.** US$25 once. An organisation account needs a D-U-N-S number, which
Google says can take up to 30 days to get, then identity checks of "a few days". Internal
testing goes to a small list of testers by email. A public listing is reviewed, "usually seven
days or less".
<https://support.google.com/googleplay/android-developer/answer/13628312>,
<https://support.google.com/googleplay/android-developer/answer/14151465>

**iPhone.** There is no file to hand round. An iPhone takes the app only through Apple.

- An Apple developer account for an organisation is US$99 a year and needs the legal entity, a
  D-U-N-S number, a website on its own domain and someone who can sign. Apple says the D-U-N-S
  number can take up to 5 business days from Dun & Bradstreet and up to 2 more to reach Apple.
  Apple gives no time for the enrolment itself; people report from a day to several weeks.
  <https://developer.apple.com/help/account/membership/D-U-N-S/>,
  <https://developer.apple.com/help/account/membership/program-enrollment/>
- TestFlight, staff of the account: up to 100 people who are users of the account get each
  build. Apple's pages send only a build shared with outside testers to review.
  <https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/>
- TestFlight, outside testers (how a crew would normally get it): the first build is reviewed.
  Apple gives no time; people report one to three days, sometimes longer. A build lasts 90 days.
  <https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/>
- The App Store itself: Apple says 90% of submissions are reviewed in under 24 hours, and that
  reviews are slower from 23 to 27 December.
  <https://developer.apple.com/news/?id=uijoypq9>

### Only the owner, or the business, can do

1. Say which phones the crew carry: how many iPhones, how many Androids.
2. An Apple developer account for the business, in its legal name: D-U-N-S, enrolment, the fee,
   Apple's terms. If the owner has an Apple developer account of his own, say so: a test build
   could reach the crew's iPhones through it weeks sooner, as testers, while the business enrols.
3. A Google Play organisation account, only when a store listing is wanted. Not needed for the
   file sent to Android phones.
4. The app's name under the icon, and the icon.
5. A person makes the signing keys (Android now; Apple's in the account) and puts them where the
   build reads them. Never in a repository.
6. A yes to each release, and to any store submission.
7. A host for the business with email set up, and each tradie invited: sign-in by code needs
   both.
8. A real iPhone to try it on. The owner's Android phone covers Android.

### Mid-January, honestly

- **Androids: likely.** Pieces 1 to 4 on the crew's Android phones as a file sent to them, if
  the host for the business is up and the owner can try a build on his phone in the first week
  of January.
- **iPhones: only if an Apple account already exists.** With the owner's own account, or the
  business's if it has one, a TestFlight build by mid-January is realistic. Starting the
  business's enrolment today, over Christmas, mid-January is unlikely.
- **Parts off the van and photos:** started, each behind host work and its review. Not promised
  for the first build.
- **No signal:** counts wait for signal from the first build. Start, finish, parts and photos do
  not until piece 7.

**The fallback.** The same screens run in a browser (they are drawn that way for review today).
For a tradie whose iPhone cannot have the app yet, the same app is served as a web page at phone
width, signed in the same way: no camera roll, no waiting for signal, and it needs a deploy,
which is the owner's call. Otherwise the office marks that tradie's visits from the Schedule.
The first build goes to Androids either way.

## For the owner

1. Which phones do the crew carry?
2. Is there an Apple developer account already: the business's, or yours?
3. One shell for Gym and Tradies, the platform's: this plan goes ahead on yes.
4. Van stock is in the first build. Say if it should not be.
