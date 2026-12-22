# Tradies: the screen-by-screen walkthrough

Written 22 December 2026 on branch `timoconnellaus/tradies-walkthrough`, from `main` at `b9d2baef5`.
Mock-ups and recordings only. No product code was changed.

The owner walks through Tradies one flow at a time, by voice, watching recordings that loop on the
TV. For each flow he gives changes, the mock-up and its recordings are updated, and he approves it
before the next. This page is the order, and for every screen what may not make sense.

## The owner's direction, 22 December

Given by voice during the walkthrough, and applied to everything below.

1. **Tradies is for every trade**, not one plumbing business: electricians, plumbers, builders,
   painters, landscapers and the rest. It has to work all the ways they work. Each business picks
   its own way through defaults and settings. No question is held for "the first customer".
2. **Customer jobs are priced every usual way**: call-out fee and hourly rate with no quote, a
   fixed price for a common job, and a written quote the customer accepts before work starts.
   Deposits, payments in stages and variations too.
3. **The office can mark a job urgent.**
4. **"A real estate work order arrives" is approved as drawn.** The Work orders list keeps its six
   groups.
5. **The Build link is off** for Tradies.

What this changed here: flow 1 is redrawn (below), the Build link is gone from every screen, and
every question that was marked for the first customer now has a default, and a setting where
businesses differ. Only product choices are left for the owner; they are listed at the end.

## How it is set up

- **13 flows, 13 click-throughs.** Each click-through is one page under
  `.kim/mockups/trade/walkthrough/`, made from the trade mock-up pages already on `main` (the 367
  pages under `.kim/mockups/trade/`), so the screens are the ones the code draws.
