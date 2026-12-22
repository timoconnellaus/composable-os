# Tradies designs

The FigCraft designs of the Tradies product, in `design/apps/trade.figcraft`: the office's staff app
(desktop 1280 and phone 390) and the crew's and storeperson's phone app (390). Rules for every design
are in [`design/README.md`](../../README.md); what the owner agreed these screens are is in
`.kim/plans/2026-12-08-tradies-staff-app-the-first-three-areas.md`.

- [`OPTIONS.md`](OPTIONS.md): every flow's options, the one recommended and its pictures. The
  owner picks from it.
- [`GUESSES.md`](GUESSES.md): every guess the designs depend on, as questions for the first
  customer.
- **This page is the single source for the cast and the model.** A design that disagrees with it
  is wrong; a new name, number or date is added here in the same commit.

## The files

One file holds the product: `design/apps/trade.figcraft` (`design/README.md`, How the design files
are laid out). An area is a page, with the office and the crew app together.

| Page | What it holds |
| --- | --- |
| Cover | What the file is |
| Components | The office shell (`Trade shell / desktop`, `Trade shell / phone`) and the crew app's shell (`Trade app`) |
| Real estate work | Work orders, A work order, Arrange access, Properties, Agencies, Job report, Agency invoice; the Jobs slice's Home, Customer jobs, Paid invoices and Jobs settings |
| Scheduling | Schedule, Book a visit, Move a visit, Plan the day, the Team slice's Home, Roster, Time, Time off and Team settings, and the crew app's My day (the crew's day on a map) |
| Stock | Stock (with the Stock slice's Home), Transfers, Stocktakes, Stock settings; the crew app's Van stock, Use a part and Transfer; the storeperson's Stock, Receive a delivery and Stocktake |

Each flow is a section. Inside it, **Options** holds the main screen as two or three options
(frames "A · …", "B · …") and **Flow** the recommended option with its states.

Each office flow also has **Dark**: its main state in dark, desktop and phone ("… · dark",
pictures ending `-dark.png` and `-dark-phone.png`). The crew app has no dark yet.

Each frame's picture is in the area's folder as `<area>/<flow>-<frame-name-in-kebab>.png`; a crew
app flow's pictures start with `crew-`.

The 23 older files under `staff/` and `mobile/` hold the same screens and are to be removed once
the owner has looked at the new file.

The Team slice's Roster, Time and Time off (the Rostering pack's screens) are on the Scheduling page
below Team home; their pictures are `scheduling/team-*.png`. The forms to add a shift and to add time off
are sheets in each one's Flow: nothing chosen, ready, refused, and added with undo.

## The frame: slices

Every staff screen sits in the office shell, on the Components page of `design/apps/trade.figcraft`
(components `Trade shell / desktop` and `Trade shell / phone`). It is the library's
`Shell / desktop · slices` and `Shell / phone · slices` (ADR 1080, stage 86 Part C, drawn from
PR #650) filled in for Tradies. Two properties pick the screen's place:

- `slice`: Today, Jobs, Stock, Team, or Across (a page across the business).
- `place`: the open entry of that slice's menu. It also gives the place's tabs.

The screen goes in the nested `Shell`'s `page` slot. A tab other than the first is marked on
the nested `PlaceTabs` (`state: active` on its trigger).

| Across the top | The sidebar (the open slice's menu) | A place's tabs |
| --- | --- | --- |
| **Today** (the count of what waits for review) | the places across only | Today, Tasks, Waiting for you |
| **Jobs** (a dot when a work order needs the office) | Home, Work orders, Schedule, Invoices, Properties, Jobs settings | Work orders: Work orders, Customer jobs. Schedule: Week by person, Day by van, Visits to arrange. Invoices: Invoices to send, Unpaid invoices, Paid invoices |
| **Stock** | Home, Stock, Transfers, Stocktakes, Stock settings | |
| **Team** | Home, Roster, Time, Time off, Team settings | |
| Across the business (under every slice's menu) | People, Payments, Reports, Settings | People: People, Agencies |

Decided here, for the owner to confirm:

- **Properties are in Jobs.** A property is where the work is (the job's site, with its tenant,
  landlord and past jobs), and the office reaches it from a work order.
- **Agencies are under People → Agencies.** An agency is an organisation with its property
  managers, and invoices and payments reach it as well as jobs, so it sits across the business.
- **"Customer jobs"** is the tab for work from householders and businesses, from the domain's
  "customer (a householder)"; an agency's work is always a work order. The owner has not agreed it.
- **What was said and done reads oldest first** in an opened item and on History, so the
  prepared next step sits under the latest thing.
- **Labels follow U38:** each is understood by itself, and a text layer that carries a label is
  named by its message key (`trade.<screen>.<what>`). The arrange-access screen is titled
  "Visits to arrange", the same words as its tab.
- The top bar shows the business's name, as PR #650 does.
- **Schedule's tabs** are Week by person (`schedule` option A), Day by van (option B) and Visits
  to arrange (`arrange-access`; `schedule` option C is folded into it). **Plan the day**
  (`plan-the-day`) is reached from Day by van, by the header button "Plan tomorrow's runs".
- **A slice's Home is titled "Home",** the word of its menu entry. Each is what waits for the office
  in that slice: four counts, then the items behind them. Jobs and Stock are the product's; Team's
  shows what the Rostering pack would put there (time off to answer, timesheets to approve).
- **A slice's settings are a set-up page** (U36): each setting a sentence with its value in it, the
  library's `SettingSentence`, grouped by what it governs.

## The phone app's frame

Every phone screen sits in the crew app's shell, on the Components page of
`design/apps/trade.figcraft` (component `Trade app`, properties `role` and `tab`). Its parts come
from the `Native · …` pages of `design/library.figcraft` (the native base parts, and on Native ·
Patterns the crew app's parts: `BackHeader`, `SearchField`, `Stepper` and the icons are
built in `blocks/native-base`; `StockRow`, `CheckRow`, `CountRow`, `QuantityRow`, `Keypad`, `Notice`
and `NoticeBar` are designed and not built).

A toast on the phone app is a `NoticeBar`: it sits in the flow of the screen above the main button
or the tabs, and the list ends above it, so it covers no row and no button (U45). Each frame with a
toast is also drawn at 320 by 568 and 430 by 932, taken as the shortest and the tallest phone.

| Role | Tabs | Whose phone is drawn |
| --- | --- | --- |
| Crew (`role=crew`) | My day, Van stock, Transfers | Sam Okafor's, Van 1 |
| Storeperson (`role=store`) | Stock, Transfers, Deliveries, Stocktake | Pat Marsh's |

A part used on a job is recorded from the job in My day (`use-part`).

## The cast

Every trades design uses these, so files agree. Today is **Tuesday 8 December 2026**.

**The business.** Marsh Plumbing & Gas, plumbers and gasfitters, Unit 4, 14 Sydenham Road,
Marrickville NSW 2204 (02 9555 0142, office@marshplumbing.example, ABN 51 824 753 556, licence
284719C; the ABN and licence are invented). Dan Marsh owns it. **Jo Marsh** runs the office and is the person signed in.

**Technicians and vans**

| Who | Licence | Van |
| --- | --- | --- |
| Sam Okafor | Plumber, gasfitter | Van 1 |
| Dale Nguyen | Plumber | Van 2 |
| Liam Kelly | Apprentice, works with Dale | Van 2 |
| Priya Shah | Plumber, gasfitter | Van 3 |

Sam and Dale start from the warehouse; Priya takes Van 3 home to Earlwood and starts from there.
Liam is at TAFE on Thursdays. Only Sam and Priya may do gas work.

Stock places: the **Warehouse** (Unit 4, 14 Sydenham Road, Marrickville), **Van 1**, **Van 2**,
**Van 3**. Pat Marsh (Dan's brother) is the storeperson: he receives deliveries, loads the vans
and runs stocktakes on Fridays.

**When each screen is.** Office screens are drawn on Tuesday morning (about 9:15 to 11:30 am);
the phone app's screens the same afternoon. Anything the office shows as waiting may be done on a
phone, never the reverse. A few frames are later by their nature (the runs are sent at 3:12 pm).

**Agencies and their property managers**

| Agency | Suburb | Property managers | Its numbers look like |
| --- | --- | --- | --- |
| Inner West Property Co ("Inner West") | Newtown | Hannah Lim, Marcus Reid | WO-48213 |
| Belle & Hart Real Estate ("Belle & Hart") | Leichhardt | Olivia Grant, Tom Petrakis | BH-11907 |
| Cooks River Realty ("Cooks River") | Dulwich Hill | Nadia Haddad | M-2291 |

| Agency | Office and phone | Emails | Payment terms, usual time to pay | Unpaid |
| --- | --- | --- | --- | --- |
| Inner West | 215 King Street, Newtown NSW 2042, 02 9555 0170 | Work orders from maintenance@innerwest.example; invoices to accounts@innerwest.example | 30 days; about 21 days | $1,605.00, nothing overdue |
| Belle & Hart | Leichhardt | | 14 days; about 9 days | $851.50, nothing overdue |
| Cooks River | 402 New Canterbury Road, Dulwich Hill NSW 2203, 02 9555 0188 (accounts 02 9555 0189); Nadia Haddad 0403 555 611, nadia@cooksriver.example | Work orders from orders@cooksriver.example; invoices to accounts@cooksriver.example | 14 days; about 47 days | $1,862.00, of it $1,243.50 overdue, the oldest by 34 days; usual spending limit $350 |

An invoice goes to the agency's accounts address with a copy to the work order's property
manager, made out to the landlord care of the agency ("Vera Stavros, c/- Cooks River Realty"),
quoting the agency's number. Bank details on an invoice: BSB 062 000, account 1234 5678.

**Properties**

| Property | Tenant | Tenant's mobile | Landlord | Agency |
| --- | --- | --- | --- | --- |
| 3/41 Wardell Road, Dulwich Hill | Amy Tran | 0412 555 018 | Robert Whitlam | Cooks River |
| 17 Albermarle Street, Newtown | Jack Morrison | 0423 555 761 | Helen Zhou | Inner West |
| 5/212 Enmore Road, Enmore | Sofia Rossi | 0431 555 290 | Greg Pappas | Inner West |
| 88 Marion Street, Leichhardt | Chloe Davies | 0405 555 334 | Anita Kapoor | Belle & Hart |
| 2/9 Livingstone Road, Petersham | Mohammed Aziz | 0418 555 902 | Peter Lang | Belle & Hart |
| 104 Illawarra Road, Marrickville | Grace O'Neill | 0447 555 126 | Vera Stavros | Cooks River |
| 12 Constitution Road, Dulwich Hill | Daniel Kim | 0402 555 877 | Ian Burgess | Cooks River |
| 6/30 Stanmore Road, Stanmore | Lucy Fraser | 0439 555 410 | Helen Zhou | Inner West |

**Work orders** (12 open; the list's groups are Order received, Waiting on the tenant, Ready to
book, Waiting on the agency's approval, Visit booked, Work done to report or invoice. The count
cards above the table name them in short so each fits one line (U50): Order received, Awaiting
tenant, Ready to book, Awaiting agency, Visit booked, Report or invoice. A work order
whose tenant has agreed a time and whose visit is not booked is in Ready to book)

| Agency's number | Property | Property manager | What is wrong | Spending limit | Where it is up to |
| --- | --- | --- | --- | --- | --- |
| WO-48213 | 17 Albermarle Street | Hannah Lim | Hot water system leaking at the base | $500 | Order received: by email, today 8:12 am |
| M-2291 | 3/41 Wardell Road | Nadia Haddad | Toilet cistern runs constantly | $350 | Order received: by email, today 7:48 am |
| BH-11907 | 88 Marion Street | Olivia Grant | Kitchen mixer tap dripping | $300 | Order received: typed in, Mon 4:40 pm (Olivia rang) |
| BH-11893 | 2/9 Livingstone Road | Tom Petrakis | Gas cooktop burner won't light | $450 | Waiting on the tenant: texted Fri 4 Dec 10:12 am, called Mon 7 Dec 9:05 am, no answer twice |
| WO-48190 | 5/212 Enmore Road | Hannah Lim | Blocked shower drain | $400 | Waiting on the tenant: texted Mon 3:10 pm |
| M-2284 | 104 Illawarra Road | Nadia Haddad | Leak under the bathroom vanity | $300 | Ready to book: Grace agreed Thu 10 Dec, 12 to 2 pm by text today 8:41 am (the work-orders list shows it under "Ready to book" with the fact "Tenant agreed Thu 12 to 2 pm") |
| M-2279 | 12 Constitution Road | Nadia Haddad | Burst flexi hose, vanity water damaged | $350 | Waiting on approval: $620 quoted, asked Fri 4 Dec (4 days) |
| WO-48177 | 6/30 Stanmore Road | Marcus Reid | Hot water unit past repair, replace | $500 | Waiting on approval: $1,840 quoted, asked Mon 7 Dec 2:15 pm |
| BH-11885 | 88 Marion Street | Olivia Grant | Blocked kitchen sink | $300 | Booked: Wed 9 Dec, 8 to 10 am, Sam (Van 1) |
| M-2270 | 104 Illawarra Road | Nadia Haddad | Replace shower head and arm | $250 | Booked: Thu 10 Dec, 12 to 2 pm, Priya (Van 3) |
| M-2266 | 3/41 Wardell Road | Nadia Haddad | Garden tap leaking at the wall | $250 | Done Mon 7 Dec by Dale, $185; job report not sent |
| WO-48152 | 17 Albermarle Street | Hannah Lim | Running toilet, inlet valve replaced | $300 | Done, reported Fri 4 Dec, $214.50; not invoiced |

The work order drawn in full is **WO-48177**: Sam visited Mon 7 Dec, 10:30 am to 11:15 am, found
the 250 L electric unit rusted through at the base, and quoted $1,840 to replace it. Jo asked
Marcus Reid to go over the $500 limit at 2:15 pm.

**Past work orders at 3/41 Wardell Road** (the property drawn in full; its repeat fault is the
toilet cistern: 3 work orders since July 2026, $324.00 so far). Getting in: the key is in the
lockbox by the gas meter, the agency gives the code, small dog in the back yard; Amy Tran is home
after 3 pm on weekdays. Robert Whitlam asked in October to be told before any job over $300.

| Agency's number | What | Done | By | Amount |
| --- | --- | --- | --- | --- |
| M-2198 | Toilet cistern running: inlet valve replaced | 27 Oct 2026 | Dale Nguyen | $176.00 |
| M-2051 | Toilet cistern leaking into the pan: outlet valve seal replaced | 14 Jul 2026 | Sam Okafor | $148.00 |
| M-1874 | Kitchen mixer dripping: cartridge replaced | 3 Feb 2026 | Priya Shah | $210.00 |
| M-1722 | Hot water too hot: tempering valve replaced | 18 Nov 2025 | Sam Okafor | $385.00 |

M-2266 there (garden tap, washer and O-ring replaced) was Dale's visit on Mon 7 Dec, 7:30 to
8:30 am.

**Invoices** (9 unpaid, $4,318.50; 4 to send)

| Invoice | For | Amount | Where it is up to |
| --- | --- | --- | --- |
| INV-1019 | Cooks River M-2231, blocked stormwater drain cleared, 104 Illawarra Road (Dale, Mon 19 Oct) | $512.00 | Emailed Wed 21 Oct; due 4 Nov, 34 days overdue; reminders 11 Nov and 25 Nov. The invoice drawn overdue; its payment is recorded today 11:05 am |
| INV-1024 | Cooks River M-2244, leaking shower mixer re-sealed, 12 Constitution Road | $396.00 | Due 16 Nov, 22 days overdue |
| INV-1033 | Cooks River M-2251, hot water tempering valve replaced, 104 Illawarra Road | $335.50 | Due 27 Nov, 11 days overdue |
| INV-1040 | Cooks River M-2262, kitchen sink waste replaced, 12 Constitution Road | $618.50 | Due Mon 14 Dec |
| INV-1034 | Belle & Hart, leaking toilet pan connector replaced, 88 Marion Street | $318.00 | Due Thu 10 Dec |
| INV-1041 | Belle & Hart, kitchen mixer cartridge replaced, 88 Marion Street | $533.50 | Due Mon 21 Dec |
| INV-1035 | Inner West WO-48119, burst pipe in the ceiling repaired, 17 Albermarle Street | $805.00 | Due Sat 19 Dec |
| INV-1037 | Inner West WO-48126, hot water relief valve replaced, 17 Albermarle Street | $412.00 | Due Wed 23 Dec |
| INV-1039 | Inner West WO-48140, leaking laundry tap replaced, 6/30 Stanmore Road | $388.00 | Due Wed 30 Dec |
| INV-1042 | Inner West WO-48152, running toilet, inlet valve replaced, 17 Albermarle Street (Dale, Fri 4 Dec) | $214.50 | To send today; the invoice drawn in full (call-out $95.00, labour 30 min $55.00, cistern inlet valve $38.00, flexi hose 300 mm $7.00, GST $19.50) |
| To send | Tom Nair, 14 Gordon Street, Petersham, kitchen sink mixer replaced (customer) | $412.50 | Card link in the email |
| To send | Wendy Liu, 7 Renwick Street, Marrickville, gas heater serviced (customer) | $198.00 | Card link in the email |
| Waiting | Cooks River M-2266, garden tap leaking at the wall | $185.00 | Waits for its job report |
| INV-1046 | Inner West WO-48177, the hot water unit, once approved and done | over the $500 limit | Drawn two days on (10 December), copy to Marcus Reid |

**Paid invoices** (6 since 1 November, $1,544.40; the one drawn open is INV-1031)

| Invoice | For | Amount | Paid |
| --- | --- | --- | --- |
| INV-1031 | Inner West WO-48108, leaking basin tap replaced, 17 Albermarle Street (Priya, Thu 12 Nov; call-out $95.00, labour 30 min $55.00, basin mixer $79.00, GST $22.90); invoiced Fri 13 Nov | $251.90 | Mon 7 Dec, bank transfer |
| INV-1029 | Belle & Hart, blocked toilet cleared, 88 Marion Street | $242.00 | Thu 3 Dec |
| INV-1036 | Emma Sutherland (customer), outdoor tap replaced | $176.00 | Wed 2 Dec, card |
| INV-1021 | Cooks River M-2198, toilet cistern inlet valve replaced, 3/41 Wardell Road | $176.00 | Mon 30 Nov |
| INV-1027 | Inner West, shower mixer cartridge replaced, 6/30 Stanmore Road | $390.50 | Fri 27 Nov |
| INV-1025 | Kevin Tran (customer), gas bayonet fitted | $308.00 | Mon 23 Nov, card |

**The team last week** (week to Sun 6 Dec, 190 h, 6 h of it overtime; drawn on the Team slice's Home)

| Who | Hours | Overtime |
| --- | --- | --- |
| Sam Okafor | 42 h | 2 h |
| Dale Nguyen | 38 h | none |
| Liam Kelly | 30 h, and 8 h at TAFE on Thursday | none |
| Priya Shah | 44 h | 4 h |
| Pat Marsh | 36 h | none |

Dale Nguyen asked on Mon 7 Dec for Fri 18 Dec off (annual leave, 12 days left).

**The settings drawn.** Jobs: a work order with no limit uses its agency's or $300; a tenant is
"not answering" after 2 tries; an approval is late after 3 days; a visit's window is 2 hours;
invoices are due in 14 days unless the agency has terms, reminded 7 days after due and every 14
days; call-out $95.00, plumber $110.00 an hour, plumber with apprentice $150.00 an hour. Stock:
vans counted every 4 weeks, the Warehouse every 3 months; a part with no price is cost plus 40%.
Team: a shift can be offered and taken until 1 hour before it starts; shifts with nobody on them
are warned about 14 days ahead; duty shifts are made 8 weeks ahead; staff record their time in
the app, time within 5 minutes of the roster is approved on its own, forgotten time can be entered
up to 14 days back and a finish is missing 4 hours after the shift ends; pay periods are a week
long from Mon 7 Dec, and pay has counted approved timesheets since Mon 2 Nov. Its duties are the
Warehouse, the Office and On call.

**Customer jobs** (the client rang; handled the same way as a tenant; 4 open)

| Client | Where | What | Where it is up to |
| --- | --- | --- | --- |
| Karen Whitfield, 0414 555 663 | 22 Frederick Street, Ashfield | Replace the kitchen tap | Not contacted (rang Mon 4:55 pm) |
| Corner Bakehouse (Leo Marchetti, 0420 555 384) | 301 King Street, Newtown | No hot water at the kitchen sink | Agreed: Wed 9 Dec, before 7 am |
| Tom Nair | 14 Gordon Street, Petersham | Kitchen sink mixer replaced | Done Mon 7 Dec by Priya, $412.50, invoice ready |
| Wendy Liu | 7 Renwick Street, Marrickville | Gas heater serviced | Done Mon 7 Dec by Sam, $198.00, invoice ready |

**Stocked parts: on hand and minimum in each place** (bold is below minimum)

| Part | Unit | Warehouse | Van 1 | Van 2 | Van 3 |
| --- | --- | --- | --- | --- | --- |
| Copper tube 15 mm, 3 m | length | 24, minimum 10 | 4, minimum 2 | 3, minimum 2 | **1, minimum 2** |
| Copper tube 20 mm, 3 m | length | 12, minimum 6 | 2, minimum 1 | 2, minimum 1 | 2, minimum 1 |
| Flexi hose 300 mm | each | 30, minimum 20 | 5, minimum 4 | 5, minimum 4 | 4, minimum 4 |
| Flexi hose 450 mm | each | **8, minimum 20** | 5, minimum 4 | **1, minimum 4** | 4, minimum 4 |
| Mini cistern cock 15 mm | each | 40, minimum 20 | 6, minimum 4 | 7, minimum 4 | 5, minimum 4 |
| Tap washers 12 mm | box of 50 | 6, minimum 4 | 1, minimum 1 | 1, minimum 1 | 1, minimum 1 |
| Ceramic disc cartridge 35 mm | each | 14, minimum 10 | 3, minimum 2 | **0, minimum 2** | 2, minimum 2 |
| Cistern inlet valve | each | 18, minimum 10 | 2, minimum 2 | 3, minimum 2 | 3, minimum 2 |
| Cistern outlet valve | each | 11, minimum 10 | 2, minimum 2 | 2, minimum 2 | 2, minimum 2 |
| PTFE tape | roll | 60, minimum 30 | 7, minimum 5 | 6, minimum 5 | 9, minimum 5 |
| PVC trap 50 mm | each | 16, minimum 8 | **0, minimum 2** | 3, minimum 2 | 2, minimum 2 |
| PVC pipe 100 mm, 3 m | length | 9, minimum 6 | 1, minimum 1 | 2, minimum 1 | not kept |
| Tempering valve 15 mm | each | **3, minimum 4** | 1, minimum 1 | 1, minimum 1 | 1, minimum 1 |
| Pressure limiting valve 500 kPa | each | 5, minimum 4 | 1, minimum 1 | 1, minimum 1 | 1, minimum 1 |
| Electric hot water unit 250 L | each | 2, minimum 1 | not kept | not kept | not kept |
| Basin mixer, chrome | each | 4, minimum 2 | 1, minimum 1 | 1, minimum 1 | 1, minimum 1 |
| Cooktop thermocouple | each | 6, minimum 4 | 2, minimum 1 | not kept | 2, minimum 1 |

Costs: Copper tube 15 mm $21.60, PTFE tape $0.95, Flexi hose 300 mm $3.70, Mini cistern cock
$11.20.

## The model: one word and one sequence in the office and on the phone

**Stock words**

- The level below which a place is low on a part is its **minimum** ("minimum 4"). A part under it
  is **below minimum**; at zero a cell reads "None, minimum 2" and a row "None left in Van 1".
- A place holds stock **in** it ("in Van 1", "in the Warehouse").
- Units: each, length, roll, box of 50. A count of things across parts is "items" ("4 parts, 7
  items").

**A transfer** is asked for, sent, then received:

1. **Asked for** by the office, by a crew from a phone, or started by whoever gives. A van's
   **load list** is the transfer the office asks the warehouse for, to restock that van.
2. **Sent** when the giver hands the parts over: they leave the giver's stock.
3. **Received** when the receiver confirms what arrived: they join the receiver's stock. A part
   that did not arrive is "short".

The state words are "Asked for", "Sent" and "Received" in both apps, and a row names who acts
next ("Pat Marsh to send", "Priya Shah to receive"). The office's groups are "Vans to restock",
"Transfers not received yet" and "Transfers received since Fri 4 Dec"; the phone's are "Transfers
to send", "Transfers to receive", "Transfers sent, not received yet" and "Transfers received".

| Transfer | Parts | Where it is up to |
| --- | --- | --- |
| Warehouse to Van 1 | 2 PVC trap 50 mm | Asked for by Jo Marsh today 9:02 am; sent by Pat Marsh 12:40 pm; Sam receives it on his phone |
| Van 2 to Van 3 | 1 Basin mixer, chrome | Asked for by Priya Shah today 7:50 am from her phone; Dale Nguyen to send |
| Warehouse to Van 2 (Van 2's load list) | Ceramic disc cartridge 35 mm 2, Flexi hose 450 mm 3, Mini cistern cock 15 mm 1, PTFE tape 1 (4 parts, 7 items) | Asked for by Jo Marsh today 9:14 am; sent by Pat Marsh 12:40 pm; Dale Nguyen to receive |
| Warehouse to Van 1 (asked from the phone) | Cistern inlet valve 2, Flexi hose 300 mm 3, Mini cistern cock 15 mm 2 (3 parts, 7 items) | Asked for by Sam Okafor today 11:50 am; sent by Pat Marsh 1:15 pm; received 4:05 pm, 1 Flexi hose 300 mm short |
| Van 1 to Van 3 | Copper tube 15 mm 1, Copper tube 20 mm 1 | Started and sent by Sam Okafor today 4:10 pm; Priya Shah to receive |
| Friday loads, Fri 4 Dec, sent by Pat Marsh | to Van 1: 7 parts, 19 items; to Van 2: 9 parts, 24 items; to Van 3: 6 parts, 14 items | Received 2:05 pm, 2:10 pm, 2:40 pm |

Vans to restock this morning (used since the Friday load): Van 1, 1 part, 1 item (Flexi hose
450 mm 1; its PVC trap 50 mm is not on the load list, because 2 were asked for at 9:02 am as a
transfer); Van 2, 4 parts, 7 items; Van 3, 2 parts, 2 items: 10 items in all. The office's
New transfer example is Van 3 to Van 2, 1 Pressure limiting valve 500 kPa (asking for 2 is
refused: Van 3 has 1).

**Stocktakes.** Pat counts on Fridays. Finishing a stocktake sets the place's stock to what was
counted, and the office checks each difference (write off, add to a job, count again). The words
are "Stocktakes not finished", "Stocktakes finished", "1 short", "2 over", "Recorded 2, counted
1".

| Place | Counted | Result |
| --- | --- | --- |
| Van 3 | Fri 4 Dec, 3:10 to 3:35 pm, Pat Marsh | 15 parts, 2 differences to check: Copper tube 15 mm 1 short (recorded 2, counted 1, $21.60 at cost), PTFE tape 2 over (recorded 8, counted 10, $1.90) |
| Van 1 | Started Fri 4 Dec, 3:40 pm, Pat Marsh; not finished | 11 of 16 parts counted, all as recorded. Left: PTFE tape, PVC pipe 100 mm, PVC trap 50 mm, Tap washers 12 mm, Tempering valve 15 mm. Pat finishes it on his phone today at 3:52 pm: PTFE tape 1 short (recorded 6, counted 5), PVC trap 50 mm 1 over (recorded 0, counted 1) |
| Van 2 | Fri 27 Nov, 2:50 to 3:25 pm, Pat Marsh | 15 parts, 3 differences, all checked on Mon 30 Nov by Jo: Flexi hose 300 mm 2 short, written off $14.80; Mini cistern cock 1 short, added to a job $11.20 (Leaking toilet stop tap, 12 Constitution Road); PTFE tape 3 short, written off $2.85 |
| Warehouse | Fri 30 Oct, Pat Marsh and Dan Marsh | 17 parts, no differences |

**Deliveries.** Suppliers: Reece (Marrickville) and Tradelink.

| Supplier | Order | When |
| --- | --- | --- |
| Reece | 4468102, 12 parts (with 12 PVC trap 50 mm and Flexi hose 450 mm) | Received Thu 3 Dec, 10:05 am by Pat Marsh |
| Tradelink | SO-87950, 6 parts (with Tempering valve 15 mm) | Received Thu 19 Nov by Pat Marsh |
| Reece | 4471920, 9 parts: Flexi hose 300 mm 20, Flexi hose 450 mm 20 (18 arrive, 1 damaged), Mini cistern cock 15 mm 10, Ceramic disc cartridge 35 mm 12, Cistern inlet valve 6, Cistern outlet valve 6, PTFE tape 24, Tap washers 12 mm 4, Electric hot water unit 250 L 2 | Due today; received by Pat at 1:50 pm |
| Tradelink | SO-88213, 4 parts | Due Thu 10 Dec |
| Reece, not on an order | Docket D-20931: Tempering valve 15 mm 2, Pressure limiting valve 500 kPa 2 | The "delivery that is not listed" |

**Parts used, by job** (a stock movement names a job that is in the week below or here)

| When | Who, from | Part | Job |
| --- | --- | --- | --- |
| Today, 2 to 4 pm window | Sam, Van 1 | Cistern inlet valve 1, PTFE tape 1 | Replace toilet inlet valve, 70 Palace Street, Petersham (Zoe Hartley). The job the phone's `use-part` is drawn on |
| Mon 7 Dec, 8:10 am | Sam, Van 1 | PVC trap 50 mm 2 (Van 1 had its minimum of 2 after the Friday load, so it has none now) | Replace kitchen mixer, 14 Norton Street, Leichhardt |
| Thu 3 Dec, 1:50 pm | Priya, Van 3 | Copper tube 15 mm | Leaking copper pipe under the laundry tub, 104 Illawarra Road (M-2259) |
| Wed 2 Dec, 11:40 am | Dale, Van 2 | PVC trap 50 mm 1 (Van 2 then received 2 from the Warehouse on Fri 4 Dec and has 3) | Blocked laundry tub, 12 Constitution Road, Dulwich Hill |
| Wed 2 Dec | Priya, Van 3 | | Replace kitchen isolation valves, 12 Constitution Road (M-2261) |
| Tue 1 Dec | Priya, Van 3 | | Gas heater service, Corner Bakehouse, 301 King Street |
| Thu 26 Nov, 10:15 am | Priya, Van 3 | Copper tube 15 mm | Burst pipe in the garden, 2/9 Livingstone Road, Petersham |

## Visits to arrange, and the week

**Visits to arrange is one list,** the same rows in `arrange-access`, `book-visit` and
`schedule` option C, in this order: "Client not contacted" (Jack Morrison, Amy Tran, Chloe
Davies, Karen Whitfield), "Client texted, no answer yet" (Sofia Rossi), "No answer after two
tries" (Mohammed Aziz, "Client not answering"), "Time agreed, visit to book" (Grace O'Neill, Leo
Marchetti). A row is the client's name, "address · what is wrong", and one fact of where contact
is up to. Over it: "8 visits to arrange. 4 clients have not been contacted, 2 have agreed a time,
and Mohammed Aziz has not answered twice."

- **A text to a client names no technician** ("Can we come…"): the crew is chosen at booking.
- **104 Illawarra Road has one visit on Thursday.** M-2270 is booked Thu 10 Dec, 12 to 2 pm with
  Priya. For M-2284 Jo offered Wed 9 Dec 12 to 2 pm (Mon 3:20 pm); Grace works Wednesdays and
  asked for Thursday (Mon 6:02 pm); Jo offered the visit already booked there (today 8:30 am);
  Grace agreed (today 8:41 am). "Book Thu 10 Dec, 12 to 2 pm" puts M-2284 into Priya's visit (45
  min more, 1 h 30 min in all). `move-visit` is drawn after that booking; `schedule` before it.
- Leo Marchetti agreed Wed 9 Dec, before 7 am, by phone with Jo on Mon 7 Dec; it is gas work.
- The refusal in `book-visit`: Dan Marsh booked Priya at 18 Gordon Street, Petersham for Thu 10
  Dec, 12 to 2 pm at 9:14 am.
- A time worked out from where a van is now reads "About 12:55 pm"; a recorded or planned time
  reads plainly.
- Today at 11:30 am Sam is still at 44 Edgeware Road, Enmore (on site since 7:00 am, 1 h 30 min
  over), and his Annandale visit's window ends at 12 pm.

**The week of Monday 7 December** (50 visits; the customer jobs are invented to fill it; the
source is the scheduling build's `data.mjs`)

**Mon 7 Dec**

| Who | Window | Where | What | Length | Licence | Client |
| --- | --- | --- | --- | --- | --- | --- |
| Sam | 7 to 9 am | 14 Norton Street, Leichhardt | Replace kitchen mixer | 1 h | Plumber | Julia Bianchi |
| Sam | 10 am to 12 pm | 6/30 Stanmore Road, Stanmore | No hot water, look and quote | 45 min | Plumber | Lucy Fraser (WO-48177) |
| Sam | 12 to 2 pm | 52 Johnston Street, Annandale | Gas heater service | 1 h | Gasfitter | Peter Walsh |
| Sam | 2 to 4 pm | 7 Wigram Road, Glebe | Leaking toilet cistern | 45 min | Plumber | Hui Min Lee |
| Dale | 7 to 9 am | 3/41 Wardell Road, Dulwich Hill | Garden tap leaking at the wall | 1 h | Plumber | Amy Tran (M-2266) |
| Dale | 9 to 11 am | 29 Addison Road, Marrickville | Blocked stormwater drain | 1 h 30 min | Plumber | Tony Greco |
| Dale | 12 to 2 pm | 11 Homer Street, Earlwood | Replace laundry tub and taps | 2 h | Plumber | Maria Kostas |
| Priya | 7 to 9 am | 63 Wilson Street, Newtown | Install gas cooktop | 1 h 30 min | Gasfitter | Ben Carter |
| Priya | 10 am to 12 pm | 20 Swanson Street, Erskineville | Dripping shower | 45 min | Plumber | Aisha Rahman |
| Priya | 12 to 2 pm | 4 May Street, St Peters | Hot water unit service | 1 h | Gasfitter | Declan O'Brien |
| Priya | 2 to 4 pm | 81 Unwins Bridge Road, Sydenham | Replace outdoor tap | 30 min | Plumber | Rosa Delgado |

**Tue 8 Dec**

| Who | Window | Where | What | Length | Licence | Client |
| --- | --- | --- | --- | --- | --- | --- |
| Sam | 7 to 9 am | 44 Edgeware Road, Enmore | Replace hot water unit, 250 L | 3 h | Plumber | Nick Papadakis |
| Sam | 10 am to 12 pm | 9 Trafalgar Street, Annandale | Leaking shower mixer | 1 h | Plumber | Emma Sutherland |
| Sam | 12 to 2 pm | 31 Balmain Road, Leichhardt | Gas heater not lighting | 1 h | Gasfitter | Frank Romano |
| Sam | 2 to 4 pm | 70 Palace Street, Petersham | Replace toilet inlet valve | 30 min | Plumber | Zoe Hartley |
| Dale | 7 to 9 am | 5 Holden Street, Ashfield | Bathroom rough-in | 4 h | Plumber | Hartley Homes |
| Dale | 12 to 2 pm | 19 Edwin Street, Croydon | Blocked kitchen sink | 1 h | Plumber | Wei Chen |
| Dale | 2 to 4 pm | 2 Lackey Street, Summer Hill | Replace two flexi hoses | 45 min | Plumber | Sandra Mitchell |
| Priya | 7 to 9 am | 27 Unwins Bridge Road, Tempe | Gas leak at the meter | 1 h | Gasfitter | Paul Ioannou |
| Priya | 9 to 11 am | 8 Calvert Street, Marrickville | Replace kitchen tap | 45 min | Plumber | Linh Pham |
| Priya | 10 am to 12 pm | 55 Beach Road, Dulwich Hill | Blocked toilet | 45 min | Plumber | Owen Gallagher |
| Priya | 2 to 4 pm | 40 William Street, Earlwood | Gas hot water service | 1 h | Gasfitter | Helen Tsoukalas |

**Wed 9 Dec**

| Who | Window | Where | What | Length | Licence | Client |
| --- | --- | --- | --- | --- | --- | --- |
| Sam | 7 to 9 am | 5 Station Street, Tempe | Replace garden tap | 45 min | Plumber | Bill Hooper |
| Sam | 8 to 10 am | 88 Marion Street, Leichhardt | Blocked kitchen sink | 1 h | Plumber | Chloe Davies (BH-11885) |
| Sam | 9 to 11 am | 15 Crystal Street, Petersham | Gas heater service | 45 min | Gasfitter | Margaret Doyle |
| Sam | 9 to 11 am | 77 Wilford Street, Newtown | Blocked toilet | 45 min | Plumber | James Whitlock |
| Sam | 12 to 2 pm | 9 Australia Street, Camperdown | Install gas cooktop | 1 h 30 min | Gasfitter | Priscilla Yeo |
| Dale | 7 to 9 am | 12 Canonbury Grove, Dulwich Hill | Replace toilet suite | 1 h 30 min | Plumber | Alan Reeves |
| Dale | 9 to 11 am | 60 Canterbury Road, Lewisham | Blocked sewer, jet clean | 1 h 30 min | Plumber | Teresa Vella |
| Dale | 10 am to 12 pm | 27 Cavendish Street, Stanmore | Replace tempering valve | 1 h | Plumber | Arjun Mehta (0431 555 862) |
| Dale | 12 to 2 pm | 31 Elizabeth Street, Ashfield | Replace kitchen mixer | 1 h | Plumber | Stavros Nikolaou |
| Priya | 8 to 10 am | 140 Victoria Road, Marrickville | Gas hot water service | 1 h | Gasfitter | Thanh Le |
| Priya | 10 am to 12 pm | 3 Erskineville Road, Erskineville | Gas bayonet for a heater | 1 h | Gasfitter | Molly Jensen |
| Priya | 10 am to 12 pm | 8 Smith Street, Summer Hill | Leaking kitchen tap | 45 min | Plumber | Fiona Clarke |

**Thu 10 Dec**

| Who | Window | Where | What | Length | Licence | Client |
| --- | --- | --- | --- | --- | --- | --- |
| Sam | 7 to 9 am | 6 Dalhousie Street, Haberfield | Replace gas hot water unit | 3 h | Gasfitter | Carlo Ferrante |
| Sam | 12 to 2 pm | 90 Liverpool Road, Ashfield | Replace toilet suite | 1 h 30 min | Plumber | Ruth Abrams |
| Dale | 7 to 9 am | 33 Audley Street, Petersham | Replace basin waste | 45 min | Plumber | Gary Nolan |
| Dale | 9 to 11 am | 12 Victoria Street, Lewisham | Leaking relief valve | 45 min | Plumber | Elena Marin |
| Dale | 12 to 2 pm | 101 Denison Road, Dulwich Hill | Replace toilet cistern | 1 h 30 min | Plumber | Tim Hadley |
| Priya | 10 am to 12 pm | 16 Garners Avenue, Marrickville | Gas hot water service | 1 h | Gasfitter | Voula Stamos |
| Priya | 12 to 2 pm | 104 Illawarra Road, Marrickville | Replace shower head and arm | 45 min | Plumber | Grace O'Neill (M-2270) |
| Priya | 2 to 4 pm | 3 Railway Road, Sydenham | Gas bayonet for a heater | 1 h | Gasfitter | Kevin Tran |

**Fri 11 Dec**

| Who | Window | Where | What | Length | Licence | Client |
| --- | --- | --- | --- | --- | --- | --- |
| Sam | 7 to 9 am | 28 Darling Street, Balmain | Gas leak, find and repair | 1 h 30 min | Gasfitter | Harbour Cafe |
| Sam | 10 am to 12 pm | 5 Evans Street, Rozelle | Replace kitchen mixer | 45 min | Plumber | Sophie Laurent |
| Sam | 12 to 2 pm | 66 Marion Street, Leichhardt | Leaking shower | 1 h | Plumber | Dom Russo |
| Dale | 7 to 9 am | 5 Holden Street, Ashfield | Bathroom fit-off | 4 h | Plumber | Hartley Homes |
| Dale | 12 to 2 pm | 4 Young Street, Croydon | Replace outdoor tap | 30 min | Plumber | Mei Wong |
| Priya | 8 to 10 am | 12 Australia Street, Newtown | Gas cooktop service | 1 h | Gasfitter | Ana Lima |
| Priya | 10 am to 12 pm | 150 Enmore Road, Enmore | Blocked basin | 45 min | Plumber | Jordan Blake |
| Priya | 12 to 2 pm | 9 Princes Highway, St Peters | Hot water unit service | 1 h | Gasfitter | Mick Dunne |
