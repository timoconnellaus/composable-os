# Stage 96: the screens inventory

Every screen frame in the two product files, read on 2026-12-10 from `stage/screens` at
3ebdd81f2 (stage 95's last commit): `design/apps/trade.figcraft` (Tradies) and
`design/apps/gym.figcraft` (Gym). The [spec](../../96-the-screens-from-the-designs.md) says how it is used.

- **A frame** is one of the file's screens as `gen.mjs --faults` lists them (a frame on a page or in
  a section). A **code screen** is what the frames draw states of: one block (or one place in the
  app) with its sheets, refusals, undos and empty states; a dark frame, a phone frame and the 320 and
  430 frames are pictures of the same code screen.
- **Chosen** frames are the designs to build. Left out: the covers, the gym file's part holders, the
  "Two brands" theme proof, and the Tradies Options pages (each picked option is drawn again as its
  flow's main screen, `OPTIONS.md`), except Schedule's option B, which is the tab "Day by van"
  (`OPTIONS.md`: "All three are kept"); the gym builder's Option A and B record frames (B is drawn
  as Builder).
- **Builds** means every operation the frame needs exists today, in `packages/core` or the pack; the
  step wires it. **Waits** names what does not exist and the stage that brings it: the frame is
  generated with its fixture data into `apps/screens/waiting/` and moves to its pack with that
  stage.
- **Faults** are `gen.mjs --faults`'s, counted for the frame: with `--literal` (what blocks a
  generation today: a word key showing two texts, a part without a link, a drawing to write by hand)
  and without (adds `text-not-key`: every text layer not yet named by a word key or `{field}`).

## Counts

| | Frames | Code screens |
| --- | --- | --- |
| In the files | 718 | |
| Left out (above) | 125 | |
| Chosen | 593 (Tradies 362, Gym 231) | 49 |
| With code today (a block or app route that draws it, to be replaced) | 214 | 16 |
| Builds: its operations exist | 290 | 30 with at least one frame |
| Waits on a pack's stage | 303 | 19 wholly |
| Refused with `--literal` | 95 | |
| Refused without (`text-not-key` too) | 438 | |

Faults with `--literal` across the chosen frames: word-mismatch 183, unlinked-instance 8, drawing 19, link-incomplete 10, absolute-position 7, raw-value 2.

## The code screens

| Step | Code screen | Product | Pack | Kind | Code today | Operations that exist | Missing | Frames (builds / waits) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | Work orders | Tradies · jobs | jobs | day's work (Queue) | none (the trades product is not in this repository; no Jobs screen exists: stage 39 step 7) | record.list, record.get, record.create (jobs.job), x.jobs.jobSummary, x.jobs.enquire, party.list, party.add | a work order's agency number and spending limit (the trades product's fields, stage 91 step 3); a work order made from an email (stage 36); a text to the tenant (stage 36 step 4) | 14 (12 / 2) |
| 2 | A work order | Tradies · jobs | jobs | record page | none | record.get (jobs.job), x.jobs.jobSummary, party.list, x.jobs.proposeVariation, x.jobs.startApproval, x.jobs.approveVariation, x.jobs.withdrawVariation, activity.listForRecord | the spending limit and its refusal (the trades product, stage 91 step 3); the approval email sent again (stage 39 step 6) | 12 (9 / 3) |
| 2 | Visits to arrange | Tradies · jobs | jobs | day's work | none | record.list (jobs.job), x.jobs.bookVisit | texts to and from the tenant on a job, and the email to the property manager (stage 36 step 4; stage 39 step 7) | 15 (0 / 15) |
| 2 | Properties | Tradies · jobs | jobs | library and record page | none (the generic list of jobs.site exists at /x/jobs.site) | record.list, record.get, record.create (jobs.site, jobs.job), party.list, party.add | none for what is drawn | 12 (12 / 0) |
| 2 | Agencies | Tradies · jobs | jobs (People → Agencies) | record page | the generic organisation page (/organisations/$id, apps/app/src/routes/_app/organisations/$id.tsx) | organisation.list, organisation.get, organisation.create, person.list, record.list (jobs.job), order.list | the statement of overdue invoices and its email (stage 35 step 7) | 14 (11 / 3) |
| 2 | Job report | Tradies · jobs | jobs | editor | none | x.jobs.writeWorkDone, record.get (jobs.job) | photos on a job (stage 56 step 3) and the report emailed to the agency (stage 39 step 7) | 9 (0 / 9) |
| 2 | Invoices | Tradies · jobs | invoices (stage 35) | day's work | none | invoice.fromRecord, invoice.issue, invoice.recordPayment, invoice.reversePayment, invoice.void, order.list, order.get | a list of draft invoices and the Invoicing pack's screens (stage 35 step 10); sending an invoice (stage 35 step 7); the amount the agency approved (stage 91 step 3) | 17 (0 / 17) |
| 2 | Jobs home | Tradies · jobs | jobs | day's work (a slice's Home) | none (Today is apps/app/src/routes/_app/index.tsx; a slice Home is stage 86 step 1) | record.count, record.list (jobs.job, jobs.visit), today.rows | the counts of invoices to send (stage 35 step 10) | 4 (4 / 0) |
| 2 | Customer jobs | Tradies · jobs | jobs | day's work (Queue) | none (the generic list /x/jobs.job) | record.list (jobs.job), x.jobs.jobSummary | none | 4 (4 / 0) |
| 2 | Paid invoices | Tradies · jobs | invoices (stage 35) | day's work | none | order.list, order.get, order.payments | the Invoicing pack's screens (stage 35 step 10) | 4 (0 / 4) |
| 2 | Jobs settings | Tradies · jobs | jobs | set-up page | none (Settings → Extensions lists the pack's settings generically) | extensionSettings.list, extensionSettings.update, record.list, record.create (jobs.visittype) | none | 4 (4 / 0) |
| 3 | Schedule: Day by van | Tradies · jobs | jobs | day's work (a calendar with its roll) | none | record.list (jobs.visit), x.jobs.moveVisit, x.jobs.assignCrew | none (the day places visits by position: written by hand from the generator's draft) | 2 (2 / 0) |
| 3 | Schedule: Week by person | Tradies · jobs | jobs | day's work (a calendar with its roll) | none | record.list (jobs.visit), x.rostering.week, x.rostering.awayList, x.jobs.bookVisit, x.jobs.moveVisit, x.jobs.assignCrew | none | 11 (11 / 0) |
| 3 | Book a visit (sheet) | Tradies · jobs | jobs | day's work (a sheet) | none | x.jobs.bookVisit, x.jobs.cancelVisit (undo), x.jobs.assignCrew, x.rostering.candidates, x.rostering.qualifications | the words sent to the client and the property manager (stage 36 step 4) | 13 (12 / 1) |
| 3 | Move a visit (sheet) | Tradies · jobs | jobs | day's work (a sheet) | none | x.jobs.moveVisit, x.jobs.assignCrew, x.rostering.awayList | who is told and the words they get (stage 36 step 4): drawn, not sent, until then | 15 (15 / 0) |
| 3 | Plan the day | Tradies · jobs | jobs | day's work | none | record.list (jobs.visit), x.jobs.moveVisit | runs (a van's visits in order with drive times), planning and sending them: no stage specifies them | 12 (0 / 12) |
| 4 | Team home | Tradies · team | rostering | day's work (a slice's Home) | none | x.rostering.leavePending, x.rostering.timeWaiting, x.rostering.uncovered, x.rostering.week | none | 4 (4 / 0) |
| 4 | Roster | Tradies · team | rostering | day's work (calendar) | /s/rostering/roster: packs/rostering/blocks/rostering-week/week.tsx (RosterWeek), assign.tsx | x.rostering.week, x.rostering.assign, x.rostering.candidates, x.rostering.check, x.rostering.awayList, x.rostering.markNotWorked | none | 19 (19 / 0) |
| 4 | Time (timesheets) | Tradies · team | rostering | day's work | none (stage 58 step 6 is its screen, not built) | x.rostering.timeWaiting, x.rostering.differences, x.rostering.approveTime, x.rostering.rejectTime, x.rostering.reopenTime | none | 10 (10 / 0) |
| 4 | Time off | Tradies · team | rostering | day's work | /s/rostering/timeOff: packs/rostering/blocks/rostering-away/away-list.tsx (TimeOff) | x.rostering.leavePending, x.rostering.approveLeave, x.rostering.declineLeave, x.rostering.requestLeaveFor, x.rostering.awayFor, x.rostering.awayList, x.rostering.back, x.rostering.leaveBalances | none | 20 (20 / 0) |
| 5 | Stock, and the Stock Home | Tradies · stock | stock (stage 78 step 14) | library (Stock); day's work (Home) | none | stock.get, stock.adjust, stock.movements, location.list (one place only) | stock in several places, parts with a minimum per place, transfers | 20 (0 / 20) |
| 5 | Transfers | Tradies · stock | stock | day's work | none | none | transfers and load lists | 20 (0 / 20) |
| 5 | Stocktakes | Tradies · stock | stock | day's work | none | none | counts and their differences; a missing part added to a job (stage 78 step 16) | 24 (0 / 24) |
| 5 | Stock settings | Tradies · stock | stock | set-up page | none | location.list, location.create | stock places and minimums | 4 (0 / 4) |
| 6 | Crew app: My day | Tradies · crew phone app | jobs | day's work (phone) | none | x.jobs.myVisits, x.jobs.myJob, x.jobs.markOnTheWay, x.jobs.markOnSite, x.jobs.markDone | the map and the run (no stage; a maps gatekeeper), the text to the client (stage 36 step 4) | 10 (0 / 10) |
| 6 | Crew app: Van stock | Tradies · crew phone app | stock | day's work (phone) | none | none | a van's stock | 7 (0 / 7) |
| 6 | Crew app: Use a part | Tradies · crew phone app | jobs and stock | day's work (phone) | none | x.jobs.addMaterial (a line only) | taking the part off the van (stage 78 step 16) | 13 (0 / 13) |
| 6 | Crew app: Transfers | Tradies · crew phone app | stock | day's work (phone) | none | none | transfers | 21 (0 / 21) |
| 6 | Storeperson: Stock | Tradies · crew phone app | stock | day's work (phone) | none | none | stock in several places | 7 (0 / 7) |
| 6 | Storeperson: Deliveries | Tradies · crew phone app | stock | day's work (phone) | none | none | receipts against purchase orders | 10 (0 / 10) |
| 6 | Storeperson: Stocktake | Tradies · crew phone app | stock | day's work (phone) | none | none | counts | 11 (0 / 11) |
| 7 | Timetable | Gym · bookings (staff) | bookings | day's work (a calendar with its roll) | the generic list /x/bookings.class (products/gym/product.ts, Classes → Timetable) | x.bookings.day, x.bookings.timetable, record.list (bookings.class) | none | 6 (6 / 0) |
| 7 | A class: book, move, cancel | Gym · bookings (staff) | bookings | day's work (sheets) | /s/bookings/desk: packs/bookings/blocks/bookings-desk/desk.tsx (booking someone in) | x.bookings.bookFor, x.bookings.cancelFor, x.bookings.move, x.bookings.cancelClass, x.bookings.findPeople, waitlist.promote, waitlist.position | none | 6 (6 / 0) |
| 7 | A class (its list) | Gym · bookings (staff) | bookings | day's work | /s/bookings/classList: packs/bookings/blocks/bookings-class-list/class-list.tsx; phone: bookings-native-class-list | x.bookings.roster, x.bookings.markAttended, x.bookings.undoAttended, x.bookings.markNoShow | none | 3 (3 / 0) |
| 7 | Today (front desk, coach, owner) | Gym · bookings (staff) | core (Today) | day's work | / : apps/app/src/routes/_app/index.tsx (Today) | today.get, today.rows, x.bookings.day, task.listMine | pack items on Today (stage 60 step 4); the coach's Today with no sidebar (stage 86 step 1) | 3 (3 / 0) |
| 8 | Member app: Classes and Bookings | Gym · member's phone app | bookings | library (catalogue) and day's work | packs/bookings/blocks/bookings-native-timetable/timetable-screen.tsx | x.bookings.timetable, x.bookings.classGet, x.bookings.mine, x.bookings.book, x.bookings.cancel, x.bookings.leaveWaitlist, me.family | none | 15 (15 / 0) |
| 8 | Member website: Timetable and My bookings | Gym · member's website | bookings | library (catalogue) and day's work | packs/bookings/blocks/bookings-timetable/timetable.tsx | x.bookings.timetable, x.bookings.mine, x.bookings.book, x.bookings.cancel, x.bookings.leaveWaitlist | none | 13 (13 / 0) |
| 9 | Member app: My code and PIN | Gym · member's phone app | bookings (stage 51) | day's work (phone) | none (stage 51 step 5) | me.code, me.pin.set, me.pin.clear | checking in at the door (stage 51 step 4) | 9 (7 / 2) |
| 9 | The door (staff) | Gym · bookings (staff) | bookings (stage 51) | day's work | none | personCode.list, x.bookings.markAttended | arrivals, the people sent to the desk, scanning a code (stage 51 step 4) | 14 (0 / 14) |
| 9 | The tablet at the door (kiosk) | Gym · kiosk | bookings (stage 51) | day's work (kiosk) | none (apps/app/src/routes/desk.tsx is the agreements tablet, another screen) | device.heartbeat | the tablet's check-in (stage 51 steps 4 and 6) | 8 (0 / 8) |
| 9 | Member website: My code | Gym · member's website | bookings (stage 51) | day's work | none (stage 51 step 5) | me.code | none | 2 (2 / 0) |
| 9 | Memberships (staff queue) | Gym · memberships (staff) | memberships | day's work (Queue: a thing a person holds) | /subscriptions (apps/app/src/routes/_app/subscriptions/index.tsx) and the person tab packs/memberships/blocks/memberships-staff-holdings/holdings.tsx | subscription.list, subscription.get, subscription.start, subscription.pause, subscription.unpause, subscription.cancel, x.memberships.holdings, x.memberships.plans | notice before an end and weekly billing (GUESSES; the platform ends at the period's end and bills monthly): an owner decision | 12 (9 / 3) |
| 9 | Member app: My membership | Gym · member's phone app | memberships | record page (the member's own) | packs/memberships/blocks/memberships-native-mine/mine-screen.tsx | x.memberships.mine, subscription.list, subscription.cancel, subscription.portal, subscription.coolingOff | a member pausing by themselves; notice on cancel (owner decision) | 10 (5 / 5) |
| 9 | Member website: My membership | Gym · member's website | memberships | record page (the member's own) | packs/memberships/blocks/memberships-mine/mine.tsx | x.memberships.mine, subscription.list, subscription.cancel, subscription.resume, subscription.portal | notice on cancel (owner decision) | 5 (3 / 2) |
| 10 | Member app: Training | Gym · member's phone app | programs | day's work (phone) | packs/programs/blocks/programs-native-today, -session, -history, -progress, -class-today | x.programs.today, x.programs.sessionGet, x.programs.classToday, x.programs.logAdd, x.programs.logUpdate, x.programs.logRemove, x.programs.sessionComplete, x.programs.history, x.programs.progress | none | 21 (21 / 0) |
| 10 | Coach: a client's training | Gym · programs (staff) | programs | record page (the person's Training tab) | person tab Training: packs/programs/blocks/programs-coach-client/coach-client.tsx; phone: programs-native-coach-client | record.list, x.programs.sessionGet, x.programs.logAdd, x.programs.logRemove, x.programs.sessionComplete | none | 9 (9 / 0) |
| 10 | Member app: a class's session | Gym · member's phone app | programs | day's work (phone) | packs/programs/blocks/programs-native-class-today/class-today-screen.tsx | x.programs.classToday, x.programs.logAdd, my.list | none | 3 (3 / 0) |
| 11 | Programs: the builder, the bank, publishing | Gym · programs (staff) | programs | library and editor | /s/programs/builder: packs/programs/blocks/programs-builder/program-builder.tsx; /s/programs/bank: programs-bank/exercise-bank.tsx | record.get, record.list, record.create, record.update, record.versions, record.publish, record.restoreVersion, x.programs.assign, x.programs.draft, x.programs.importText, person.find | see the frames that wait | 55 (36 / 19) |
| 12 | Progress photos | Gym · programs (member app and coach) | programs | day's work (phone) | none | none | private photos (stage 56 step 3) and photo items (stage 93 step 3a) | 37 (0 / 37) |

