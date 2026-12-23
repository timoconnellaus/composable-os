# The crew's phone app: the smallest first version

Written 2026-12-23 for the owner. Drawings and a plan only; nothing is built until he has seen
them. Made-up names throughout.

## What is drawn

One click-through, `.kim/mockups/trade/crew-app-first-version/the-crew-app.html`, in the Tradies
theme at phone size. Eleven recordings go with it:

| Recording | What it shows |
| --- | --- |
| Sign in with a code | Email, a 6-digit code, then the day's four visits |
| Start and finish a visit | Start driving marks Sam on the way and stays in the app; then Start visit, and Finish visit with a line on what was done |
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
  Start visit. This replaces the walkthrough's "Start driving opens directions" for the crew app.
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

One thing in the gym plan would block this. It recommends the shell live "with the Gym product".
For Tradies to reuse it, the shell has to be the platform's and take a product's tabs. That
question is still open with the owner in the gym plan; this plan asks for the shared answer.

What is already built for the crew, as native blocks no app runs yet: My day
(`jobs-native-my-day`), the trade app's tab bar (`jobs-native-parts`), van stock and the holder's
stocktake (`stockkeeping-native-*`).

## Is an app-store app needed by mid-January?

No, and it would not make the date. The website on the phone's home screen does the job to begin
with.

Why a store app will not make mid-January:

- The shared app shell is not built and where it lives is not decided.
- A business new to Apple needs a D-U-N-S number and enrolment, one to three weeks, before
  anything can be uploaded; then review. The rest of store publishing (stage 63 steps 4 to 9) is
  not built.
- A crew has iPhones and Androids. A file handed round covers Android only.

What the website on the home screen does well enough: every screen drawn here. Sign in, the day,
a visit, start and finish, parts, photos through the phone's camera, the address opening the
phone's maps, the phone number opening a call, moving a visit, counting the van. No account to
open, nothing to review, and a fix reaches every phone at once.

What it does worse, said plainly:

- **No signal.** Nothing on the website waits for signal today. (A count that waits on the phone
  and sends later is built for the phone app's screens only.) Without that work, a count, a start
  or finish, a part or a photo fails in a basement or a roof space.
- **No notifications.** "The office added a visit" has to be a text. Texts on booking are already
  on the first-customer list.
- **Photos one at a time through the browser**, and a big photo on a weak signal is slow.
- **It looks like a website until it is added to the home screen**, which each tradie does by
  hand, once.

The recommendation: the website first, at phone width, for mid-January. The store app follows on
the shared shell, with the same operations and the same pictures, when the gym's is through the
stores. Nothing built for the website is thrown away except the screens' web skin.

## What would have to be built (not started)

| # | Piece | State today |
| --- | --- | --- |
| 1 | My day and a visit for the crew, as web screens at phone width | Native blocks only. `myVisits`, `myJob` and the mark tools exist |
| 2 | Finish visit with what was done | `markDone` and `writeWorkDone` exist; no crew screen |
| 3 | Parts picked from the van's list, coming off the van, with Undo | Not built. `addMaterial` takes typed words and a number and does not touch stock. Found in the stock check of 2026-12-23 |
| 4 | Photos on a visit | Files can be uploaded and attached by staff (`file.upload`). Jobs has no photo tool and a crew account's right to add one is not checked |
| 5 | Move my visit | Drawn and with the owner (`move-my-visit`); the build waits for his answer |
| 6 | The van's count for its holder, on the web | `myStocktake` and `countMine` exist and are tested; the holder's screens are native only |
| 7 | Add to the home screen: name, icon, opens without the browser's bars | Not built |
| 8 | Counts, start, finish, parts and photos held with no signal, on the website | Not built. Counts are held in the phone app's screens only |
| 9 | The crew role lands on My day, not the office's menu | To check |
| 10 | Directions: the map button once on the way, the iPhone's maps choice kept on the phone, Getting in on a visit | Not built on the web. The phone app's My day has Start driving; a site has an address and hazards (`myVisits`), and whether its access note reaches the crew is to check |

Pieces 1, 2, 6, 7, 9 and 10 are the mid-January version. Pieces 3 and 4 are what make it worth a
tradie's while; 3 is also what keeps the van's numbers right between stocktakes. Piece 8 can
follow.

## For the owner

1. Is the website on the home screen the right start, with the store app to follow?
2. Should the phone app shell be the platform's, shared by Gym and Tradies?
3. Are these the right first screens, and is Van stock rightly in?