- **Screens no page draws yet** (a quote, a customer's job, the new settings) are made from the
  same pages' own parts: `.kim/walkthrough/trade/dom.mjs` takes a page, and moves, copies and
  rewords its rows, fields and cards in a browser. Nothing is styled by hand. They are pictures of
  what to build, not built screens, and each is marked **Drawn 22 Dec** below.
- **The strip across the top** of a click-through is not part of the product. It names the flow and
  the screen, and its numbers jump to a screen. Buttons and rows on the screen go where the real
  ones would. The arrow keys step through the screens; Page Down scrolls an open panel.
- **To change a screen:** for words, add the change to that screen's `edits` in
  `.kim/walkthrough/trade/flows.mjs` (the words to find, the words to put). For more than words,
  give the screen a `dom` function in `dom.mjs`. Then `node .kim/walkthrough/trade/build.mjs
  --check`, then `kim record <the click-through>`, then `kim library`.
- **Recordings** are in `.kim/recordings/trade/walkthrough/<flow>/`. The steps are in git; the
  videos are made again with `kim record <mockup>` in another checkout.
- The screens are the desk width (1280). Every office screen also has a phone and a dark page
  under `.kim/mockups/trade/`; they are not in this walkthrough.

**The marks on each line**

- **Tim**: a product choice only the owner can make. All of them are gathered at the end.
- **Set**: settled here, with the default the product ships with and, where businesses differ,
  the setting that changes it. These were the questions held for the first customer. A default is
  my judgement unless the line names where it came from.
- **Fault**: wrong in the mock-up as drawn. It can be fixed without asking.
- **Missing**: no screen is drawn for it.
- **Drawn 22 Dec**: changed in the click-through after the owner's direction.

## How trade businesses work, and where that came from

The product has to cover each row. "Research" means I read it; "judgement" means I decided it.

**Sources.** The owner's own market list of 19 job-management products, dated 3 December 2026
(`Tradie market feature list.pdf`; it covers Simpro, AroFlo, Fergus, Tradify, ServiceM8, Ascora,
Uptick, Joblogic, Commusoft, Jobber, Housecall Pro, ServiceTitan and others). The repo's
`docs/domains/trades.md`. Web pages read on 22 December 2026:
[Choice on call-out fees](https://www.choice.com.au/home-improvement/building-and-renovating/renovating/articles/tradie-call-out-fees),
[WA Consumer Protection on estimates, quotes and deposits](https://consumerprotection.wa.gov.au/estimates-quotes-and-deposits),
[AroFlo on pricing](https://aroflo.com/blog/pricing-strategies-for-tradies-in-australia),
[NSW on residential building contracts](https://www.nsw.gov.au/housing-and-construction/building-or-renovating-a-home/preparing/contracts),
[QBCC on deposits and progress payments](https://qbcc.qld.gov.au/home-owner-hub/build-renovate/contracts-payments/deposits-progress-payments),
[NSW on payment claims](https://www.nsw.gov.au/housing-and-construction/compliance-and-regulation/security-of-payment-for-construction-contractors/making-a-payment-claim),
[NSW on electrical compliance certificates](https://www.nsw.gov.au/housing-and-construction/compliance-and-regulation/electricians/electrical-standards-rules-and-notes/when-to-submit-a-certificate-of-compliance-for-electrical-work-ccew),
[SA on certificates of compliance](https://www.sa.gov.au/topics/energy-and-environment/safe-energy-use/certificates-of-compliance),
[Smart Service](https://www.smartservice.com/industry/painting-contractor-software) and
[Workiz](https://www.workiz.com/features/multi-day-project-management/) on jobs that run for days.
The vendor pages are marketing; I used them only for what a feature is, not for how good it is.

### Who the work is for

| Way | Who works this way | Came from |
| --- | --- | --- |
| A person or business asks for the work and pays for it | Every trade. For many it is all their work | Research: every product starts from customer, site and contact |
| Another business orders the work on a place it looks after, with its own order number, and pays or passes the bill on | Real estate agencies, strata managers, facilities managers, insurers, builders who subcontract | Research: the market list ("billing party separate from customer", "work orders read from real-estate, strata or facilities emails") |
| A spending limit the trade may not pass without asking | Agencies and facilities managers | Research: "not-to-exceed limits" (Uptick, BuildOps, Simpro in part) |
| The person on site is not the one who pays (a tenant, a site supervisor, a shop manager) | Any work ordered by another business | Research: Commusoft keeps landlord, agent and work address apart |

Judgement: a business with no work of the second kind never sees Work orders, limits, tenants or
landlords. It sees one list called Jobs. A business that has it names the kind it deals with at
set-up (agencies, builders, strata, insurers), and the words on the screens follow.

### How a job runs

| Way | Who works this way | Came from |
| --- | --- | --- |
| One visit: turn up, fix it, charge | Plumbers, electricians, locksmiths, appliance and air-conditioning repair | Research: "service jobs" in every product |
| Look first, quote, then do it, often over several visits | Installs, renovations, most electricians and plumbers some of the time | Research: "site visit to quote" (Simpro, Fergus, Jobber) |
| A project over days or weeks, the crew on one site all day, in stages | Builders, painters, landscapers, bathroom and kitchen renovators | Research: "service jobs vs project jobs", phases and stages (Simpro, AroFlo, Fergus); Smart Service and Workiz book one job across days |
| The same work every month or year | Gas and air-conditioning servicing, garden maintenance, test and tag, fire inspections | Research: recurring jobs in all 19 products |
| An emergency, now or after hours | Plumbers, electricians, locksmiths, glaziers | Research: after-hours rates are commonly charged (Choice; rate guides) |

### How it is priced and paid

| Way | What it is | Came from |
| --- | --- | --- |
| Call-out fee, then by the hour, plus materials | No quote. Some include the first 15 to 60 minutes in the call-out | Research: Choice; AroFlo ("hourly suits work where finding the fault sets the scope") |
| Fixed price for a common job | One price from the business's price list | Research: flat-rate price books (Simpro, ServiceTitan, FieldEdge) |
| Written quote accepted before work starts | A fixed price that cannot change once accepted; it can carry an expiry date | Research: WA Consumer Protection; online acceptance is in all 19 products |
| Estimate | A likely cost, not a fixed one, with a point where the customer is asked before going further | Research: WA Consumer Protection; AroFlo |
| Deposit when the quote is accepted | Taken off the last invoice | Research: Fergus, AroFlo, ServiceM8, Jobber, Joblogic. The law caps it for home building work: 10% in NSW; in Queensland 10% or 5% by contract size and 20% at $3,300 or under; in WA 6.5% for $7,500 to $500,000 |
| Payments in stages | An invoice at each stage, by amount or per cent | Research: progress claims (Simpro, Ascora, AroFlo). QBCC: each payment must match the work done |
| Variation | Extra work found or asked for after the quote, priced and accepted before it is done | Research: Simpro, AroFlo, Fergus. Consumer guides say to agree extras in writing first |
| After-hours and weekend rates | A higher call-out and hourly rate | Research: rate guides (commercial sites, so the figures are rough) |
| A customer's own rates and terms | An agency or builder with agreed rates, a limit and payment terms | Research: Fergus, AroFlo, Joblogic |
| Pay on the spot | Card on the phone when the job is done | Research: Tap to Pay is listed as standard in the market list |
| On account | Invoice with terms, a statement, reminders | Research: every product |
| Retention, and payment claims to a builder | Money held until the end of a subcontract; claims under security of payment law | Research: Simpro, AroFlo; NSW payment claim rules. Judgement: later, not the first version |

Judgement: the first six rows and the variation are in the mock-up now (flow 1 and Jobs settings).
After-hours rates and a customer's own rates are settings to draw. Estimates, pay on the spot,
retention and payment claims are listed under "What is missing altogether".

### Who does the work, and what they carry

| Way | Who works this way | Came from |
| --- | --- | --- |
| An office books and a crew does the work | Businesses of about 4 and up | `docs/domains/trades.md` |
| One person does everything from a phone | Sole traders, the largest group by number | Judgement, from how Tradify, ServiceM8 and Jobber are sold |
| A qualified person with an apprentice | Plumbers, electricians | `docs/domains/trades.md` |
| A crew of three or four on one site | Builders, painters, landscapers | Research: Smart Service, Workiz |
| Subcontractors do part of it | Builders, and any trade for another trade's part | Research: the market list (contractor work orders, licences and insurance with expiry dates) |
| Stock in a warehouse and vans | Plumbers, electricians, air-conditioning | Research: Simpro, AroFlo |
| Little or no stock; materials bought for each job | Painters, landscapers, builders, sole traders | Judgement; purchase orders and supplier invoices per job are standard in the market list |
| A licence for a kind of work | Gas, electrical, refrigerant, waterproofing, asbestos and others, by state | `docs/domains/trades.md` |
| A certificate after the work | Electricians in NSW give a certificate within 7 days with a copy to the customer; SA asks for one after electrical, gas or plumbing work | Research: NSW and SA government pages |

## The settings that let each business choose

One place for the choices above. The default is what a new business starts with. All of it is my
judgement except where the table above gives a source for the choice existing at all.

| Setting | Default | Other choices | Flows |
| --- | --- | --- | --- |
| The trade, chosen at set-up | None; it is asked | Plumbing, electrical, air-conditioning, building, painting, landscaping, other. It brings a starter list of types of work, licences and the word for the people who do the work | All |
| What the people who do the work are called | From the trade ("plumber", "electrician") | Any word; "technician" where none fits | 2, 3, 4, 13 |
| Work ordered by other businesses | Off | On, with the kind: agencies, strata, builders, insurers, facilities. Turns on Work orders, limits, and the people on a job other than the customer | 1, 2, 5, 6, 7, 13 |
| How a type of work is priced | Call-out, then by the hour | Fixed price; quote first. The office can change it on one job | 1, 6, 13 |
| Call-out fee, what it includes, hourly rates | Call-out with the first half hour | First 15, 30 or 60 minutes, or none; a rate for each kind of person | 1, 6, 13 |
| After-hours rates | Off | A call-out and hourly rate, and the hours they apply | 1, 6, 13 |
| A quote is valid for | 30 days | 7, 14, 60, 90 days | 1 |
| Deposit when a quote is accepted | 10% | None, 5%, 20%, 30%, 50%, or an amount. The page says what the law caps it at for home building work in the business's state | 1, 6 |
| Payments in stages | Off: one invoice at the end | Stages by per cent, set on the quote | 1, 6 |
| Work not on the quote | Waits until the customer accepts it | Goes ahead and is flagged | 1, 5 |
| Urgent | Off on a new job | On: first in its group, marked on the schedule and on the crew's phone | 1, 2, 3, 4 |
| First contact to arrange a time | Text | Call, email, or none (book straight away) | 1, 2 |
| A visit's window | 2 hours | 1 or 4 hours, morning or afternoon, an exact time, a whole day | 2, 3, 8 |
| Texts name the person coming | Off | On | 2, 3, 4 |
| Tell the customer when only the crew changes | Off, unless texts name the person | On | 3 |
| A job report before the invoice | On for businesses that order work, off for customers | Set for each such business | 6 |
| Who an invoice is made out to, for work ordered by another business | The owner, care of the business | The business itself; the owner directly | 6, 7 |
| An invoice may go over the approved amount by | Nothing | 5%, 10%, or an amount | 5, 6 |
| How an invoice is paid | Bank transfer and a card link | Either alone; card on the phone on site | 6, 7 |
| Statements | On request | Monthly to every business that owes | 7 |
| Route planning | Off | On: plan every crew's run for a day | 3, 4, 8 |
| Stock | Off | On, with the business's own stock places (a warehouse, vans, a shed) | 4, 9, 10, 11 |
| The stock a stocktake finds | Set at once, differences listed to check | Changed only after the office checks | 9, 11 |
| Counting | Without seeing the recorded number | With it shown | 11 |
| Hours | Usual hours for each person, and the exceptions | A roster of shifts, for on-call and shift work | 12 |
| Who records time | Everyone on a crew | Set for each person | 12 |

## The order

| # | Flow | Who | Recordings |
| --- | --- | --- | --- |
| 1 | Work comes in: work orders and customer jobs | Office | A real estate work order arrives · Type in a work order · Customer jobs · Add a customer job · Send a quote · A variation on a quoted job |
| 2 | Arrange a time and book the visit | Office | Text a tenant for a time · The tenant is not answering · Book the visit · A gas job needs a gasfitter · Someone else booked the crew first |
| 3 | The week, and moving a visit | Office | The week by person · A tenant asks to move a visit · The job before ran over · Someone is off sick |
| 4 | The crew's day on the phone | Crew | Sam's day on the phone · Use a part on a job · Running late · The office adds a visit |
| 5 | A job goes over the spending limit | Office | Ask the agency to go over the limit · Chase an approval · Booking is refused until the agency answers |
| 6 | Job report and invoice | Office | Send the job report · Send the invoice · The invoice waits for its job report · The invoice is over what the agency approved |
| 7 | Getting paid, and chasing an agency | Office | Record a payment · Chase an overdue agency · Add an agency |
| 8 | Plan tomorrow's runs | Office | Plan tomorrow's runs · Move a visit to another van · A visit that fits no run |
| 9 | Stock in the office | Office | Find a part across the warehouse and vans · Restock a van · Ask for more than a van has · Check a stocktake difference |
| 10 | Stock in the van | Crew | Receive parts into the van · Send parts to another van · Ask the warehouse for parts |
| 11 | The storeperson's phone | Storeperson | Load a van from the warehouse · Receive a delivery · Count a van · The warehouse's stock on the phone |
| 12 | The team: roster, timesheets, time off | Office | Add a shift · Approve a timesheet · Approve time off · A shift on a TAFE day is refused |
| 13 | Properties and the settings pages | Office | A property and its repeat fault · Jobs settings · Stock settings · Team settings |

Flows 1 to 7 are one job from the agency's email to the money in the bank, in the order the office
meets them. Route planning (8) and stock (9 to 11) are two of the four first features and come
after, because a job can be run without them. The team and the set-up pages are last.

## On every screen

These are not repeated under each screen.

1. **The top bar has Today, Build and Ask AI.** They come from the platform. Does a plumber's office
   see Build? What is Today for a trade business? Neither is drawn for Tradies. **Tim**
2. **"Across the business" (People, Payments, Reports, Settings) is in every menu and none of the
   four is drawn for Tradies.** Agencies is meant to be under People. **Tim**
3. **Properties under Jobs, Agencies under People, and the tab name "Customer jobs" are not agreed.**
   **Tim** (the overnight write-up's decision 9)
4. **The Schedule tabs read "Week", "Day by person" and "To arrange".** The design's own notes say
   "Week by person", "Day by van" and "Visits to arrange", and the page under "To arrange" is titled
   "Visits to arrange". One set of names is needed. **Tim**
5. **The same job changes between screens of one flow.** The pictures were drawn one at a time, so
   the visit you open is not always the one that moves. Each case is noted where it happens. **Fault**
6. **A sent text or email shows "Undo".** It is held for 5 seconds and then goes. The message says
   "sent" while it is still held. **Customer 19**
7. **Nothing is drawn for a text that comes back from a tenant** as it arrives: no count, no mark
   on the row, no notification. The replies only show once the visit is opened.
8. **Texts are not real yet** (a stand-in provider), work orders cannot arrive by email yet, and
   invoices cannot be emailed or paid online yet. The screens show all three as working.

---

## 1. A work order arrives

Click-through: `.kim/mockups/trade/walkthrough/01-a-work-order-arrives.html`

Recordings: **A real estate work order arrives** · **Type in a work order** · **Customer jobs**

**Jobs home** (`jobs-home/jobs-home`)
- The first group is "New work orders" here and "Order received" on the list. Which word? **Customer 2**
- "Approval asked, no answer yet" here is "Waiting on agency" on the list: two names for one group. **Fault**
- Is this what the office wants to see first each morning: new orders, approvals, tenants not answering, reports and invoices to send, overdue invoices? **Customer 56**
- Nothing on the page can be pressed except the rows. There is no "New work order" here.
- Four counts sit above the same four lists. Are the counts needed as well as the lists? **Tim**

**Work orders** (`work-orders/work-orders`)
- Six groups, one for each step. Is that how the office thinks of it, or is it too many? **Tim**
- "Limit $500" is on every row. Wanted there, or only when a quote goes over? **Customer 4**
- No search, and no way to see one agency's work orders only.
- A work order whose tenant agreed a time sits in "Ready to book". Right place? **Customer 3**

**Check a work order that came by email** (`work-orders/a-work-order-that-came-by-email`)
- How do work orders reach the first customer: email from the agency's system, a call, a portal? The whole screen rests on email. **Customer 1**
- The row looks the same in the list before and after it is checked. Nothing says "check this one". **Fault**
- "Not a work order": what happens to the email then? Nothing is drawn.
- The spending limit was not in the email, so the agency's usual limit is used. Is that safe, or should the office have to type it? **Tim**
- Nothing shows the email itself, only one line of its subject. Should the office be able to read the whole email here? **Tim**

**A new work order, open beside the list** (`work-orders/a-new-work-order-open-beside-the-list`)
- The panel goes straight to texting the tenant. Is that always the next step, or does the office sometimes ring, or book without asking? **Customer 13**
- "Sam is in Newtown that morning": the two times are suggested from where the crews will be. Nothing behind this exists yet. **Tim**
- The text names no technician. Right? **Customer 14**
- "Open work order" is the second button, but the full work order page drawn is a different job (flow 5). **Fault**

**Tenant texted, with undo** (`work-orders/tenant-texted-with-undo`)
- The row moves to "Waiting on tenant" and the message says "Text sent". See "On every screen" 6.

**New work order, typed in** (`work-orders/new-work-order-typed-in`)
- "Search an address": what if the property is new? The form to add a property is a different screen (flow 13).
- The same form serves "typed in from a call or an email". Is anything asked on a call that is not on this form (who rang, how urgent)? **Customer 1**
- No field for how urgent the job is. Agencies often mark a job urgent. **Tim**

**Customer jobs** (`customer-jobs/customer-jobs`)
- The tab name is not agreed. **Tim**
- Three groups here, six for work orders. A customer job has no "texted, waiting" step drawn.
- "New customer job" has no form drawn. **Fault** (missing)
- No quote anywhere. A householder usually gets a price before the work. **Tim**

**No work orders yet** (`work-orders/no-work-orders-yet`)
- One line of text. Nothing tells a new business how to get work orders coming in by email. Setting that up is not drawn anywhere. **Tim**

---

## 2. Arrange a time and book the visit

Click-through: `.kim/mockups/trade/walkthrough/02-arrange-a-time-and-book.html`

Recordings: **Text a tenant for a time** · **The tenant is not answering** · **Book the visit** · **A gas job needs a gasfitter** · **Someone else booked the crew first**

**Visits to arrange** (`arrange-access/visits-to-arrange-no-visit-open`)
- This is the third tab of Schedule. The same tenants are also rows on Work orders. Two lists of the same work: which one does the office work from? **Tim**
- The groups here say "Not contacted", "Texted, no answer yet"; Work orders says "Order received", "Waiting on tenant". Two sets of words for the same steps. **Fault**
- Tenants and customers are mixed in one list (Karen Whitfield and Leo Marchetti are customers). Right? **Tim**

**A tenant not contacted yet** (`arrange-access/client-not-contacted`)
- The same panel as in flow 1, reached a second way. A duplicate, or two doors to one room? **Tim**
- A window is offered, not a time, by text first. Right? **Customer 13**
- After "Send text" nothing is drawn for this tenant (no "sent" state for Amy). **Fault** (missing)

**Texted, no answer yet** (`arrange-access/client-texted-no-answer-yet`)
- A second text is written ready to send. When should it be offered: after a day, two? No rule is shown here (the rule is in Jobs settings: "2 tries"). **Customer 13**

**No answer after two tries** (`arrange-access/no-answer-after-two-tries`)
- The job goes back to the property manager by email. Is two tries the point? **Customer 13**
- "The job is on hold until we hear from you": is there a state called on hold? No group has that name.

**Property manager emailed, with undo** (`arrange-access/property-manager-emailed-with-undo`)
- The count drops from 8 to 7 and the tenant leaves the list. Where does the job sit while the office waits on the property manager? **Tim**

**A tenant who agreed a time** (`arrange-access/visits-to-arrange`)
- The conversation reads oldest first, with the next step under the latest message.
- The tenant's reply is plain words ("Yes that works"). Who decides that means agreed: the office reading it, or the system? **Tim**
- "Offer another time" has no screen drawn. **Fault** (missing)

**Book a visit** (`book-a-visit/book-a-visit`)
- "Grace agreed this by text today at 8:41 am." runs into the word "Crew" under it. **Fault**
- The second work order at an address already booked joins that visit, "45 min more". Right, and is 45 minutes a fair default? **Customer 15**
- "Who is told" is below the fold at laptop height: the office books without seeing who gets a message unless it scrolls. **Tim**
- The technician is not under "Who is told" here, but is when a visit moves. **Customer 20**
- The property manager is emailed when a rental visit is booked. Right? **Customer 16**

**Visit booked, with undo** (`book-a-visit/visit-booked-with-undo`)
- "Grace O'Neill and Nadia Haddad are told in 5 seconds." See "On every screen" 6.
- The next visit to book (Leo Marchetti) opens by itself. Wanted, or should it go back to the list? **Tim**

**A gas job: only a gasfitter can be booked** (`book-a-visit/a-gas-job-only-a-gasfitter-can-be-booked`)
- Dale is listed with "Not licensed for gas work". Show him, or leave him out? **Tim**
- "12 min from the warehouse", "20 min from home in Earlwood": driving times need a map service that does not exist yet. **Tim**

**Refused: the crew was booked a moment ago** (`book-a-visit/refused-the-crew-was-booked-a-moment-ago`)
- A long message. It says what happened and that nobody was told, but not what to do next. **Fault**

**The text did not send** (`arrange-access/the-text-did-not-send`)
- The number is one digit short. The form to fix it is on the same panel. Fine as drawn.

**Booked, but the tenant did not get the text** (`book-a-visit/the-text-did-not-send`)
- The visit stays booked though the tenant does not know. Is that right, or should it be held? **Tim**

**Nobody to contact** (`arrange-access/nobody-to-contact`)
- One line. Fine as drawn.

---

## 3. The week, and moving a visit

Click-through: `.kim/mockups/trade/walkthrough/03-the-week-and-moving-a-visit.html`

Recordings: **The week by person** · **A tenant asks to move a visit** · **The job before ran over** · **Someone is off sick**

**Schedule: the week by person** (`schedule/schedule-week`)
- Liam's row repeats Dale's visits, since he rides with Dale. Two rows for one van. By person, or by van? **Tim**
- A visit shows its window and suburb, not the customer or the address. Enough to plan from? **Tim**
- Visits are pressed, not dragged. The market expects drag and drop. **Tim**
- No map. **Tim** (route planning has no stage)
- "Window ends 12:00 pm" in red on one visit: the only sign that a crew is running late.

**A visit, open** (`schedule/a-visit-open`)
- Dale and Liam are two crew cards, each with "Remove". Can the apprentice be taken off and the visit left with one person? **Tim**
- "Open job" goes to a page that is not drawn for a customer job. **Fault** (missing)
- In the click-through "Move visit" opens a different visit (88 Marion Street), because no move is drawn for this one. **Fault**

**Move a visit: the tenant can't make it** (`move-a-visit/move-a-visit-the-client-cant-make-it`)
- The tenant is told the new time, not asked if it suits. Right? **Customer 17**
- The property manager is emailed again when it moves. Right? **Customer 16**
- Three new times are offered, each with who and how far. Same made-up driving times as booking.

**Visit moved, with undo** (`move-a-visit/visit-moved-with-undo`)
- Back on the week with the visit in its new place. Fine as drawn. "On every screen" 6.

**Schedule: the day, one column per person** (`schedule/b-day-one-column-per-person`)
- The tab says "Day by person"; the notes say "Day by van". Dale and Liam share a column here but not on the week. **Tim**
- "First visit at 07:17", "07:14": 24-hour times here, "7:00 am" everywhere else. **Fault**
- A time worked out from where the van is reads "About 12:55 pm". Or "ETA"? **Customer 21**
- One of Priya's visits has a different customer and job from the week's list. **Fault**

**Move a visit: the job before overran** (`move-a-visit/move-a-visit-the-job-before-overran`)
- The visit goes to another crew inside the same window and the customer is not told. Right? **Customer 18**
- How does the office learn Sam has overrun? Only the red "Window ends" on the week. Nothing asks the office to act.

**The week with someone off sick** (`schedule/someone-is-off-sick`)
- How is someone marked off sick? No screen for it here (it is Time off in flow 12). The two are not joined. **Tim**
- Her visits read "Visit to move" in the grid. Pressing one goes to Visits to arrange.

**Visits to move, crew off sick** (`move-a-visit/someone-is-off-sick-no-visit-open`)
- Booked visits now sit in "Visits to arrange" beside tenants who have not been contacted. One list for two different jobs? **Tim**

**Move a sick crew's gas visit to another gasfitter** (`move-a-visit/someone-is-off-sick-their-visits-to-move`)
- "Customer · not told, the window stays 10 am to 12 pm." Right not to tell them the plumber changed? **Customer 18**
- "Technician, Van 3 · not told, off sick." Fine as drawn.

**Move a sick crew's visit to a later window** (`move-a-visit/move-a-visit-the-crew-is-off-sick`)
- The text says "Our plumber is off sick". Would a business tell a tenant that? **Tim**

**Choosing who goes, on the week** (`schedule/choosing-who-goes-for-a-visit-with-a-time-agreed`)
- A second way to book: pick the crew on the week grid, not in the panel of flow 2. Two ways to do one thing. Keep both? **Tim**

**No visits booked this week** (`schedule/no-visits-booked-this-week`)
- Fine as drawn.

---

## 4. The crew's day on the phone

Click-through: `.kim/mockups/trade/walkthrough/04-the-crews-day-on-the-phone.html`

Recordings: **Sam's day on the phone** · **Use a part on a job** · **Running late** · **The office adds a visit**

For all of this flow:

- **The map is blank.** My day is meant to be the crew's day on a map; the top half of each screen is white in these pages. **Fault**
- **No tabs are drawn.** The crew is meant to have My day, Van stock and Transfers. None of these pages shows them, so there is no way from one to another. **Fault**
- **A sheet that slides up is drawn below the screen** in the 10 phone pages that have one (set a
  number, choose where it goes, enter a count), so their pictures in the library show a grey band
  and no sheet. The click-throughs put the sheet where it belongs. **Fault** (in the pages on `main`)
- **There is no phone app to install yet,** and the owner reviews on Android. These are phone-sized pictures.

**My day, before the first drive** (`crew-app-my-day/my-day-before-the-first-drive`)
- One visit is shown, the next one. The rest of the day is behind "Show the run", which is not on this screen. **Tim**
- "First visit · arrive by 6:27 am" for a window "before 7 am". Where does 6:27 come from? The route plan.
- No way to see the job's history, the work order's limit, or how to get in before driving.

**On the way to a visit** (`crew-app-my-day/on-the-way-to-a-visit`)
- The button is "Send text to Chloe". Is the "on my way" text sent by the crew pressing, or by itself when they start driving? **Tim**
- In the click-through the visit changes from 301 King Street to 88 Marion Street. **Fault**

**Arrived at a visit** (`crew-app-my-day/arrived-at-a-visit`)
- The access note ("Dog in the back yard…") is in a red box. It shows only on arrival. Should the crew see it before driving? **Tim**
- The limit is not shown to the crew. Should a technician know the $300 limit on site? **Tim**

**On site, the visit started** (`crew-app-my-day/on-site-the-visit-started`)
- The only button is "Finish visit". No photos, no notes, no checklist, no parts, no "it costs more than the limit". The job report in flow 6 needs photos and notes from here. **Fault** (missing)
- The screen is the same as "Arrived" but for the button.

**The day done** (`crew-app-my-day/the-day-done`)
- Finishing one visit jumps to the whole day done, because "finish" has no screen of its own. **Fault** (missing)
- "Driving 1 h 10 min, On site 5 h 15 min": does this become the timesheet? Not said. **Tim**

**Running late for a window** (`crew-app-my-day/running-late-for-a-window`)
- "Jo Marsh at the office was told at 10:54 am." Told how? The office screens show nothing for it. **Fault**

**The office added a visit** (`crew-app-my-day/the-office-added-a-visit`)
- A full screen for a change to the run. Does the crew have to accept it, or is it just told? **Tim**

**The run, pulled up** (`crew-app-my-day/the-run-pulled-up`)
- The whole day in order with driving times between. "Runs" is the word. **Customer 22**

**Parts used: none yet**, **Add a part**, **Set the number**, **Part used, with undo**, **Parts used on a job**, **Change or remove a used part** (`crew-app-use-a-part/…`)
- There is no way into "Parts used" from the visit: the on-site screen has no button for it. **Fault** (missing)
- The list is only what is in Van 1. What about a part bought at Reece on the way? **Customer 37**
- Units are "Rolls", "Lengths", "Boxes of 50" under a part. Clear enough?
- The plus and minus buttons are read out as "Decrease undefined" to a screen reader. **Fault**

**More than the van shows** (`crew-app-use-a-part/more-than-the-van-shows`)
- Using more than the van shows is allowed and marks the part to be counted. Or refuse it? **Customer 41**
- The sheet says "None left in Van 1" and still offers "Use 1 on this job". It does not say the part will be marked to be counted. **Fault**

**No signal on the road**, **No signal while using a part** (`crew-app-my-day/no-signal`, `crew-app-use-a-part/no-signal`)
- Parts used are kept on the phone and sent later. Nothing queues them yet. Is that enough for the first customer? **Tim** (decision 7), **Customer 50**

**No visits today** (`crew-app-my-day/no-visits-today`)
- "The office has not sent a run": a crew with no plan sees nothing, even if visits are booked for them. **Tim**

---

## 5. A job goes over the spending limit

Click-through: `.kim/mockups/trade/walkthrough/05-a-job-goes-over-the-limit.html`

Recordings: **Ask the agency to go over the limit** · **Chase an approval** · **Booking is refused until the agency answers**

**A work order waiting on approval, open beside the list** (`work-orders/a-work-order-waiting-on-approval-open-beside-the-list`)
- A second email is written ready. Who decided it is time to chase: the "3 days" rule in Jobs settings. Not said here.
- "Open work order" opens a different job in the click-through (WO‑48177, not M‑2279). **Fault**

**Ask the property manager to go over the limit** (`a-work-order/ask-the-property-manager-to-go-over-the-limit`)
- "Stop and ask Marcus Reid." Who starts this: the technician on site, or the office after the visit? The phone has no way to say "it costs more". **Tim**
- "Helen Zhou is emailed at Inner West Property Co": Helen is the landlord; the email goes to Marcus. **Fault**
- The amount comes from "Sam quoted $1,840". Where did Sam type a quote? Nowhere on the phone. **Fault** (missing)

**A work order waiting on approval** (`a-work-order/work-order-waiting-on-approval`)
- Seven steps across the top (Order, Access, First visit, Approval, Work, Report, Invoice). Every job, or only ones that need approval? **Tim**
- Five tabs: Overview, Visits, Job report, Invoice, History. Visits has no page drawn. **Fault** (missing)
- A long page: order, what was found, visits, report and invoice, and the people. Is everything on Overview needed there?

**A work order's history** (`a-work-order/history`)
- Oldest first. Agreed in the design's notes, not by the owner. **Tim**

**Second email sent, with undo** (`a-work-order/second-email-sent-with-undo`)
- Fine as drawn. "On every screen" 6.

**Refused: the visit would go over the limit** (`a-work-order/refused-the-visit-would-go-over-the-limit`)
- The refusal is a block of words on the work order. Where was the office when it pressed Book? The button is not on this page. **Fault**
- Should an owner be able to go ahead anyway (an emergency, no hot water)? **Tim**

**Approved: the work to book** (`a-work-order/approved-the-work-to-book`)
- "Marcus Reid approved $1,840.00 on Tue 8 Dec, 9:40 am." How does the approval get in: the office reads his reply and presses something? That step is not drawn. **Fault** (missing)
- "Left to spend $0."

---

## 6. Job report and invoice

Click-through: `.kim/mockups/trade/walkthrough/06-job-report-and-invoice.html`

Recordings: **Send the job report** · **Send the invoice** · **The invoice waits for its job report** · **The invoice is over what the agency approved**

**Job report** (`job-report/job-report`)
- The report's own heading says "Tax invoice". **Fault**
- The technician's notes are rewritten into full sentences on the left. Who writes them: the office, or the assistant? **Tim**
- Does every agency want a job report before the invoice, with a photo before and after? **Customer 7**
- Is "Recommendations" the right heading? **Customer 11**
- Three photos, two ticked. The third is left out with no word on why.

**Job report emailed, with undo** (`job-report/job-report-emailed-with-undo`)
- "Make the invoice for $185.00" appears at the top. Fine as drawn.

**Invoices to send** (`agency-invoice/invoices-to-send-no-invoice-open`)
- Tabs "To send", "Unpaid", "Paid"; the pages are titled "Invoices to send", "Unpaid invoices", "Paid invoices". Fine.
- Householders' invoices are in the same list as agencies'. Right? **Customer 10**
- Where does an invoice's amount come from: the technician's parts and time, typed by the office, or a price list? **Tim**

**An invoice to send** (`agency-invoice/invoices-to-send`)
- Made out to the landlord care of the agency, quoting the agency's number. Right for every agency? **Customer 6**
- "Due 7 January 2027, 30 days" from the agency's own terms. **Customer 6**
- Pay by bank transfer only. The first version promises paying online. Agencies or only householders? **Tim**
- "Change the invoice" has no screen. **Fault** (missing)
- Nothing about Xero. Does the invoice go to the accounts package? **Tim**

**Invoice sent, with undo** (`agency-invoice/invoice-sent-with-undo`)
- Fine as drawn.

**An invoice waiting on its job report** (`agency-invoice/an-invoice-waiting-on-its-job-report`)
- The button says "Write the job report". Good: it says what to do.

**Job report: no photo of the finished work** (`job-report/no-photo-of-the-finished-work`)
- The office texts the technician for a photo. Should the phone have asked for it before "Finish visit"? **Tim**

**The email the property manager receives** (`job-report/the-email-the-property-manager-receives`)
- Narrower than the other screens (768). The report is the email itself. Or a PDF attached, which an agency can file? **Customer 7**

**An invoice over the amount the agency approved** (`agency-invoice/an-invoice-over-the-amount-the-agency-approved`)
- Held for $66. Should a small overrun be held, or is there a margin? **Customer 8**
- "Old unit taken away, 1 at $107.73": an odd amount, made up to reach the total. **Fault**

**An invoice over the limit, approved by the agency** (`agency-invoice/an-invoice-over-the-limit-approved-by-the-agency`)
- Fine as drawn.

**No invoices to send** (`agency-invoice/no-invoices-to-send`)
- Fine as drawn.

---

## 7. Getting paid, and chasing an agency

Click-through: `.kim/mockups/trade/walkthrough/07-getting-paid.html`

Recordings: **Record a payment** · **Chase an overdue agency** · **Add an agency**

**Unpaid invoices, one overdue invoice open** (`agency-invoice/unpaid-invoices-one-overdue-invoice-open`)
- A very long page: the list, then the invoice, then a third reminder ready to send. "Record a payment" is at the bottom. **Tim**
- Chase invoice by invoice, by statement, or both? The design sends two reminders, then a statement. **Customer 9**
- Reminders are written as if Jo sends each one. Jobs settings says they go by themselves. Which? **Fault**

**Record a payment** (`agency-invoice/record-a-payment`)
- Typed by hand. With a bank feed or Xero it would come in by itself. **Tim**
- One payment for one invoice. Agencies often pay several invoices in one transfer. **Customer 9**

**Payment recorded, with undo** (`agency-invoice/payment-recorded-with-undo`)
- "Work order M‑2231 closed." Is "closed" a state? No group on Work orders has that name.

**Paid invoices, one open** (`paid-invoices/paid-invoices-one-open`)
- "Receipt emailed": is a receipt sent for every payment? Nothing can be done to a paid invoice here. **Customer 57**

**Agencies** (`agencies/agencies`)
- A second tab under People. Not agreed. On this page the menu loses Jobs' own entries (Home, Work orders, Schedule) and shows only "Across the business". **Tim**
- "Pays in about 47 days, terms 14 days." Would the office use that number? **Customer 6**

**An agency with overdue invoices** (`agencies/one-agency-with-overdue-invoices`)
- Tabs Overview and History; History has no page. **Fault** (missing)
- No way to change the agency's details from here. **Fault** (missing)

**Statement of overdue invoices** (`agencies/statement-of-overdue-invoices`)
- Fine as drawn. **Customer 9**

**Statement emailed, with undo** (`agencies/statement-emailed-with-undo`)
- Fine as drawn.

**An agency with nothing overdue** (`agencies/one-agency-with-nothing-overdue`)
- Fine as drawn.

**New agency** (`agencies/new-agency`)
- One property manager only on the form; agencies have several. Where is the second added?
- No field for the email address work orders come from, which the agency page shows. **Fault**

---

## 8. Plan tomorrow's runs

Click-through: `.kim/mockups/trade/walkthrough/08-plan-tomorrows-runs.html`

Recordings: **Plan tomorrow's runs** · **Move a visit to another van** · **A visit that fits no run**

For all of this flow: **nothing exists behind it.** No van record, no map service, no stage. The numbers come from a made-up model. Buy a route service or build one? **Tim** (decision 5)

**Schedule: the day by person** (`schedule/b-day-one-column-per-person`)
- "Plan tomorrow's runs" is the way in. Is the afternoon before when it is done, and is "runs" the word? **Customer 22**

**Tomorrow's visits, before the runs are planned** (`plan-the-day/tomorrows-visits-before-the-runs-are-planned`)
- Every visit is already booked with a person. So what does planning change: the order, the van, or both? **Tim**
- Liam is "Plumber" here; he is an apprentice. **Fault**

**Runs planned** (`plan-the-day/runs-planned`)
- The plan is for Wednesday but the columns show Tuesday's visits, with a "now" line at 9:30 am. **Fault**
- Dale and Liam are two columns with the same run. One van, one run. **Fault**
- "Visits that changed van: 4." A customer was told a plumber's name? No: texts name nobody. But the crew changed after booking. Is that all right for licences and for who the customer expects? **Tim**
- What should the planner balance: driving, windows, licences, where vans start? **Customer 23**
- Still no map on a route planning screen. **Tim**

**Send the runs** (`plan-the-day/send-the-runs`)
- "Send 4 runs" for 3 vans: Van 2 is listed twice. **Fault**

**Runs sent** (`plan-the-day/runs-sent`)
- "Sent 3:12 pm · opened 3:20 pm" for each person. Does the office want to see who has opened it? **Tim**

**A visit moved by hand, the runs adjusted** (`plan-the-day/a-visit-moved-by-hand-the-runs-adjusted`)
- How is it moved: dragged, or pressed? Not shown. **Fault** (missing)

**One visit fits no run** (`plan-the-day/one-visit-fits-no-run`)
- "Open this visit" and then what: move it to another day, as in flow 3? Fine if so.

**Refused: the crew is not licensed for that work** (`plan-the-day/refused-the-crew-is-not-licensed-for-that-work`)
- Fine as drawn.

**No visits booked for the day** (`plan-the-day/no-visits-booked-for-the-day`)
- Fine as drawn.

---

## 9. Stock in the office

Click-through: `.kim/mockups/trade/walkthrough/09-stock-in-the-office.html`

Recordings: **Find a part across the warehouse and vans** · **Restock a van** · **Ask for more than a van has** · **Check a stocktake difference**

For all of stock: nothing exists behind it yet (no Stock pack). Who handles stock at the first customer day to day, and what goes wrong today? **Customer 37**. Is a van a stock place with a crew and a start point? **Tim** (decision 6)

**Stock home** (`stock/stock-home`)
- Nothing on the page can be pressed except rows.
- "Booked jobs missing a part": a booked visit lists the parts it needs. Does the first customer do that? **Customer 33**

**Stock: every part in every place** (`stock/stock`)
- 17 parts. A real plumber carries hundreds (Stock settings says 212 in the Warehouse). Does a table with a column for each van still work at that size, and with 10 vans? **Tim**
- No price or cost in the table. No "add a part". No supplier. **Fault** (missing)
- "Minimum" is the word, and stock is "in" a van. **Customer 26, 27**

**Only the parts below minimum** (`stock/only-the-parts-below-minimum`)
- Fine as drawn.

**A part, open beside the table** (`stock/a-part-open-beside-the-table`)
- "Transfer 2 from the Warehouse to Van 1" is offered ready. Good.
- Nothing to order more from the supplier when the Warehouse is low. Purchase orders are not planned. **Tim**

**Transfer made from the part, with undo** (`stock/transfer-made-from-the-part-with-undo`)
- "Transfer asked for": asked for, sent, received are the three steps. **Customer 29**

**Transfers** (`transfers/transfers-no-load-list-open`)
- "Vans to restock", "load list": the first customer's words? **Customer 28**
- No one total beside the title. **Customer 69**

**A van's load list** (`transfers/transfers`)
- Mini cistern cock is on the list at 7 with a minimum of 4. Stock settings says a part goes on the list when it is below minimum; this list is "what was used since the last load". Two rules. **Fault**, **Customer 28**
- "Send Van 2's load list to Pat Marsh" asks Pat for it; nothing is sent. "Ask Pat for Van 2's load list"? **Customer 30**

**Load list sent, with undo** (`transfers/load-list-sent-with-undo`)
- The office has "Mark transfer sent". Does the office ever do that for someone else? **Customer 31**

**New transfer** (`transfers/new-transfer`)
- From one van to another, asked by the office. Does that happen, or only from the Warehouse? **Customer 32**

**Refused: the van does not have that many** (`transfers/refused-the-van-does-not-have-that-many`)
- "Van 3 has 1. The Warehouse has 5." Good: it says where to get it.

**Stocktakes** (`stocktakes/stocktakes-nothing-open`)
- Differences to check are listed first. Fine.

**A stocktake difference to check** (`stocktakes/stocktakes`)
- Three choices: count again, add to a job, write off. Right? **Customer 34**
- The stock was already set to the count. Stock settings says "The office checks each difference before stock is changed." They disagree. **Fault**, **Customer 34**

**Add the missing part to a job** (`stocktakes/add-the-missing-part-to-a-job`)
- Added at cost. Billed at cost, or at the part's price? **Customer 35**
- One of the three jobs listed says "Invoice sent". Can a part still be added to a job that is invoiced? **Tim**

**Written off, with undo** (`stocktakes/written-off-with-undo`)
- The next difference opens by itself. Fine.

**A stocktake not finished** (`stocktakes/a-stocktake-not-finished`)
- A text reminds Pat. Is a text the way? **Customer 36**

**New stocktake** (`stocktakes/new-stocktake`)
- "Send stocktake to Pat Marsh." Fine as drawn.

---

## 10. Stock in the van (the crew's phone)

Click-through: `.kim/mockups/trade/walkthrough/10-stock-in-the-van.html`

Recordings: **Receive parts into the van** · **Send parts to another van** · **Ask the warehouse for parts**

The crew app's tabs are not drawn (see flow 4). Do the crew want three tabs: My day, Van stock, Transfers? **Customer 38**

**Van stock** (`crew-app-van-stock/van-stock`)
- A part below minimum shows first, then every part. Fine.
- When nothing has been asked for, should it offer "Ask the Warehouse for parts"? **Customer 39**

**A part, opened** (`crew-app-van-stock/a-part-opened`)
- Shows what every other place holds, with the technician's name. Useful: "Dale has 3".
- "Receive 2 from the Warehouse" from the part itself. Allowed, or only from the transfer? **Customer 40**

**Transfers** (`crew-app-transfer/transfers`)
- Fine as drawn.

**A transfer to receive** (`crew-app-transfer/a-transfer-to-receive`)
- A tick box for each part, and "Receive all 3 parts". Two ways to do one thing: keep both? **Tim**

**Set how many arrived**, **One part came short** (`crew-app-transfer/set-how-many-arrived`, `…/one-part-came-short`)
- "Pat Marsh is told 1 Flexi hose 300 mm did not arrive." Told how? Nothing on Pat's screens shows it. **Fault**

**Transfer received, with undo** (`crew-app-transfer/transfer-received-with-undo`)
- "3 parts, 7 items": is "items" the word? **Customer 51**

**New transfer to another van**, **Choose where it goes** (`crew-app-transfer/new-transfer`, `…/choose-where-it-goes`)
- The stock leaves Van 1 when Sam presses send, before Priya has it. Right? **Customer 29**

**Transfer sent, with undo**, **A sent transfer, not received yet** (`crew-app-transfer/transfer-sent-with-undo`, `…/a-sent-transfer-not-received-yet`)
- The sender can cancel until it is received. Right? **Customer 43**

**Ask the Warehouse for parts** (`crew-app-transfer/ask-the-warehouse-for-parts`)
- Fine as drawn.

**More than the van has** (`crew-app-transfer/more-than-the-van-has`)
- Refused. Right? **Customer 42**

**Search finds a part only in another place** (`crew-app-van-stock/search-finds-a-part-only-in-another-place`)
- Good: it says where the part is. No button to ask for it from there.

**Van stock with no signal** (`crew-app-van-stock/no-signal`)
- See flow 4, no signal.

---

## 11. The storeperson's phone

Click-through: `.kim/mockups/trade/walkthrough/11-the-storepersons-phone.html`

Recordings: **Load a van from the warehouse** · **Receive a delivery** · **Count a van** · **The warehouse's stock on the phone**

Is the storeperson one person with a phone, as Pat is, with four tabs (Stock, Transfers, Deliveries, Stocktake)? In a business of 5, is it the owner or the office? **Customer 38**

**Warehouse stock**, **A part, opened** (`crew-app-storeperson-stock/stock`, `…/a-part-opened`)
- Looking only. Does Pat order from the supplier on the phone too? **Customer 53**

**Transfers in the warehouse** (`crew-app-transfer/transfers-in-the-warehouse`)
- Fine as drawn.

**Van 2's load list to send** (`crew-app-transfer/van-2s-load-list-to-send`)
- Pat can change each amount. Or only tick them? **Customer 44**

**Load list sent, with undo** (`crew-app-transfer/load-list-sent-with-undo`)
- Fine as drawn.

**Deliveries** (`crew-app-storeperson-receive-a-delivery/deliveries`)
- A delivery is "due" because the office typed an order in. No screen to type that order exists in the office. **Fault** (missing), **Customer 45**
- Reece and Tradelink: the right kind of supplier? **Customer 46**

**A delivery being checked**, **A line that is short or damaged**, **Every line checked** (`crew-app-storeperson-receive-a-delivery/…`)
- Damaged items stay out of stock and the office is told. Right? **Customer 45**
- "Jo Marsh is told 2 … are short and 1 is damaged." Nothing on Jo's screens shows it. **Fault**

**Delivery received, with undo** (`…/delivery-received-with-undo`)
- Fine as drawn.

**A delivery that is not listed** (`…/a-delivery-that-is-not-listed`)
- Fine as drawn.

**Stocktakes**, **New stocktake** (`crew-app-storeperson-stocktake/stocktakes`, `…/new-stocktake`)
- A stocktake can stay open for days while the van works. Right? **Customer 47**

**Counting**, **Enter a count** (`crew-app-storeperson-stocktake/counting`, `…/enter-a-count`)
- The count is made without seeing the recorded number. Right? **Customer 49**

**Every part counted**, **Differences, before the stocktake is finished**, **Stocktake finished** (`crew-app-storeperson-stocktake/…`)
- "Van 1's stock is set to what was counted. Jo Marsh checks the 2 differences." See flow 9: the settings say the opposite. **Fault**

**A part used after it was counted** (`…/a-part-used-after-it-was-counted`)
- The count comes down by itself. Or count it again? **Customer 48**

**No signal when receiving** (`…/no-signal-when-receiving`)
- "Not received: no signal. Nothing was added." Must receiving work without signal? **Customer 50**

---

## 12. The team: roster, timesheets, time off

Click-through: `.kim/mockups/trade/walkthrough/12-the-team.html`

Recordings: **Add a shift** · **Approve a timesheet** · **Approve time off** · **A shift on a TAFE day is refused**

These are the Rostering pack's screens, built for the gym and reused. The question on every one is whether a 5-person plumbing business rosters at all, when everyone works 7 to 3:30 every day. **Tim**

**Team home** (`team-home/team-home`)
- Time off to answer, timesheets to approve, who is away. What the office looks for each morning? **Customer 58**

**Roster: the week** (`roster/roster-week`)
- Every cell says "7 am to 3:30 pm, Van 1, 8 h". A grid of the same thing 30 times. Is a roster needed, or just usual hours for each person and the exceptions? **Tim**
- The schedule (flow 3) already has a row for each person for the same week. Two week grids. **Tim**

**Add a shift**, **Shift added, with undo** (`roster/add-a-shift`, `roster/shift-added-with-undo`)
- A shift has an unpaid break, so 7 to 3:30 is 8 hours paid. Right? **Customer 59, 65**

**A shift, open** (`roster/a-shift-open`)
- Shows the visits booked that day. Good: it joins the roster to the schedule.

**Refused: Liam is at TAFE that day** (`roster/refused-liam-is-at-tafe-that-day`)
- Refused, not warned. Right? **Customer 66**

**Timesheets** (`time/timesheets`)
- Sorted into longer than rostered, shorter, as rostered. Is that what the office checks before a pay run? **Customer 60**
- Jo has no timesheet. **Customer 61**
- The crew's phone has no way to record time. Where does a timesheet come from? **Fault** (missing)
- Time on a job is not joined to the job's labour on the invoice. **Tim**

**A timesheet, open**, **Timesheet approved, with undo** (`time/a-timesheet-open`, `time/timesheet-approved-with-undo`)
- "last visit ended 5:45 pm" beside a long day: the schedule explains the overtime. Good.
- "in the pay run on Wed 9 Dec": does Tradies do pay, or hand hours to a payroll package? **Tim**

**Time off** (`time-off/time-off`)
- TAFE, the Christmas close and sick leave are in one list with annual leave. Right? **Customer 62**

**A time off request, open**, **Time off approved, with undo** (`time-off/a-request-open`, `time-off/time-off-approved-with-undo`)
- Approving sends the day's 5 visits back to Visits to arrange. Right? **Customer 63**
- The crew's phone has no way to ask for time off. **Fault** (missing)

**Add time off** (`time-off/add-time-off`)
- Approved at once and the person is told; a "Cover" field says the van is off the road. **Customer 67, 68**

**Refused: Priya is already off those days** (`time-off/refused-priya-is-already-off-those-days`)
- Fine as drawn.

---

## 13. Properties and the settings pages

Click-through: `.kim/mockups/trade/walkthrough/13-properties-and-settings.html`

Recordings: **A property and its repeat fault** · **Jobs settings** · **Stock settings** · **Team settings**

**Properties** (`properties/properties`)
- Under Jobs in the menu. Not agreed. **Tim**
- Only rental properties. Where is a householder's address kept? **Tim**
- "Repeat faults · 2": does the first customer keep what a job was worked on, so a repeat can be marked? **Customer 5**

**One property** (`properties/one-property`)
- Good: tenant, landlord, agency, how to get in, and every job there.
- "Photos 23" and "History" have no page. **Fault** (missing)
- "Asked in October to be told before any job over $300": a note. Nothing enforces it.

**A property with its first work order** (`properties/a-property-with-its-first-work-order`)
- "Nothing written yet" under Getting in. Fine.

**New property** (`properties/new-property`)
- Address, agency, landlord, tenant and mobile, getting in. The landlord is a name only: no phone or email. **Tim**

**Jobs settings** (`jobs-settings/jobs-settings`)
- Each rule is a sentence with its value in it. Which of these does the office change itself? **Customer 54**
- "The text gives the day, the window and the plumber's name." Every text drawn names nobody. They disagree. **Fault**, **Customer 14**
- Three prices only (call-out, plumber, plumber with apprentice). A real price list is far longer. **Tim**
- Types of work with a licence, a usual length and a price basis. **Customer 64**

**Stock settings** (`stock-settings/stock-settings`)
- The Warehouse is at "22 Carrington Road" here and "14 Sydenham Road" everywhere else. **Fault**
- "212 parts" in the Warehouse; the Stock table shows 17. The counted dates do not match the stocktakes. **Fault**
- "The office checks each difference before stock is changed" disagrees with the screens, where finishing a stocktake sets the stock at once. See flows 9 and 11. **Fault**
- A part with no price is cost plus 40%. **Customer 55**
- A van has a make and a number plate here. Nothing else uses them.

**Team settings** (`team-settings/team-settings`)
- "A shift can be offered and taken", "Duty shifts are made 8 weeks ahead", "5 checks": these are the gym's rostering words. Does a plumbing business offer shifts? **Tim**
- "Staff record the time they work in the app": the crew app has no such screen. **Fault** (missing)

**No properties yet** (`properties/no-properties-yet`)
- Fine as drawn.

---

## What is missing altogether

Not on any screen, and a tradie will look for it:

1. **Quotes.** A price to a householder before the work, and a quote to an agency over the limit that is more than an email.
2. **The crew recording the job:** photos, notes, a checklist, the time, "it costs more than the limit". The office screens all assume these arrive.
3. **A customer's own view:** a link to accept, to pay, to see the visit. (Stage 39 step 6, not built.)
4. **Setting the business up:** the email address work orders come in on, the text sender, the bank details on an invoice, the logo, Xero.
5. **Purchase orders** to suppliers, which "deliveries due" needs.
6. **A map** anywhere: the schedule, the runs and the crew's day.
7. **Repeat service visits** (a yearly gas heater service).

## What the owner decides before the customer is asked

These shape many screens, so they come first in the call:

1. Does the office work from **Work orders** or from **Visits to arrange**? Both list the same tenants.
2. **By person or by van** on the schedule, and what happens to an apprentice's row.
3. Does a small trade business need a **roster** at all?
4. Are **Today, Build and Ask AI** in a tradie's top bar?
5. Which of the customer's 69 questions go to the first customer first. The marks above give them by screen.