## The frames, by code screen

Each row: the frame's name and id in its file, its size, whether it builds or what it waits on, and its faults (`--literal`, then the count without).

### Step 2: Work orders

Tradies · jobs; `packs/jobs/blocks/jobs-work-orders`. Sections: `trade › Real estate work / Work orders / Flow`, `trade › Real estate work / Work orders / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Work orders | 12265 | 1280×1308 | builds | none | 72 |
| Work orders · phone | 12804 | 390×2181 | builds | none | 72 |
| A new work order open beside the list | 13228 | 1280×1268 | builds | none | 76 |
| A work order waiting on approval, open beside the list | 13856 | 1280×1268 | builds | none | 79 |
| A new work order open · phone | 14472 | 390×844 | builds | none | 52 |
| A work order waiting on approval, open · phone | 14880 | 390×935 | builds | none | 55 |
| New work order, typed in | 15276 | 1280×1268 | builds | none | 72 |
| A work order that came by email | 15904 | 1280×1268 | waits: stage 36 (a work order from an email) | none | 73 |
| New work order, typed in · phone | 16549 | 390×844 | builds | none | 18 |
| Tenant texted, with undo | 16820 | 1280×1343 | waits: stage 36 step 4 (texts) | none | 72 |
| No work orders yet | 17368 | 1280×800 | builds | none | 0 |
| No work orders yet · phone | 17590 | 390×844 | builds | none | 0 |
| Work orders · dark | 205102 | 1280×1308 | builds | none | 72 |
| Work orders · dark · phone | 205642 | 390×2181 | builds | none | 72 |

### Step 2: A work order

Tradies · jobs; `packs/jobs/blocks/jobs-work-order`. Sections: `trade › Real estate work / A work order / Flow`, `trade › Real estate work / A work order / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Work order, waiting on approval | 29265 | 1280×1348 | builds | none | 33 |
| Work order, waiting on approval · phone | 29809 | 390×2353 | builds | none | 31 |
| Ask the property manager to go over the limit | 30232 | 1280×976 | builds | none | 27 |
| Ask the property manager to go over the limit · phone | 30785 | 390×864 | builds | none | 25 |
| Refused: the visit would go over the limit | 31218 | 1280×1466 | waits: the spending limit (stage 91 step 3) | none | 33 |
| Refused: the visit would go over the limit · phone | 31769 | 390×2516 | waits: the spending limit (stage 91 step 3) | none | 31 |
| Approved, the work to book | 32199 | 1280×976 | builds | none | 28 |
| Second email sent, with undo | 32705 | 1280×1376 | waits: stage 39 step 6 (the customer's record link and its email) | none | 33 |
| History | 33245 | 1280×894 | builds | none | 31 |
| History · phone | 33654 | 390×1239 | builds | none | 17 |
| Work order, waiting on approval · dark | 206052 | 1280×1348 | builds | none | 33 |
| Work order, waiting on approval · dark · phone | 206599 | 390×2353 | builds | none | 31 |

### Step 2: Visits to arrange

Tradies · jobs; `apps/screens (waiting)`. Sections: `trade › Real estate work / Arrange access / Flow`, `trade › Real estate work / Arrange access / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Visits to arrange | 35904 | 1280×1208 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 34 |
| Visits to arrange, no visit open | 36386 | 1280×1208 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 24 |
| Client not contacted | 36812 | 1280×1208 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 28 |
| Client texted, no answer yet | 37303 | 1280×1208 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 30 |
| No answer after two tries | 37779 | 1280×1208 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 33 |
| Property manager emailed, with undo | 38263 | 1280×1280 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 34 |
| The text did not send | 38743 | 1280×1208 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 30 |
| Visits to arrange · phone | 39233 | 390×1309 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 24 |
| Client who agreed a time · phone | 39553 | 390×929 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 7 |
| Client not contacted · phone | 39700 | 390×844 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 1 |
| No answer after two tries · phone | 39856 | 390×965 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 6 |
| Nobody to contact | 40005 | 1280×800 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 0 |
| Nobody to contact · phone | 40231 | 390×844 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 0 |
| Visits to arrange · dark | 207010 | 1280×1208 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 34 |
| Visits to arrange · dark · phone | 207495 | 390×1309 | waits: stage 36 step 4 and stage 39 step 7 (texts and mail on a job) | none | 24 |

### Step 2: Properties

Tradies · jobs; `packs/jobs/blocks/jobs-properties`. Sections: `trade › Real estate work / Properties / Flow`, `trade › Real estate work / Properties / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Properties | 42933 | 1280×890 | builds | word-mismatch 3 | 35 |
| One property | 43372 | 1280×800 | builds | none | 31 |
| A property with its first work order | 43855 | 1280×800 | builds | none | 12 |
| New property | 44211 | 1280×862 | builds | word-mismatch 3 | 35 |
| No property matches the search | 44720 | 1280×800 | builds | none | 0 |
| Properties · phone | 44954 | 390×1303 | builds | word-mismatch 3 | 35 |
| One property · phone | 45283 | 390×1492 | builds | none | 31 |
| New property · phone | 45652 | 390×844 | builds | none | 0 |
| No properties yet | 45829 | 1280×800 | builds | none | 0 |
| No properties yet · phone | 46055 | 390×844 | builds | none | 0 |
| Properties · dark | 207802 | 1280×890 | builds | word-mismatch 3 | 35 |
| Properties · dark · phone | 208239 | 390×1303 | builds | word-mismatch 3 | 35 |

### Step 2: Agencies

Tradies · jobs; `packs/jobs/blocks/jobs-agencies`. Sections: `trade › Real estate work / Agencies / Flow`, `trade › Real estate work / Agencies / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Agencies | 49242 | 1280×640 | builds | none | 15 |
| One agency, with overdue invoices | 49536 | 1280×1102 | builds | word-mismatch 2 | 44 |
| One agency, with nothing overdue | 50134 | 1280×921 | builds | none | 37 |
| Statement of overdue invoices | 50699 | 1280×1102 | waits: stage 35 step 7 (sending a document) | word-mismatch 2 | 44 |
| Statement emailed, with undo | 51358 | 1280×1207 | waits: stage 35 step 7 (sending a document) | word-mismatch 2 | 44 |
| New agency | 51965 | 1280×800 | builds | none | 15 |
| Agencies · phone | 52344 | 390×844 | builds | none | 15 |
| One agency, with overdue invoices · phone | 52531 | 390×2167 | builds | unlinked-instance 1, word-mismatch 2 | 44 |
| Statement of overdue invoices · phone | 53011 | 390×844 | waits: stage 35 step 7 (sending a document) | unlinked-instance 1, word-mismatch 2 | 51 |
| New agency · phone | 53553 | 390×844 | builds | none | 15 |
| No agencies yet | 53825 | 1280×800 | builds | none | 0 |
| No agencies yet · phone | 54048 | 390×844 | builds | none | 0 |
| Agencies · dark | 208555 | 1280×640 | builds | none | 15 |
| Agencies · dark · phone | 208851 | 390×844 | builds | none | 15 |

### Step 2: Job report

Tradies · jobs; `apps/screens (waiting)`. Sections: `trade › Real estate work / Job report / Flow`, `trade › Real estate work / Job report / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Job report | 55690 | 1280×1163 | waits: stage 39 step 7 and stage 56 step 3 (the report, its photos and its email) | unlinked-instance 1 | 8 |
| Job report emailed, with undo | 56023 | 1280×1195 | waits: stage 39 step 7 and stage 56 step 3 (the report, its photos and its email) | unlinked-instance 1 | 11 |
| No photo of the finished work | 56330 | 1280×1163 | waits: stage 39 step 7 and stage 56 step 3 (the report, its photos and its email) | unlinked-instance 1 | 10 |
| The email the property manager receives | 56658 | 760×1054 | waits: stage 39 step 7 and stage 56 step 3 (the report, its photos and its email) | none | 0 |
| The email the property manager receives · phone | 56712 | 390×1354 | waits: stage 39 step 7 and stage 56 step 3 (the report, its photos and its email) | none | 0 |
| Job report · phone | 56766 | 390×2496 | waits: stage 39 step 7 and stage 56 step 3 (the report, its photos and its email) | unlinked-instance 1 | 10 |
| No photo of the finished work · phone | 57000 | 390×2029 | waits: stage 39 step 7 and stage 56 step 3 (the report, its photos and its email) | none | 9 |
| Job report · dark | 209025 | 1280×1163 | waits: stage 39 step 7 and stage 56 step 3 (the report, its photos and its email) | unlinked-instance 1 | 8 |
| Job report · dark · phone | 209365 | 390×2496 | waits: stage 39 step 7 and stage 56 step 3 (the report, its photos and its email) | unlinked-instance 1 | 10 |

### Step 2: Invoices

Tradies · jobs; `apps/screens (waiting)`. Sections: `trade › Real estate work / Agency invoice / Flow`, `trade › Real estate work / Agency invoice / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Invoices to send | 59168 | 1280×1264 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 20 |
| Invoices to send, no invoice open | 59577 | 1280×1264 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 12 |
| Invoice sent, with undo | 59897 | 1280×1279 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 22 |
| An invoice waiting on its job report | 60309 | 1280×800 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 11 |
| An invoice over the amount the agency approved | 60649 | 1280×1143 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 19 |
| An invoice over the limit, approved by the agency | 61021 | 1280×1158 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 13 |
| Unpaid invoices, one overdue invoice open | 61369 | 1280×1577 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | word-mismatch 2 | 44 |
| Record a payment | 61914 | 1280×1565 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | word-mismatch 2 | 44 |
| Payment recorded, with undo | 62509 | 1280×1564 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | word-mismatch 1 | 44 |
| Invoices to send · phone | 63065 | 390×844 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 12 |
| One invoice to send · phone | 63279 | 390×1539 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 8 |
| An invoice over the amount the agency approved · phone | 63475 | 390×2142 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 19 |
| One overdue invoice · phone | 63748 | 390×1988 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 15 |
| No invoices to send | 63965 | 1280×800 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 0 |
| No invoices to send · phone | 64191 | 390×844 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 0 |
| Invoices to send · dark | 209593 | 1280×1264 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 20 |
| Invoices to send · dark · phone | 210009 | 390×844 | waits: stage 35 steps 7 and 10 (sending, and the Invoicing pack) | none | 12 |

### Step 2: Jobs home

Tradies · jobs; `packs/jobs/blocks/jobs-home`. Sections: `trade › Real estate work / Jobs home / Flow`, `trade › Real estate work / Jobs home / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Jobs home | 216910 | 1280×1397 | builds | word-mismatch 1 | 81 |
| Jobs home · phone | 217422 | 390×2372 | builds | word-mismatch 1 | 81 |
| Jobs home · dark | 223731 | 1280×1397 | builds | word-mismatch 1 | 81 |
| Jobs home · dark · phone | 224329 | 390×2372 | builds | word-mismatch 1 | 81 |

### Step 2: Customer jobs

Tradies · jobs; `packs/jobs/blocks/jobs-work-orders (a tab)`. Sections: `trade › Real estate work / Customer jobs / Flow`, `trade › Real estate work / Customer jobs / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Customer jobs | 217821 | 1280×800 | builds | none | 20 |
| Customer jobs · phone | 218361 | 390×844 | builds | none | 20 |
| Customer jobs · dark | 224803 | 1280×800 | builds | none | 20 |
| Customer jobs · dark · phone | 225130 | 390×844 | builds | none | 20 |

### Step 2: Paid invoices

Tradies · jobs; `apps/screens (waiting)`. Sections: `trade › Real estate work / Paid invoices / Flow`, `trade › Real estate work / Paid invoices / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Paid invoices, one open | 218772 | 1280×1300 | waits: stage 35 step 10 (the Invoicing pack) | none | 30 |
| Paid invoices · phone | 219323 | 390×844 | waits: stage 35 step 10 (the Invoicing pack) | none | 18 |
| Paid invoices, one open · dark | 225335 | 1280×1300 | waits: stage 35 step 10 (the Invoicing pack) | none | 30 |
| Paid invoices · dark · phone | 225796 | 390×844 | waits: stage 35 step 10 (the Invoicing pack) | none | 18 |

### Step 2: Jobs settings

Tradies · jobs; `packs/jobs/blocks/jobs-settings`. Sections: `trade › Real estate work / Jobs settings / Flow`, `trade › Real estate work / Jobs settings / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Jobs settings | 219525 | 1280×1480 | builds | none | 55 |
| Jobs settings · phone | 220037 | 390×2159 | builds | none | 55 |
| Jobs settings · dark | 248023 | 1280×1480 | builds | none | 55 |
| Jobs settings · dark · phone | 248510 | 390×2159 | builds | none | 55 |

### Step 3: Schedule: Day by van

Tradies · jobs; `packs/jobs/blocks/jobs-schedule`. Sections: `trade › Scheduling / Schedule / Options`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| B · Day, one column per van | 64881 | 1280×996 | builds | drawing 1 | 10 |
| B · Day, one column per van · phone | 65955 | 390×881 | builds | word-mismatch 2 | 16 |

### Step 3: Schedule: Week by person

Tradies · jobs; `packs/jobs/blocks/jobs-schedule`. Sections: `trade › Scheduling / Schedule / Flow`, `trade › Scheduling / Schedule / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Schedule week | 66282 | 1280×1106 | builds | none | 163 |
| Schedule week · phone | 66829 | 390×1126 | builds | none | 42 |
| A visit open | 67030 | 1280×1108 | builds | none | 174 |
| A visit open · phone | 67649 | 390×844 | builds | none | 56 |
| Choosing who goes, for a visit with a time agreed | 67927 | 1280×1289 | builds | none | 166 |
| Choosing who goes, for a visit with a time agreed · phone | 68501 | 390×1429 | builds | none | 48 |
| Someone is off sick | 68733 | 1280×1158 | builds | none | 164 |
| No visits booked this week | 69284 | 1280×800 | builds | none | 0 |
| No visits booked this week · phone | 69510 | 390×844 | builds | none | 0 |
| Schedule week · dark | 210210 | 1280×1106 | builds | none | 163 |
| Schedule week · dark · phone | 210786 | 390×1126 | builds | none | 42 |

### Step 3: Book a visit (sheet)

Tradies · jobs; `packs/jobs/blocks/jobs-schedule`. Sections: `trade › Scheduling / Book a visit / Flow`, `trade › Scheduling / Book a visit / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Book a visit | 72007 | 1280×1208 | builds | word-mismatch 3 | 36 |
| Book a visit · phone | 72577 | 390×1214 | builds | word-mismatch 3 | 12 |
| Refused, the crew was booked a moment ago | 72873 | 1280×1246 | builds | word-mismatch 3 | 37 |
| Refused, the crew was booked a moment ago · phone | 73446 | 390×1372 | builds | word-mismatch 3 | 13 |
| A gas job, only a gasfitter can be booked | 73745 | 1280×1208 | builds | word-mismatch 3 | 33 |
| A gas job, only a gasfitter can be booked · phone | 74293 | 390×1023 | builds | word-mismatch 3 | 21 |
| Visit booked, with undo | 74581 | 1280×1244 | builds | none | 27 |
| Visit booked, with undo · phone | 75032 | 390×1483 | builds | word-mismatch 2 | 24 |
| Visit booked, with undo · 430 by 932 | 75335 | 430×932 | builds | word-mismatch 2 | 24 |
| Visit booked, with undo · 320 by 568 | 75638 | 320×568 | builds | word-mismatch 2 | 24 |
| The text did not send | 75941 | 1280×1101 | waits: stage 36 step 4 (texts) | none | 25 |
| Book a visit · dark | 210980 | 1280×1208 | builds | word-mismatch 3 | 36 |
| Book a visit · dark · phone | 211554 | 390×1214 | builds | word-mismatch 3 | 12 |

### Step 3: Move a visit (sheet)

Tradies · jobs; `packs/jobs/blocks/jobs-schedule`. Sections: `trade › Scheduling / Move a visit / Flow`, `trade › Scheduling / Move a visit / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Move a visit, the client can't make it | 78124 | 1280×1182 | builds | word-mismatch 3 | 180 |
| Move a visit, the client can't make it · phone | 78750 | 390×1283 | builds | word-mismatch 3 | 62 |
| Move a visit, the job before overran | 79035 | 1280×996 | builds | drawing 1, word-mismatch 2 | 22 |
| Move a visit, the job before overran · phone | 79478 | 390×980 | builds | word-mismatch 4 | 28 |
| Someone is off sick, their visits to move | 79705 | 1280×1441 | builds | none | 45 |
| Someone is off sick, no visit open | 80244 | 1280×1441 | builds | none | 31 |
| Someone is off sick, their visits to move · phone | 80723 | 390×1066 | builds | none | 22 |
| Move a visit, the crew is off sick | 81006 | 1280×1441 | builds | none | 49 |
| Move a visit, the crew is off sick · phone | 81553 | 390×1304 | builds | word-mismatch 3 | 27 |
| Visit moved, with undo | 81815 | 1280×1200 | builds | none | 163 |
| Visit moved, with undo · phone | 82368 | 390×1152 | builds | none | 36 |
| Visit moved, with undo · 430 by 932 | 82564 | 430×932 | builds | none | 36 |
| Visit moved, with undo · 320 by 568 | 82760 | 320×568 | builds | none | 36 |
| Move a visit, the client can't make it · dark | 211837 | 1280×1182 | builds | word-mismatch 3 | 180 |
| Move a visit, the client can't make it · dark · phone | 212494 | 390×1283 | builds | word-mismatch 3 | 62 |

### Step 3: Plan the day

Tradies · jobs; `apps/screens (waiting)`. Sections: `trade › Scheduling / Plan the day / Flow`, `trade › Scheduling / Plan the day / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Tomorrow's visits, before the runs are planned | 84557 | 1280×1267 | waits: a stage for runs and route planning (none yet) | none | 74 |
| Runs planned | 85115 | 1280×1171 | waits: a stage for runs and route planning (none yet) | drawing 1 | 6 |
| Runs planned · phone | 85520 | 390×1256 | waits: a stage for runs and route planning (none yet) | word-mismatch 4 | 26 |
| A visit moved by hand, the runs adjusted | 85725 | 1280×1280 | waits: a stage for runs and route planning (none yet) | drawing 1 | 15 |
| Refused, the crew is not licensed for that work | 86144 | 1280×1314 | waits: a stage for runs and route planning (none yet) | drawing 1 | 6 |
| Send the runs | 86558 | 1280×1171 | waits: a stage for runs and route planning (none yet) | drawing 1 | 6 |
| Send the runs · phone | 87005 | 390×844 | waits: a stage for runs and route planning (none yet) | word-mismatch 4 | 35 |
| Runs sent | 87253 | 1280×1253 | waits: a stage for runs and route planning (none yet) | drawing 1 | 15 |
| One visit fits no run | 87667 | 1280×1327 | waits: a stage for runs and route planning (none yet) | drawing 1 | 6 |
| No visits booked for the day | 88088 | 1280×800 | waits: a stage for runs and route planning (none yet) | none | 0 |
| Runs planned · dark | 212775 | 1280×1171 | waits: a stage for runs and route planning (none yet) | drawing 1 | 6 |
| Runs planned · dark · phone | 213191 | 390×1256 | waits: a stage for runs and route planning (none yet) | word-mismatch 4 | 26 |

### Step 4: Team home

Tradies · team; `packs/rostering/blocks/rostering-home`. Sections: `trade › Scheduling / Team home / Flow`, `trade › Scheduling / Team home / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Team home | 220436 | 1280×909 | builds | none | 40 |
| Team home · phone | 220948 | 390×1320 | builds | none | 40 |
| Team home · dark | 226587 | 1280×909 | builds | none | 40 |
| Team home · dark · phone | 227013 | 390×1320 | builds | none | 40 |

### Step 4: Roster

Tradies · team; `packs/rostering/blocks/rostering-week`. Sections: `trade › Scheduling / Roster / Flow`, `trade › Scheduling / Roster / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Roster week | 229369 | 1280×831 | builds | none | 81 |
| Shift added, with undo | 255510 | 1280×901 | builds | none | 81 |
| Refused, Liam is at TAFE that day | 250905 | 1280×831 | builds | none | 78 |
| Add a shift, nothing chosen yet | 250260 | 1280×831 | builds | none | 78 |
| Add a shift | 249604 | 1280×831 | builds | none | 81 |
| Roster week · phone | 229945 | 390×863 | builds | none | 26 |
| Shift added, with undo · phone | 255995 | 390×963 | builds | none | 26 |
| Refused, Liam is at TAFE that day · phone | 252236 | 390×863 | builds | none | 26 |
| Add a shift, nothing chosen yet · phone | 251897 | 390×863 | builds | none | 26 |
| Add a shift · phone | 251547 | 390×886 | builds | none | 29 |
| A week with someone on leave | 231063 | 1280×846 | builds | word-mismatch 9 | 95 |
| No shifts set for the week | 231640 | 1280×800 | builds | none | 0 |
| No shifts set for the week · phone | 231868 | 390×844 | builds | none | 0 |
| A shift open | 233262 | 1280×831 | builds | word-mismatch 1 | 85 |
| A shift open · phone | 233746 | 390×863 | builds | word-mismatch 1 | 30 |
| Roster week · dark | 234326 | 1280×831 | builds | none | 81 |
| Roster week · dark · phone | 234810 | 390×863 | builds | none | 26 |
| Add a shift · dark | 256945 | 1280×831 | builds | none | 81 |
| Add a shift · dark · phone | 257514 | 390×886 | builds | none | 29 |

### Step 4: Time (timesheets)

Tradies · team; `packs/rostering/blocks/rostering-time`. Sections: `trade › Scheduling / Time / Flow`, `trade › Scheduling / Time / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Timesheets | 236402 | 1280×800 | builds | none | 34 |
| Timesheets · phone | 236828 | 390×1190 | builds | none | 34 |
| A timesheet open | 237149 | 1280×800 | builds | word-mismatch 3 | 45 |
| A timesheet open · phone | 237575 | 390×1190 | builds | word-mismatch 3 | 45 |
| Timesheet approved, with undo | 237896 | 1280×948 | builds | word-mismatch 1 | 34 |
| Timesheet approved, with undo · phone | 238322 | 390×1337 | builds | word-mismatch 1 | 34 |
| All timesheets approved | 238643 | 1280×800 | builds | none | 31 |
| All timesheets approved · phone | 239069 | 390×1008 | builds | none | 31 |
| Timesheets · dark | 240607 | 1280×800 | builds | none | 34 |
| Timesheets · dark · phone | 240985 | 390×1190 | builds | none | 34 |

### Step 4: Time off

Tradies · team; `packs/rostering/blocks/rostering-away`. Sections: `trade › Scheduling / Time off / Flow`, `trade › Scheduling / Time off / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Time off | 242757 | 1280×846 | builds | none | 35 |
| Time off added, with undo | 256186 | 1280×976 | builds | none | 40 |
| Refused, Priya is already off those days | 253664 | 1280×846 | builds | none | 35 |
| Add time off, nothing chosen yet | 253128 | 1280×846 | builds | none | 35 |
| Add time off | 252572 | 1280×846 | builds | none | 38 |
| Time off · phone | 243183 | 390×1301 | builds | none | 35 |
| Time off added, with undo · phone | 256588 | 390×1471 | builds | none | 40 |
| Refused, Priya is already off those days · phone | 255081 | 390×1301 | builds | none | 35 |
| Add time off, nothing chosen yet · phone | 254649 | 390×1301 | builds | none | 35 |
| Add time off · phone | 254197 | 390×1301 | builds | none | 38 |
| A request open | 243504 | 1280×846 | builds | word-mismatch 1 | 42 |
| A request open · phone | 243930 | 390×1301 | builds | word-mismatch 1 | 42 |
| Time off approved, with undo | 244251 | 1280×910 | builds | none | 35 |
| Time off approved, with undo · phone | 244677 | 390×1356 | builds | none | 35 |
| No time off asked for or booked | 244998 | 1280×800 | builds | none | 0 |
| No time off asked for or booked · phone | 245424 | 390×844 | builds | none | 0 |
| Time off · dark | 246797 | 1280×846 | builds | none | 35 |
| Time off · dark · phone | 247199 | 390×1301 | builds | none | 35 |
| Add time off · dark | 257781 | 1280×846 | builds | none | 38 |
| Add time off · dark · phone | 258261 | 390×1301 | builds | none | 38 |

### Step 5: Stock, and the Stock Home

Tradies · stock; `apps/screens (waiting)`. Sections: `trade › Stock / Stock / Flow`, `trade › Stock / Stock / Home`, `trade › Stock / Stock / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Stock | 93963 | 1280×983 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 40 |
| Stock · phone | 94536 | 390×2029 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 56 |
| A part open beside the table | 95056 | 1280×987 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 53 |
| A part open · phone | 95806 | 390×919 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 14 |
| Transfer made from the part, with undo | 96066 | 1280×1113 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 56 |
| Transfer made from the part, with undo · phone | 96833 | 390×1073 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 17 |
| Transfer made from the part, with undo · 430 by 932 | 97095 | 430×932 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 17 |
| Transfer made from the part, with undo · 320 by 568 | 97357 | 320×568 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 17 |
| Only the parts below minimum | 97619 | 1280×800 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 16 |
| Only the parts below minimum · phone | 97976 | 390×890 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 20 |
| No part matches the search | 98213 | 1280×800 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| No part matches the search · phone | 98443 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| No parts yet | 98573 | 1280×800 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| No parts yet · phone | 98792 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Stock home | 98915 | 1280×1189 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 44 |
| Stock home · phone | 99420 | 390×1826 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 44 |
| Stock · dark | 213394 | 1280×983 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 40 |
| Stock · dark · phone | 213965 | 390×2029 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 56 |
| Stock home · dark | 214471 | 1280×1189 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 44 |
| Stock home · dark · phone | 214983 | 390×1826 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 44 |

### Step 5: Transfers

Tradies · stock; `apps/screens (waiting)`. Sections: `trade › Stock / Transfers / Flow`, `trade › Stock / Transfers / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Transfers | 101865 | 1280×1184 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 38 |
| Transfers, no load list open | 102397 | 1280×1184 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 29 |
| Transfers · phone | 102809 | 390×1183 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 32 |
| A van's load list · phone | 103122 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 18 |
| Load list sent, with undo | 103344 | 1280×1309 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 37 |
| Load list sent, with undo · phone | 103897 | 390×1053 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 12 |
| Load list sent, with undo · 430 by 932 | 104144 | 430×932 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 12 |
| Load list sent, with undo · 320 by 568 | 104391 | 320×568 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 12 |
| A transfer not received yet | 104638 | 1280×1184 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 33 |
| A transfer not received yet · phone | 105146 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 3 |
| New transfer | 105315 | 1280×1120 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 38 |
| New transfer · phone | 105915 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 20 |
| Refused, the van does not have that many | 106220 | 1280×1120 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 38 |
| Refused, the van does not have that many · phone | 106827 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 20 |
| No van to restock, nothing on its way | 107139 | 1280×800 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 12 |
| No van to restock, nothing on its way · phone | 107437 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 12 |
| No transfers yet | 107636 | 1280×800 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| No transfers yet · phone | 107855 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Transfers · dark | 215381 | 1280×1184 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 38 |
| Transfers · dark · phone | 215912 | 390×1183 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 32 |

### Step 5: Stocktakes

Tradies · stock; `apps/screens (waiting)`. Sections: `trade › Stock / Stocktakes / Flow`, `trade › Stock / Stocktakes / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Stocktakes | 109861 | 1280×821 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 29 |
| Stocktakes, nothing open | 110327 | 1280×821 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 20 |
| Stocktakes · phone | 110670 | 390×878 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 20 |
| A difference to check · phone | 110914 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 9 |
| Add the missing part to a job | 111138 | 1280×800 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 41 |
| Add the missing part to a job · phone | 111705 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 17 |
| Written off, with undo | 112007 | 1280×926 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 25 |
| Written off, with undo · phone | 112452 | 390×1054 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 9 |
| Written off, with undo · 430 by 932 | 112678 | 430×932 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 9 |
| Written off, with undo · 320 by 568 | 112904 | 320×568 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 9 |
| A finished stocktake | 113130 | 1280×821 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 36 |
| A finished stocktake · phone | 113598 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 15 |
| A stocktake not finished | 113810 | 1280×821 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 28 |
| A stocktake not finished · phone | 114273 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 7 |
| New stocktake | 114495 | 1280×800 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 29 |
| New stocktake · phone | 115004 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 12 |
| Refused, the place has a stocktake not finished | 115238 | 1280×800 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 29 |
| Refused, the place has a stocktake not finished · phone | 115754 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 12 |
| No differences to check | 115995 | 1280×800 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 16 |
| No differences to check · phone | 116317 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 16 |
| No stocktakes yet | 116539 | 1280×800 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| No stocktakes yet · phone | 116758 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Stocktakes · dark | 216212 | 1280×821 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 29 |
| Stocktakes · dark · phone | 216678 | 390×878 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 20 |

### Step 5: Stock settings

Tradies · stock; `apps/screens (waiting)`. Sections: `trade › Stock / Stock settings / Flow`, `trade › Stock / Stock settings / Dark`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Stock settings | 221347 | 1280×1040 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 29 |
| Stock settings · phone | 221859 | 390×1405 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 29 |
| Stock settings · dark | 248876 | 1280×1040 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 29 |
| Stock settings · dark · phone | 249257 | 390×1405 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 29 |

### Step 6: Crew app: My day

Tradies · crew phone app; `apps/screens (waiting)`. Sections: `trade › Scheduling / Crew app: My day / Flow`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| My day before the first drive | 88827 | 390×844 | waits: a stage for runs and the map (none yet) | drawing 1 | 1 |
| On the way to a visit | 88975 | 390×844 | waits: a stage for runs and the map (none yet) | drawing 1 | 1 |
| On the way to a visit · Dark | 89127 | 390×844 | waits: a stage for runs and the map (none yet) | drawing 1 | 1 |
| Arrived at a visit | 89279 | 390×844 | waits: a stage for runs and the map (none yet) | drawing 1 | 1 |
| Running late for a window | 89443 | 390×844 | waits: a stage for runs and the map (none yet) | drawing 1 | 1 |
| The day done | 89599 | 390×844 | waits: a stage for runs and the map (none yet) | drawing 1 | 1 |
| No visits today | 89749 | 390×844 | waits: a stage for runs and the map (none yet) | drawing 1 | 1 |
| No signal | 89867 | 390×844 | waits: a stage for runs and the map (none yet) | drawing 1 | 1 |
| The run pulled up | 90023 | 390×844 | waits: a stage for runs and the map (none yet) | drawing 1 | 1 |
| The office added a visit | 90225 | 390×844 | waits: a stage for runs and the map (none yet) | drawing 1 | 1 |

### Step 6: Crew app: Van stock

Tradies · crew phone app; `apps/screens (waiting)`. Sections: `trade › Stock / Crew app: Van stock / Flow`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Van stock | 117385 | 390×1522 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| A part opened | 117599 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | link-incomplete 1 | 2 |
| Nothing is below minimum | 117845 | 390×1398 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| Search finds a part in the van | 118044 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| Search finds a part only in another place | 118104 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| No signal | 118156 | 390×1575 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| No stock in the van yet | 118372 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |

### Step 6: Crew app: Use a part

Tradies · crew phone app; `apps/screens (waiting)`. Sections: `trade › Stock / Crew app: Use a part / Flow`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Parts used on a job | 119080 | 390×844 | waits: stage 78 steps 14 and 16 | none | 0 |
| No parts used yet | 119144 | 390×844 | waits: stage 78 steps 14 and 16 | none | 0 |
| Add a part | 119189 | 390×1474 | waits: stage 78 steps 14 and 16 | none | 0 |
| Search for a part | 119399 | 390×844 | waits: stage 78 steps 14 and 16 | none | 0 |
| Set the number | 119457 | 390×844 | waits: stage 78 steps 14 and 16 | link-incomplete 1 | 1 |
| Part used, with undo | 119684 | 390×844 | waits: stage 78 steps 14 and 16 | none | 0 |
| Part used, with undo · 430 by 932 | 119753 | 430×932 | waits: stage 78 steps 14 and 16 | none | 0 |
| Part used, with undo · 320 by 568 | 119822 | 320×568 | waits: stage 78 steps 14 and 16 | none | 0 |
| Change or remove a used part | 119891 | 390×844 | waits: stage 78 steps 14 and 16 | link-incomplete 1 | 1 |
| More than the van shows | 119974 | 390×844 | waits: stage 78 steps 14 and 16 | link-incomplete 1 | 1 |
| No signal | 120203 | 390×844 | waits: stage 78 steps 14 and 16 | none | 0 |
| No signal · 430 by 932 | 120274 | 430×932 | waits: stage 78 steps 14 and 16 | none | 0 |
| No signal · 320 by 568 | 120345 | 320×568 | waits: stage 78 steps 14 and 16 | none | 0 |

### Step 6: Crew app: Transfers

Tradies · crew phone app; `apps/screens (waiting)`. Sections: `trade › Stock / Crew app: Transfer / Flow`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Transfers | 120887 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| A transfer to receive | 120964 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Set how many arrived | 121035 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | link-incomplete 1 | 1 |
| One part came short | 121123 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Transfer received, with undo | 121201 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| Transfer received, with undo · 430 by 932 | 121283 | 430×932 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| Transfer received, with undo · 320 by 568 | 121365 | 320×568 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| New transfer | 121447 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Choose where it goes | 121552 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | link-incomplete 1 | 1 |
| More than the van has | 121683 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Transfer sent, with undo | 121788 | 390×874 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| Transfer sent, with undo · 430 by 932 | 121886 | 430×932 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| Transfer sent, with undo · 320 by 568 | 121984 | 320×568 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| A sent transfer, not received yet | 122082 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Ask the Warehouse for parts | 122146 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Transfers in the Warehouse | 122268 | 390×878 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| Van 2's load list to send | 122380 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Load list sent, with undo | 122497 | 390×1024 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| Load list sent, with undo · 430 by 932 | 122619 | 430×932 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Load list sent, with undo · 320 by 568 | 122741 | 320×568 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| No transfers yet | 122863 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |

### Step 6: Storeperson: Stock

Tradies · crew phone app; `apps/screens (waiting)`. Sections: `trade › Stock / Crew app, storeperson: Stock / Flow`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Stock | 122965 | 390×1656 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| A part opened | 123201 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | link-incomplete 1 | 2 |
| Nothing is below minimum | 123469 | 390×1473 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| Search finds a part | 123680 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| No part matches the search | 123742 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| No signal | 123781 | 390×1709 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| No stock in the Warehouse yet | 124019 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |

### Step 6: Storeperson: Deliveries

Tradies · crew phone app; `apps/screens (waiting)`. Sections: `trade › Stock / Crew app, storeperson: Receive a delivery / Flow`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Deliveries | 124538 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| A delivery being checked | 124628 | 390×1050 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| A line that is short or damaged | 124768 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | link-incomplete 1 | 1 |
| Every line checked | 124944 | 390×1066 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Delivery received, with undo | 125094 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| Delivery received, with undo · 430 by 932 | 125189 | 430×932 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| Delivery received, with undo · 320 by 568 | 125284 | 320×568 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| No signal when receiving | 125379 | 390×1136 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| A delivery that is not listed | 125531 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| No deliveries due | 125632 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |

### Step 6: Storeperson: Stocktake

Tradies · crew phone app; `apps/screens (waiting)`. Sections: `trade › Stock / Crew app, storeperson: Stocktake / Flow`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Stocktakes | 126163 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |
| New stocktake | 126253 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | link-incomplete 1 | 2 |
| Counting | 126379 | 390×1445 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Enter a count | 126552 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | link-incomplete 1 | 1 |
| Every part counted | 126773 | 390×1419 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Differences, before the stocktake is finished | 126949 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| A part used after it was counted | 127027 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Stocktake finished | 127107 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Stocktake finished · 430 by 932 | 127181 | 430×932 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| Stocktake finished · 320 by 568 | 127255 | 320×568 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 0 |
| No stocktakes yet | 127329 | 390×844 | waits: stage 78 step 14 (the Stock pack: places, parts, transfers, counts, receipts) and stage 37 step 14 | none | 1 |

### Step 7: Timetable

Gym · bookings (staff); `packs/bookings/blocks/bookings-staff-timetable`. Sections: `gym › Bookings / Staff / Timetable, the week`, `gym › Bookings / Staff / Timetable, a day`, `gym › Bookings / Staff / No classes this week`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Timetable, the week | 10150 | 1280×800 | builds | word-mismatch 7 | 7 |
| Timetable, the week · dark | 195268 | 1280×800 | builds | word-mismatch 7 | 7 |
| Timetable, a day · phone | 16465 | 390×844 | builds | none | 18 |
| Timetable, a day · phone · dark | 195723 | 390×844 | builds | none | 18 |
| No classes this week | 17536 | 1280×800 | builds | none | 0 |
| No classes this week · phone | 19153 | 390×844 | builds | none | 0 |

### Step 7: A class: book, move, cancel

Gym · bookings (staff); `packs/bookings/blocks/bookings-class-list`. Sections: `gym › Bookings / Staff / A place came free, with undo`, `gym › Bookings / Staff / Cancel a place, late`, `gym › Bookings / Staff / Cancel a place, in time`, `gym › Bookings / Staff / Cancel a class`, `gym › Bookings / Staff / Book someone into a full class`, `gym › Bookings / Staff / Move someone to another class`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| A place came free, with undo | 11437 | 1280×1351 | builds | word-mismatch 7 | 55 |
| Cancel a place, late | 12271 | 1280×900 | builds | word-mismatch 7 | 33 |
| Cancel a place, in time | 12948 | 1280×1426 | builds | word-mismatch 7 | 7 |
| Cancel a class | 13816 | 1280×1426 | builds | word-mismatch 7 | 7 |
| Book someone into a full class | 14695 | 1280×1426 | builds | word-mismatch 7 | 7 |
| Move someone to another class | 15580 | 1280×1426 | builds | word-mismatch 7 | 7 |

### Step 7: A class (its list)

Gym · bookings (staff); `packs/bookings/blocks/bookings-class-list`. Sections: `gym › Bookings / Staff / Check-in for a class`, `gym › Bookings / Staff / A class opened`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Check-in for a class · phone | 16631 | 390×844 | builds | none | 17 |
| A class opened | 10589 | 1280×1560 | builds | word-mismatch 7 | 7 |
| A class opened · phone | 16940 | 390×1700 | builds | none | 34 |

### Step 7: Today (front desk, coach, owner)

Gym · bookings (staff); `apps/app (Today) and packages/ui today parts`. Sections: `gym › Bookings / Staff / Today, front desk`, `gym › Bookings / Staff / Today, a coach`, `gym › Bookings / Staff / Today, the owner`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Today, front desk | 17758 | 1280×800 | builds | none | 23 |
| Today, a coach | 18247 | 1280×800 | builds | none | 13 |
| Today, the owner | 18664 | 1280×800 | builds | none | 23 |

### Step 8: Member app: Classes and Bookings

Gym · member's phone app; `packs/bookings/blocks/bookings-native-timetable`. Sections: `gym › Bookings / Member's phone app / Classes`, `gym › Bookings / Member's phone app / No signal`, `gym › Bookings / Member's phone app / Class booked, with undo`, `gym › Bookings / Member's phone app / A class opened`, `gym › Bookings / Member's phone app / A class the membership does not cover`, `gym › Bookings / Member's phone app / On the waitlist, leave it`, `gym › Bookings / Member's phone app / A full class, join the waitlist`, `gym › Bookings / Member's phone app / Bookings`, `gym › Bookings / Member's phone app / A place came free`, `gym › Bookings / Member's phone app / A class cancelled by the gym`, `gym › Bookings / Member's phone app / Cancel a booking, late`, `gym › Bookings / Member's phone app / Cancel a booking, in time`, `gym › Bookings / Member's phone app / Nothing booked`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Classes | 24219 | 390×1170 | builds | none | 1 |
| No signal | 24370 | 390×1250 | builds | none | 4 |
| Class booked, with undo · 430 by 932 | 24523 | 430×932 | builds | none | 1 |
| Class booked, with undo · 320 by 568 | 24679 | 320×568 | builds | none | 1 |
| Class booked, with undo | 24835 | 390×844 | builds | none | 1 |
| A class opened | 24991 | 390×844 | builds | none | 1 |
| A class the membership does not cover | 25059 | 390×844 | builds | none | 1 |
| On the waitlist, leave it | 25127 | 390×844 | builds | none | 1 |
| A full class, join the waitlist | 25195 | 390×844 | builds | none | 1 |
| Bookings | 25263 | 390×844 | builds | none | 3 |
| A place came free | 25337 | 390×844 | builds | none | 3 |
| A class cancelled by the gym | 25411 | 390×844 | builds | none | 3 |
| Cancel a booking, late | 25485 | 390×844 | builds | none | 1 |
| Cancel a booking, in time | 25553 | 390×844 | builds | none | 1 |
| Nothing booked | 25621 | 390×844 | builds | none | 1 |

### Step 8: Member website: Timetable and My bookings

Gym · member's website; `packs/bookings/blocks/bookings-timetable`. Sections: `gym › Bookings / Member's website / A full class, join the waitlist`, `gym › Bookings / Member's website / A class opened`, `gym › Bookings / Member's website / On the waitlist, leave it`, `gym › Bookings / Member's website / Cancel a booking, in time`, `gym › Bookings / Member's website / A class cancelled by the gym`, `gym › Bookings / Member's website / Timetable`, `gym › Bookings / Member's website / My bookings`, `gym › Bookings / Member's website / Cancel a booking, late`, `gym › Bookings / Member's website / Class booked, with undo`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| A full class, join the waitlist | 26648 | 1280×849 | builds | none | 0 |
| A class opened | 26969 | 1280×849 | builds | none | 0 |
| On the waitlist, leave it | 27450 | 1280×700 | builds | none | 0 |
| Cancel a booking, in time | 27610 | 1280×700 | builds | none | 0 |
| A class cancelled by the gym | 27906 | 1280×700 | builds | none | 0 |
| Timetable | 26351 | 1280×849 | builds | none | 0 |
| Timetable · phone | 28042 | 390×1230 | builds | none | 0 |
| My bookings | 27770 | 1280×700 | builds | none | 0 |
| My bookings · phone | 28332 | 390×760 | builds | none | 0 |
| Cancel a booking, late | 27290 | 1280×700 | builds | none | 0 |
| Cancel a booking, late · phone | 28461 | 390×760 | builds | none | 0 |
| Class booked, with undo | 28614 | 1280×839 | builds | none | 0 |
| Class booked, with undo · phone | 28920 | 390×844 | builds | none | 0 |

### Step 9: Member app: My code and PIN

Gym · member's phone app; `packs/bookings/blocks/bookings-native-check-in`. Sections: `gym › Front desk and the door / Member's phone app`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Bookings, check-in open | 82870 | 390×844 | waits: stage 51 step 4 (check-in at the door) | none | 4 |
| My code | 82871 | 390×844 | builds | none | 1 |
| Checked in | 82872 | 390×844 | waits: stage 51 step 4 (check-in at the door) | none | 4 |
| My code, no signal | 82873 | 390×844 | builds | none | 1 |
| Account | 82874 | 390×844 | builds | none | 5 |
| Check-in PIN | 82875 | 390×844 | builds | none | 1 |
| Check-in PIN, turned off | 82876 | 390×844 | builds | none | 1 |
| My code · 320 by 568 | 82877 | 320×568 | builds | none | 1 |
| My code · 430 by 932 | 82878 | 430×932 | builds | none | 1 |

### Step 9: The door (staff)

Gym · bookings (staff); `apps/screens (waiting)`. Sections: `gym › Front desk and the door / Dark`, `gym › Front desk and the door / Staff`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| At the door · dark | 90266 | 1280×900 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 26 |
| At the door · phone · dark | 90694 | 390×1100 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 26 |
| At the door | 83673 | 1280×900 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 26 |
| Someone to see, opened | 84127 | 1280×900 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 20 |
| Nobody in yet | 84581 | 1280×800 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 0 |
| At the door · phone | 85035 | 390×1100 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 26 |
| Check someone in | 86270 | 1280×900 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 32 |
| Scan a code | 86724 | 1280×800 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 10 |
| Scan a code · phone | 87178 | 390×844 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 10 |
| Scan, in · phone | 87336 | 390×844 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 10 |
| Scan, not in · phone | 87494 | 390×844 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 10 |
| Scan, code not found · phone | 87652 | 390×844 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 10 |
| Scan, camera off · phone | 87810 | 390×844 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 10 |
| Scan, no signal · phone | 87968 | 390×844 | waits: stage 51 step 4 (the bookings.checkin role and arrivals) | none | 10 |

### Step 9: The tablet at the door (kiosk)

Gym · kiosk; `apps/screens (waiting)`. Sections: `gym › Front desk and the door / The tablet at the door`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Tablet, ready | 89967 | 820×1180 | waits: stage 51 steps 4 and 6 | none | 0 |
| Tablet, in | 89968 | 820×1180 | waits: stage 51 steps 4 and 6 | none | 0 |
| Tablet, see the desk | 89969 | 820×1180 | waits: stage 51 steps 4 and 6 | none | 0 |
| Tablet, name | 89970 | 820×1180 | waits: stage 51 steps 4 and 6 | none | 0 |
| Tablet, PIN | 89971 | 820×1180 | waits: stage 51 steps 4 and 6 | none | 0 |
| Tablet, PIN not found | 89972 | 820×1180 | waits: stage 51 steps 4 and 6 | none | 0 |
| Tablet, name and PIN off | 89973 | 820×1180 | waits: stage 51 steps 4 and 6 | none | 0 |
| Tablet, not working | 89974 | 820×1180 | waits: stage 51 steps 4 and 6 | none | 0 |

### Step 9: Member website: My code

Gym · member's website; `packs/bookings/blocks/bookings-check-in-code`. Sections: `gym › Front desk and the door / Member's website`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| My code | 90146 | 1280×700 | builds | none | 0 |
| My code · phone | 90147 | 390×760 | builds | none | 0 |

### Step 9: Memberships (staff queue)

Gym · memberships (staff); `packs/memberships/blocks/memberships-queue`. Sections: `gym › Memberships / Dark`, `gym › Memberships / Staff`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Memberships · dark | 103803 | 1280×900 | builds | none | 28 |
| Memberships · phone · dark | 104196 | 390×1240 | builds | none | 28 |
| Memberships | 93947 | 1280×900 | builds | none | 28 |
| A failed payment, opened | 94401 | 1280×900 | builds | none | 27 |
| Sign someone up | 94855 | 1280×900 | builds | none | 38 |
| Pause a membership | 95309 | 1280×900 | builds | none | 28 |
| Pause, too long | 95763 | 1280×900 | waits: a longest pause the platform does not hold (check subscription.pause) | none | 28 |
| End a membership | 96217 | 1280×900 | waits: the owner's decision on notice (OPTIONS.md, last section) | none | 31 |
| Nothing needs you | 96671 | 1280×800 | builds | none | 0 |
| Memberships · phone | 97125 | 390×1240 | builds | none | 28 |
| A failed payment · phone | 100408 | 390×844 | builds | none | 0 |
| End a membership · phone | 100566 | 390×844 | waits: the owner's decision on notice (OPTIONS.md, last section) | none | 3 |

### Step 9: Member app: My membership

Gym · member's phone app; `packs/memberships/blocks/memberships-native-mine`. Sections: `gym › Memberships / Member's phone app`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| My membership | 101944 | 390×1010 | builds | none | 1 |
| A payment failed | 101945 | 390×844 | builds | none | 1 |
| Pause | 101946 | 390×844 | waits: the owner's decision: a member pausing by themselves | none | 1 |
| Paused | 101947 | 390×844 | waits: the owner's decision: a member pausing by themselves | none | 1 |
| Cancel membership | 101948 | 390×844 | waits: the owner's decision on notice | none | 1 |
| Leaving | 101949 | 390×844 | waits: the owner's decision on notice | none | 1 |
| No membership | 101950 | 390×844 | builds | none | 1 |
| My membership, no signal | 101951 | 390×844 | builds | none | 1 |
| My membership · 320 by 568 | 101952 | 320×568 | builds | none | 1 |
| Cancel membership · 430 by 932 | 101953 | 430×932 | waits: the owner's decision on notice | none | 1 |

### Step 9: Member website: My membership

Gym · member's website; `packs/memberships/blocks/memberships-mine`. Sections: `gym › Memberships / Member's website`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| My membership | 103049 | 1280×760 | builds | none | 0 |
| Cancel membership | 103050 | 1280×700 | waits: the owner's decision on notice | none | 0 |
| My membership · phone | 103051 | 390×900 | builds | none | 4 |
| Cancel membership · phone | 103052 | 390×760 | waits: the owner's decision on notice | none | 0 |
| A payment failed · phone | 103053 | 390×760 | builds | none | 3 |

### Step 10: Member app: Training

Gym · member's phone app; `packs/programs/blocks/programs-native-*`. Sections: `gym › Today's training / Member's phone app`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Training | 105365 | 390×844 | builds | none | 5 |
| A session | 105366 | 390×1180 | builds | none | 1 |
| Logging sets | 105367 | 390×844 | builds | none | 1 |
| Rest timer | 105368 | 390×844 | builds | none | 1 |
| Change a set | 105369 | 390×844 | builds | none | 1 |
| A timed set | 105370 | 390×844 | builds | none | 1 |
| A timed set, get ready | 105371 | 390×844 | builds | none | 1 |
| A timed set, running | 105372 | 390×844 | builds | none | 1 |
| Finishing with sets not done | 105373 | 390×844 | builds | none | 1 |
| Session done | 105374 | 390×844 | builds | none | 1 |
| A class's session | 106461 | 390×1000 | builds | none | 1 |
| History | 106462 | 390×1000 | builds | none | 1 |
| A past session | 106463 | 390×844 | builds | none | 1 |
| Correct a set | 106464 | 390×844 | builds | none | 1 |
| Progress | 106465 | 390×844 | builds | none | 1 |
| One exercise | 106466 | 390×844 | builds | none | 1 |
| No training yet | 106467 | 390×844 | builds | none | 2 |
| Logging, no signal | 106468 | 390×844 | builds | none | 1 |
| A set did not save | 106469 | 390×844 | builds | none | 1 |
| Logging sets · 320 by 568 | 106470 | 320×568 | builds | none | 1 |
| Rest timer · 430 by 932 | 106471 | 430×932 | builds | none | 1 |

### Step 10: Coach: a client's training

Gym · programs (staff); `packs/programs/blocks/programs-coach-client`. Sections: `gym › Today's training / Dark`, `gym › Today's training / Coach`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| A client's session · dark | 112398 | 1280×1013 | builds | none | 43 |
| A client's session · phone · dark | 112876 | 390×1500 | builds | none | 43 |
| A client's training | 107756 | 1280×900 | builds | none | 34 |
| A client's session | 108210 | 1280×1013 | builds | none | 43 |
| Log a set for a client | 108664 | 1280×1013 | builds | none | 43 |
| A client with no program | 109118 | 1280×700 | builds | none | 0 |
| A client's training · phone | 110920 | 390×1300 | builds | none | 34 |
| A client's session · phone | 111078 | 390×1500 | builds | none | 43 |
| Log a set for a client · phone | 111236 | 390×844 | builds | none | 0 |

### Step 10: Member app: a class's session

Gym · member's phone app; `packs/programs/blocks/programs-native-class-today`. Sections: `gym › Programs / Programs`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| A class session, one item open | 176224 | 390×1240 | builds | none | 1 |
| A class session · 320 by 568 | 176225 | 320×568 | builds | none | 1 |
| A class session · 430 by 932 | 176226 | 430×932 | builds | none | 1 |

### Step 11: Programs: the builder, the bank, publishing

Gym · programs (staff); `packs/programs/blocks/programs-builder, programs-bank`. Sections: `gym › Programs / Programs`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Add a goal | 184661 | 1280×1560 | waits: stage 93 step 8 (goals) | absolute-position 6 | 6 |
| A member’s training profile | 184435 | 1280×1529 | waits: stage 93 step 9 (a member's training profile) | absolute-position 1 | 1 |
| An exercise open | 183845 | 1280×1155 | builds | none | 0 |
| Exercise bank | 183619 | 1280×1155 | builds | none | 0 |
| Exercise bank, none yet | 182997 | 1280×700 | builds | none | 0 |
| Assessment results | 186145 | 1280×900 | waits: stage 93 step 3 (assessments and results) | none | 0 |
| Picture, a running program | 185919 | 1280×900 | waits: stage 93 step 6 (the program's picture) | none | 0 |
| Picture · dark | 179324 | 1280×1906 | waits: stage 93 step 6 (the program's picture) | raw-value 1 | 1 |
| Picture | 178194 | 1280×1906 | waits: stage 93 step 6 (the program's picture) | raw-value 1 | 1 |
| Asking the assistant | 171586 | 1280×900 | builds | none | 0 |
| The assistant checks a draft | 191012 | 1280×900 | waits: stage 93 step 18 (the assistant checks a draft, planned) | none | 0 |
| Coaches | 171360 | 1280×1768 | waits: stage 93 step 11 (coaches) | none | 0 |
| Member profiles | 170682 | 1280×900 | waits: stage 93 step 9 (a member's training profile) | none | 0 |
| Coverage | 170230 | 1280×2076 | waits: stage 93 step 7 (coverage) | none | 0 |
| Intended balance | 189569 | 1280×1755 | waits: stage 93 step 5 (the intended balance) | none | 0 |
| Weeks · dark | 166948 | 1280×1000 | builds | none | 0 |
| Builder · dark | 166722 | 1280×1757 | builds | none | 0 |
| Long names | 166496 | 1280×1833 | builds | none | 0 |
| A value that cannot be read | 166270 | 1280×1757 | builds | none | 0 |
| Not saved | 166044 | 1280×1752 | builds | none | 0 |
| A new program | 165818 | 1280×900 | builds | none | 0 |
| Programs, a long name | 163911 | 1280×900 | builds | none | 0 |
| Programs, none yet | 163685 | 1280×900 | builds | none | 0 |
| Publish changes | 163459 | 1280×900 | builds | none | 15 |
| History | 163233 | 1280×900 | builds | none | 15 |
| Assign | 163007 | 1280×1757 | builds | none | 0 |
| Published | 162781 | 1280×1757 | builds | none | 0 |
| Publish, 2 to check | 162555 | 1280×1757 | builds | none | 0 |
| Programs | 162329 | 1280×900 | builds | none | 0 |
| Weeks, a cell open | 160902 | 1280×1000 | builds | none | 0 |
| Weeks · 1440 | 160676 | 1440×1000 | builds | none | 0 |
| Weeks | 160450 | 1280×1000 | builds | none | 0 |
| Nothing to check | 158387 | 1280×1623 | builds | none | 0 |
| A row’s menu | 158161 | 1280×1757 | builds | none | 0 |
| Adding an exercise | 157935 | 1280×1787 | builds | none | 0 |
| A phase begins | 157709 | 1280×1623 | builds | none | 0 |
| To check, not in the bank | 153882 | 1280×1000 | builds | none | 0 |
| To check, no sets | 153656 | 1280×1769 | builds | none | 0 |
| An assessment item | 153430 | 1280×1769 | waits: stage 93 step 3 (assessments and results) | none | 0 |
| What an assessment records | 207337 | 1280×1769 | waits: stage 93 step 3 (assessments and results) | none | 0 |
| A photo item | 194458 | 1280×1803 | waits: stage 93 step 3a (progress photos) | none | 0 |
| A progression item | 153204 | 1280×1757 | waits: stage 93 step 2 (progressions) | none | 0 |
| Each set on its own line | 152978 | 1280×1757 | builds | none | 0 |
| An item selected | 152752 | 1280×1757 | builds | none | 0 |
| Builder · 1440 | 152526 | 1440×1757 | builds | none | 0 |
| Builder | 152300 | 1280×1757 | builds | none | 0 |
| Goals | 176228 | 390×844 | waits: stage 93 step 8 (goals) | none | 1 |
| My results over time | 191326 | 390×844 | waits: stage 93 step 10 (a member's own step and results) | none | 1 |
| Add a goal · app | 176229 | 390×844 | waits: stage 93 step 8 (goals) | none | 1 |
| Programs · phone | 177073 | 390×900 | builds | none | 0 |
| A program · phone | 177074 | 390×1400 | builds | none | 0 |
| A program · phone · dark | 195876 | 390×1400 | builds | none | 0 |
| A program · phone · 320 | 177075 | 320×1500 | builds | none | 0 |
| An item · phone | 177076 | 390×844 | builds | none | 0 |
| An assessment in class | 186805 | 390×1100 | waits: stage 93 step 3 (assessments and results) | none | 1 |

### Step 12: Progress photos

Gym · programs (member app and coach); `apps/screens (waiting)`. Sections: `gym › Programs / Progress photos`.

| Frame | Id | Size | Builds or waits | Faults, `--literal` | Faults, keys |
| --- | --- | --- | --- | --- | --- |
| Photos | 191486 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| Photos, none yet | 191634 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| Photos, one only | 191732 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| Compare | 192172 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| Compare, the body | 192304 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| A photo | 192438 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| A photo, shared | 192546 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| A photo a coach took | 192654 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| Compare · 320 by 568 | 192763 | 320×568 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| Compare · 430 by 932 | 192895 | 430×932 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| A photo item in a session | 193027 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| Before the first photo | 193127 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| The camera, over the last photo | 193232 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| Photo not sent | 193327 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| Photo not sent, storage full | 208912 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| Delete a photo | 193425 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| Coach, take a photo for a member | 193525 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, take a photo for a member · dark | 206548 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, photo sent | 193673 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, delete a photo | 208430 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, delete a photo · dark | 208988 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, photo sent · dark | 206662 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, sending | 193840 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, sending · dark | 206795 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, no signal | 193992 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, storage full | 208792 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, storage full · dark | 209121 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, no signal · dark | 206913 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, photos a client shared | 194146 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, photos a client shared · dark | 207033 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, nothing shared | 194319 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Coach, a photo item in a class | 208585 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 4 |
| Coach, a photo item in a class · dark | 209234 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 4 |
| Coach, nothing shared · dark | 207172 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| Photos, after a delete | 195133 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 1 |
| A photo, on the lock screen | 208083 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |
| A shared photo, on the coach’s lock screen | 208968 | 390×844 | waits: stage 93 step 3a and stage 56 step 3 | none | 0 |

## Left out

| Section | Frames | Why |
| --- | --- | --- |
| `trade › Cover` | 1 | cover |
| `trade › Real estate work / Work orders / Options` | 6 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Real estate work / A work order / Options` | 6 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Real estate work / Arrange access / Options` | 6 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Real estate work / Properties / Options` | 6 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Real estate work / Agencies / Options` | 6 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Real estate work / Job report / Options` | 6 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Real estate work / Agency invoice / Options` | 6 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Scheduling / Schedule / Options` | 4 | option not picked (A is drawn in Flow; C is folded into Visits to arrange) |
| `trade › Scheduling / Book a visit / Options` | 6 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Scheduling / Move a visit / Options` | 4 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Scheduling / Plan the day / Options` | 4 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Scheduling / Crew app: My day / Options` | 3 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Scheduling / Roster / Options` | 4 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Scheduling / Time / Options` | 4 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Scheduling / Time off / Options` | 4 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Stock / Stock / Options` | 6 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Stock / Transfers / Options` | 6 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Stock / Stocktakes / Options` | 6 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Stock / Crew app: Van stock / Options` | 3 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Stock / Crew app: Use a part / Options` | 3 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Stock / Crew app: Transfer / Options` | 3 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Stock / Crew app, storeperson: Receive a delivery / Options` | 3 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `trade › Stock / Crew app, storeperson: Stocktake / Options` | 3 | option record: the picked option is drawn again as the flow's main screen; the others were not picked (OPTIONS.md) |
| `gym › Cover` | 1 | cover |
| `gym › Components / Member app parts` | 1 | parts holder on the Components page, not a screen |
| `gym › Components / Programs parts` | 2 | parts holder on the Components page, not a screen |
| `gym › Bookings / Two brands, one set of screens` | 8 | theme proof (two brands on the same member screens), not a screen of its own |
| `gym › Programs / Programs` | 4 | option record (Option B is the drawn Builder; A was not chosen) |
