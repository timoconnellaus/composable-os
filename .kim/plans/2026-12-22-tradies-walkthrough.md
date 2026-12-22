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
6. **A person has a First name (required) and a Last name (optional)** wherever one is added,
   never one Name field. The platform already stores the two apart.
7. **Every form shows which fields are required and which are optional**, the same way on every
   form.
8. **"Text a tenant for a time" looks good.** Texting will use one shared message writer across
   every product (a chat with its full history, and emojis), designed by another agent in
   `../message-composer`. The texting screens are not redesigned here; the ones that will take it
   are listed under "The shared message writer" below.

What this changed here: flow 1 is redrawn (below), the Build link is gone from every screen, and
every question that was marked for the first customer now has a default, and a setting where
businesses differ. The product choices that were left are settled; see "The product choices, settled 22 December".

## The product choices, settled 22 December

Seven were put to the owner and he said yes to all of them. Five were not put to him: those are
my picks, not his, and stand until he says otherwise.

| # | Choice | Decided | Whose |
| --- | --- | --- | --- |
| 1 | What to call a business that orders work | The tab under People is named for the kinds the business has: "Agencies", "Builders", or "Accounts" with more than one kind. Householders stay under People as customers. | Mine, not put to the owner |
| 2 | Two job lists or one | Two tabs (Work orders, Customer jobs) where a business has both kinds of work. One list called Jobs where it has only customers. | Mine, not put to the owner |
| 3 | Where the office arranges times | The job lists are where the work is done from. "To arrange" on Schedule is a view of the same rows, in the same words. | Mine, not put to the owner |
| 4 | The schedule by person or by crew | One row per crew, the people named on it. | The owner |
| 5 | Jobs that run for days | In the first version. | The owner |
| 6 | One person with no office | The phone does the office's work: add a job, book, quote, invoice, take payment. Built ahead of the storeperson's screens. | The owner |
| 7 | Route planning | A bought service, off by default. None is chosen yet; three are compared under "Route planning services". | The owner |
| 8 | Orders to suppliers | Later. Materials bought for a job come first. | The owner |
| 9 | The accounts package and payroll | Xero first, then MYOB. Payroll is left to them. | The owner |
| 10 | Usual hours or a roster | Each person's usual hours, with exceptions. The roster screens are replaced. | The owner |
| 11 | Today and Ask AI in the top bar | Today stays. Ask AI is off until it is drawn for Tradies. | Mine, not put to the owner |
| 12 | One press that tells several people | Book and Move keep "Who is told" as a short list of names. Each name opens that person's conversation with the text in place. | Mine, not put to the owner |

What these changed in the mock-ups, all drawn 22 Dec:

- **Flow 14 is new**: a one-person business on the phone, from the call to the money (choice 6).
- **The schedule is by crew**, for the week and the day (choice 4). Flow 3.
- **Hours replaces Roster** on the Team pages: usual hours, and an exception for one day (choice
  10). Flow 12. "Add a shift" was approved as drawn before this choice, so "Add an exception" is
  the same sheet with the new words, not a new design.
- **"Accounts"** for a business with two kinds of business ordering work (choice 1). Flow 13.
- **Ask AI is off every screen** (choice 11).
- Choices 2 and 3 were already drawn that way. Choice 12 changes no screen: the sheets keep "Who
  is told" as drawn, and opening a name's conversation is left for the build.

## How it is set up

- **14 flows, 14 click-throughs.** Each click-through is one page under
  `.kim/mockups/trade/walkthrough/`, made from the trade mock-up pages already on `main` (the 367
  pages under `.kim/mockups/trade/`), so the screens are the ones the code draws.
- **Screens no page draws yet** (a quote, a customer's job, the new settings) are made from the
  same pages' own parts: `.kim/walkthrough/trade/dom.mjs` takes a page, and moves, copies and
  rewords its rows, fields and cards in a browser. Nothing is styled by hand. They are pictures of
  what to build, not built screens, and each is marked **Drawn 22 Dec** below.
- **Phone screens no page draws** (flow 14) are made by `phoneScreen` in `dom.mjs`, from the crew
  app page's own row, card, heading and button styles.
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

- **Tim**: a product choice only the owner can make. All twelve are in the table near the top,
  each with what was decided and by whom.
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
| 2 | Arrange a time and book the visit | Office | Text a tenant for a time · The tenant is not answering · Book the visit · A gas job needs a gasfitter · Book two days for a bigger job · Someone else booked the crew first |
| 3 | The week, and moving a visit | Office | The week by crew · A tenant asks to move a visit · The job before ran over · Someone is off sick |
| 4 | The crew's day on the phone | Crew | Sam's day on the phone · Use a part on a job · Running late · The office adds a visit |
| 5 | A job goes over the spending limit | Office | Ask the agency to go over the limit · Chase an approval · Booking is refused until the agency answers |
| 6 | Job report and invoice | Office | Send the job report · Send the invoice · Invoice a quoted job · The invoice waits for its job report · The invoice is over what the agency approved |
| 7 | Getting paid, and chasing an agency | Office | Record a payment · Chase an overdue agency · Add an agency |
| 8 | Plan tomorrow's runs | Office | Plan tomorrow's runs · Move a visit to another van · A visit that fits no run |
| 9 | Stock in the office | Office | Find a part across the warehouse and vans · Restock a van · Ask for more than a van has · Check a stocktake difference |
| 10 | Stock in the van | Crew | Receive parts into the van · Send parts to another van · Ask the warehouse for parts |
| 11 | The storeperson's phone | Storeperson | Load a van from the warehouse · Receive a delivery · Count a van · The warehouse's stock on the phone |
| 12 | The team: usual hours, timesheets, time off | Office | Usual hours for the week · Add an exception · Approve a timesheet · Approve time off · Set Liam's TAFE day · Go ahead on a TAFE day |
| 13 | Properties and the settings pages | Office | A property and its repeat fault · Jobs settings · Agencies and builders in one list · An electrician with no agency work · Stock settings · Team settings |
| 14 | A one-person business on the phone | Owner, alone | One person: a call becomes a booked job · A missed field on a new job · One person: quote on site · One person: invoice and get paid |

61 recordings. Flows 1 to 7 are one job from the first word of it to the money in the bank, in the
order the office meets them. Route planning (8) and stock (9 to 11) come after, because a job can
be run without them and many trades never turn them on. The team and the set-up pages
follow. Flow 14 is the same job from the call to the money for a business of one, all on the phone.

The example business in every flow but one is a plumber with agency work, because that is the
business the pages on `main` were drawn for. The last screen of flow 13 is an electrician with no
agency work, to show the same product without it.

## On every screen

These are not repeated under each screen.

1. **The Build link is off.** **Drawn 22 Dec**: it is gone from every screen. **Ask AI** is off
   too (my pick, choice 11), and gone from every screen. **Today** stays; it is not drawn for
   Tradies yet.
2. **"Across the business" (People, Payments, Reports, Settings) is in every menu and none of the
   four is drawn for Tradies.** **Missing**
3. **The Schedule tabs read "Week", "Day by person" and "To arrange".** The design's own notes say
   "Week by person", "Day by van" and "Visits to arrange", and the page under "To arrange" is titled
   "Visits to arrange". **Drawn 22 Dec**: the tabs are "Week", "Day" and "To arrange", and the rows are
   crews (the owner, choice 4).
4. **The same job changes between screens of one flow.** The pictures were drawn one at a time, so
   the visit you open is not always the one that moves. Each case is noted where it happens. **Fault**
5. **A sent text or email shows "Undo".** It is held for 5 seconds and then goes. **Set**: kept,
   and the message says "Sending" while it is held and "Sent" after. **Fault** in the words today.
6. **A text that comes back.** The approved message writer shows the reply in the conversation,
   under the text it answers, and offers the next step above the box. **Drawn 22 Dec** where a
   conversation is shown. Still **Missing**: a count on Home and a mark on the row when a reply
   arrives. **Set**: both, and the row moves to the top of its group.
7. **Texts are not real yet** (a stand-in provider), work orders cannot arrive by email yet, and
   invoices cannot be emailed or paid online yet. The screens show all three as working.
8. **The words are a plumber's**: "plumber", "tenant", "agency", "van", "gasfitter". They are the
   example business's own. **Set**: each comes from a setting (the trade's word for its people, the
   kind of business that orders work, the names of the stock places), so an electrician's screens
   say "electrician" and a painter's never say "tenant". No screen may have one of these words
   fixed in it. Where one is fixed today it is marked under its flow.
9. **Urgent.** **Set**: an urgent job is first in its group on every list, and shows "Urgent" in
   red on its row, on its visit in the schedule and on the crew's phone. **Drawn 22 Dec** on the
   lists in flow 1; the schedule and the phone are **Missing**.

## Forms: names, and required or optional

**Drawn 22 Dec** on every desk form and on the one-person phone forms (flow 14).

**The rule, approved by the owner on 22 December.** It replaces the grey "required" or "optional"
after every label that was drawn earlier the same day.

1. **Only optional fields are marked**: "(optional)" in light grey after the label. A required
   field has no mark and no asterisk.
2. **A rarely used optional field waits behind a small link** ("+ Add email"), so a form starts
   short. Once it has something in it, it shows as a field.
3. **The button is always active.** If something is missing, pressing it goes to that field and
   says what it needs, in words for that field ("Add a mobile number").

How it is drawn here:

- Behind a link when empty: Second time to offer ("+ Add a second time"), a property manager's
  mobile ("+ Add mobile"), Getting in ("+ Add how to get in"), Recommendations on a job report
  ("+ Add recommendations"), Cover on time off ("+ Add cover"), Suburb ("+ Add suburb"), and the
  customer's email on the phone's New job ("+ Add email"). Which fields count as rarely used is
  my judgement.
- Last name, Unpaid break, Where and Spending limit stay in view, marked "(optional)": they are
  filled in often enough.
- **A missed field** is drawn on the phone's New job (recording **A missed field on a new job**):
  Mel leaves out the mobile and presses Add job, the form moves to Mobile, puts the cursor in it
  and says "Add a mobile number" in red under it. The message goes when she starts typing. If
  several are missing it goes to the first.
- The job report with no photo has an active button now. Its message is already on the screen.
- Buttons that stay off are not about a missing field: Send with nothing written (the approved
  message writer's own), a crew booked a moment ago, a transfer of more than a van holds, and
  time off on days already taken. Those say why beside them.
- Screen standard E2 ("a disabled Save says what is missing") disagrees with rule 3 and needs
  amending when this is built.

- A person who is added has two fields side by side, **First name** (required) and **Last name**
  (optional), under one heading that says who they are ("Tenant", "Customer").
- A person picked from a list (the property manager on a work order) stays one field.
- Two fields side by side whose label no longer fits on one line go one under the other.
- A switch (Urgent) and a list of choices that is not a field (Crew, Who is told) are not marked.

**Where a person is added, and what changed.**

| Form | Person | Now |
| --- | --- | --- |
| Check a work order that came by email (flow 1) | Tenant | First name, Last name |
| New work order, typed in (flow 1) | Tenant | First name, Last name |
| New customer job (flow 1) | Customer | First name, Last name |
| New agency (flow 7) | Property manager | First name, Last name |
| New property (flow 13) | Landlord, Tenant | First name, Last name, all optional |

**What each field says.** These are judgement, set as defaults, and each is true on every form
the field appears on.

| Form | Required | Optional |
| --- | --- | --- |
| A work order | Agency, Property, What is wrong, Tenant's first name, Tenant's mobile | Property manager, Agency's number, Tenant's last name, Spending limit (the agency's usual limit applies) |
| A customer job | First name, Mobile, Address, The work, Type of work, Price | Last name |
| Text for a time | Time to offer | Second time to offer |
| Book a visit | Type of work, Window (or Days), Length | |
| Move a visit | Reason | |
| Ask to go over the limit | Amount to approve, What to tell the property manager | |
| Job report | | Recommendations |
| Record a payment | Amount paid, Date paid, How it was paid | |
| New agency | Agency name, Payment terms, Usual spending limit, Accounts email, Property manager's first name and email | Suburb, Property manager's last name and mobile |
| New property | Address | Agency, Landlord, Tenant, Tenant's mobile, Getting in |
| New transfer | From, To, Part, How many | |
| New stocktake | Place to count, Counted by | |
| Add an exception, Change usual hours | Who (or Days), Day (or From), Starts, Finishes | Unpaid break, Where |
| Add time off | Who, Kind, First day, Last day | Cover |

**Left to do.** **Missing**:

- The forms on the crew's and storeperson's phone (flows 4, 10 and 11) use the phone's own fields and are not marked yet. Flow 14's are.
- Where one of two fields is enough (a property manager's mobile or email), the gym rule puts
  them in one group headed "one required". No Tradies form does this yet; the new agency form
  asks for the email and leaves the mobile optional.
- A missed field is drawn only on the phone's New job. The desk forms follow the same rule but
  none is drawn with a field missed.
- New property made everyone on it optional, because for most trades a property is the
  customer's own home with no landlord, tenant or agency.

## The shared message writer

The owner asked for one message writer for every product: a chat with the person's whole history,
and emojis. It was designed in `../message-composer` and **approved by the owner on 22 December**
(the chat with full history, the Tradies "Agree a visit time", and texting many people), with the
instruction to use it wherever a Tradies screen writes or shows a text.

**Drawn 22 Dec.** The click-throughs now use it. `messageWriter` in
`.kim/walkthrough/trade/dom.mjs` takes a page's own bubbles and text box out and puts the
conversation and the box in their place, drawn by the message writer's own code (copied, not
edited, into `.kim/walkthrough/trade/messages/`). Nothing about a text is drawn by hand here.

| Flow | Screen | What it shows now |
| --- | --- | --- |
| 1 | A new work order, open beside the list | The first text in its place, "Not sent yet", and the box with its details marked. The sheet keeps its own Send button |
| 2 | A tenant not contacted yet | The same, with Send in the box |
| 2 | Texted, no answer yet | The sent text, and the second text written ready |
| 2 | No answer after two tries; Property manager emailed | The text, the call that was not answered as a line in the conversation, and the email to the property manager under it |
| 2 | A tenant who agreed a time | The whole exchange, and "Grace agreed Thu 10 Dec, 12 to 2 pm" with Book the visit above the box |
| 2 | The text did not send | The text outlined in red with the reason, and "Fix the number" where the box was |
| 3 | Move a visit: the tenant can't make it | The tenant's text that asked for the move, as a conversation |
| 4 | On the way to a visit (phone) | The texts the customer has already had, and the "On the way" text that Start driving sent |
| 4 | Running late for a window; No signal (phone) | The texts the customer has already had, the new one written ready, one press to send |
| 13 | Jobs settings | A "Saved messages" row under Texts. The page it opens is being drawn in the message writer's own mock-ups |

**Changed with it.** The button in the box says "Send". On the agreed screen "Offer another time"
is a saved message in the box, and the button reads "Book the visit". The recordings keep their
names.

**Not swapped yet, and why.** **Missing**:

- **"Who is told" in the Book a visit and Move a visit sheets, and "Booked, but the tenant did not
  get the text".** One press there tells two or three people at once (the tenant, the property
  manager, the crew). The approved design covers one person and many people getting the same
  text, not one act that tells different people different things. This needs a decision in the
  message writer's design before it is drawn; it is choice 12 (my pick: the sheets keep "Who is told").
- **Tenant texted, with undo** (flow 1) and the visit booked and moved toasts show no text, only
  that it went.
- **The quote and the invoice sent by text** (flows 1 and 6) show who it goes to, not the text.
  They take the conversation with the "Quote sent" text in it, as the approved electrician
  example shows.
- **A customer's overdue reminder** (flow 7) is not drawn at all.
- **The phone with no signal** still shows the box under a text that is waiting to go.
- **The office asking a technician for a photo, the load list, the stocktake reminder, a shift or
  time off** are notes to the business's own people. The message writer's plan says these are
  chat between staff, a different part, so they are left as they were.

The lists below are every Tradies screen that writes or shows a message, as first listed.

**Texts to a tenant or customer. These take the chat, with the history of that person.**

| Flow | Screen | What is written there today |
| --- | --- | --- |
| 1 | A new work order, open beside the list | The text offering a time, with one or two times |
| 1 | Tenant texted, with undo | The sent text |
| 1 | A quote to send; Quote sent | The quote going by text and email |
| 2 | Not contacted | The first text offering a time |
| 2 | Texted, no answer yet | The text sent, and Text again |
| 2 | No answer after two tries | Both texts, and Tell the agency |
| 2 | Agreed a time | The tenant's reply that set the window |
| 2 | The text did not send | The failed text and the number to fix |
| 2 | Book a visit; Book whole days; A gas job | "Who is told": the booking text to the tenant |
| 2 | Booked, but the tenant did not get the text | The failed booking text |
| 3 | Move a visit (can't make it, the job before overran, off sick) | "Who is told": the text about the new time |
| 4 | On the way to a visit; Running late for a window (phone) | The text the crew sends from the job |
| 6 | Invoice to send, for a customer | The invoice going by text and email |
| 7 | Unpaid invoices, for a customer | The reminder to pay. **Missing**: only the agency statement is drawn |

**Messages to a property manager or an agency. These are emails today.** Whether an email is
written in the same writer is for the message writer's design to say.

| Flow | Screen | What is written there today |
| --- | --- | --- |
| 2 | No answer after two tries | The note to the agency that the tenant is not answering |
| 5 | Ask the property manager to go over the limit | The request, with the amount |
| 5 | A work order waiting on approval; Second email sent | The follow-up email |
| 6 | Job report; The email the property manager receives | The report email |
| 6 | Invoices to send | The invoice email |
| 7 | Statement of overdue invoices | The statement emailed to the agency's accounts |

**Messages to the business's own people. These go to the person's phone in the app.**

| Flow | Screen | What is written there today |
| --- | --- | --- |
| 2, 3 | Book a visit; Move a visit | "Who is told": the note to the crew |
| 6 | Job report: no photo of the finished work | The text asking the technician for a photo |
| 8 | Runs sent | Tomorrow's run going to each crew |
| 9 | A van's load list; A stocktake not finished; New stocktake | The load list, the reminder and the stocktake going to a person |
| 12 | Add a shift; Add time off; A time off request | "Who is told": the note to the person |

**What the writer has to carry for Tradies**, so it is asked of that design and not drawn twice:

1. A message that is held for 5 seconds with Undo (point 5 under "On every screen").
2. A text that did not send, with the reason and the number to correct.
3. A reply arriving: a count on Home and a dot on the row (point 6).
4. The business's saved wordings (the time offer, the booking, on the way, running late, the
   reminder), each with its blanks filled in, and editable before it goes.
5. Two times offered in one text, and the reply that picks one.
6. Who else is told in the same press (the tenant and the property manager, or the crew).
7. Quiet hours: no text to a customer outside the hours the business sets.

---

## 1. Work comes in: work orders and customer jobs

Click-through: `.kim/mockups/trade/walkthrough/01-a-work-order-arrives.html`

Recordings: **A real estate work order arrives** (approved 22 Dec) · **Type in a work order** · **Customer jobs** · **Add a customer job** · **Send a quote** · **A variation on a quoted job**

**Where it assumed one way of working.** The flow was called "A work order arrives" and nearly all
of it was agency work: an agency, its number, a spending limit, a tenant. Customer jobs were one
tab with four rows, no form, no price and no quote. A trade with no agency work had almost nothing
here.

**What it needs for every trade, and what was drawn.** Two ways work comes in, side by side:
work ordered by another business (Work orders, kept as approved) and work for the person who pays
(Customer jobs, now a whole path from enquiry to invoice with the three ways to price). A business
that takes no work orders sees neither the tab nor the word: one list called Jobs (drawn in
flow 13).

**Jobs home** (`jobs-home/jobs-home`)
- The first group is "New work orders" here and "Order received" on the list. **Fault**: one name, the list's.
- "Approval asked, no answer yet" here is "Waiting on agency" on the list. **Fault**: the list's.
- What the office sees first each morning. **Set**: whatever is waiting on the office, in the order of a job: new work orders and enquiries, quotes to write, quotes and approvals with no answer, people not answering, visits to book, reports and invoices to send, overdue invoices. A group with nothing in it is left out. Customer jobs are not on Home as drawn. **Missing**
- Only the rows can be pressed. **Set**: Home gets "New work order" and "New customer job" (or "New job").
- Four counts sit above the same four lists. **Set**: the counts go; the group headings already carry them.

**Work orders** (`work-orders/work-orders`)
- Six groups, one for each step. Kept (the owner, 22 Dec).
- "Limit $500" is on every row. **Set**: kept; it is what the office checks before it books.
- No search, and no way to see one agency's work orders only. **Missing**
- A work order whose tenant agreed a time sits in "Ready to book". **Set**: yes.

**Check a work order that came by email** (`work-orders/a-work-order-that-came-by-email`)
- How work orders arrive. **Set**: three ways, all supported. Read from an email or its PDF (the market list has AroFlo, Fergus, ServiceM8 and Simpro doing this for real-estate, strata and facilities orders), typed in from a call, and later a link the ordering business fills in. Email reading is on once the business has its address for it.
- The row looks the same in the list before and after it is checked. **Fault**: an unchecked one says "To check".
- "Not a work order": nothing is drawn for what happens to the email. **Set**: it leaves the list and stays in the job-less mail for a week.
- The spending limit was not in the email, so the agency's usual limit is used. **Set**: yes, and the panel says which it used, as it does.
- Only one line of the email shows. **Set**: the whole email opens from the panel. **Missing**

**A new work order, open beside the list** (`work-orders/a-new-work-order-open-beside-the-list`)
- The panel goes straight to texting the tenant. **Set**: the first contact is a setting (text, call, email, or none). With "none", or where nobody lives or works at the place, the panel goes straight to booking.
- "Sam is in Newtown that morning": the two times are suggested from where the crews will be. Nothing behind this exists yet; it needs the map service of flow 8. Without it the panel offers the next two free windows.
- The text names no technician. **Set**: right for this text, since nobody is booked yet. Whether later texts name the person is a setting, off by default.
- "Open work order" leads to a full page drawn for a different job (flow 5). **Fault**

**Tenant texted, with undo** (`work-orders/tenant-texted-with-undo`)
- The row moves to "Waiting on tenant" and the message says "Text sent". See "On every screen" 5.

**New work order, typed in and marked urgent** (`work-orders/new-work-order-typed-in`) **Drawn 22 Dec**
- An **Urgent** switch under "What is wrong" (the owner, 22 Dec). The form is filled in so the recording reads as a real call.
- "Search an address": a new address is added from the same box. **Missing**
- The labels are an agency's (Agency, Property manager, Tenant). **Set**: they follow the kind of business that ordered the work. For a builder: Builder, Site supervisor, no tenant. **Missing** for other kinds.

**The urgent work order, first in its group** (`work-orders/work-orders`) **Drawn 22 Dec**
- The new work order is at the top of "Order received" with "Urgent" in red, and the count goes from 12 to 13.

**Customer jobs** (`customer-jobs/customer-jobs`) **Drawn 22 Dec**
- Six groups, to match Work orders: New enquiries, To quote, Quote sent, To book, Visit booked, Work done, to invoice.
- Every row says how it is priced or what has been paid: "Call-out, then by the hour", "Fixed price, $285.00", "Quote to write", "$2,310.00, no answer yet", "$1,180.00, deposit paid", "$3,360.00 of $8,400.00 paid".
- The tab name "Customer jobs". **Set**: kept; with no work orders the one list is "Jobs" (my pick, choice 2).
- A job that runs for weeks sits in "Visit booked" with its stage. **Set**: enough for the first version; a seventh group "Work under way" if the owner takes on project trades (choice 5).

**New customer job, with the three ways to price it** **Drawn 22 Dec**
- Customer and mobile, address, the work, Urgent, type of work, and Price: "Call-out, then by the hour", "Fixed price", "Quote first".
- **Set**: the type of work picks the price way (Jobs settings already lists one for each type); the office can change it on this job.
- **Set**: "Fixed price" asks for the amount when the type of work has none.
- Not drawn: an estimate (a likely cost that is not fixed). See "What is missing altogether".

**A quote to send** **Drawn 22 Dec**
- The quote is drawn as an invoice is: the list on the left, the document on the right, who it goes to above it.
- Lines, GST, the total, then "Deposit when you accept, 10%" and "Balance when the work is done". "Valid until" 30 days on.
- It goes by text and email with a link to accept. The customer's page for accepting and paying the deposit is **Missing** (a customer's own view is stage 39 step 6).
- **The deposit on one quote.** **Drawn 22 Dec**, asked for by the owner. Above the quote: "Ask for a deposit of [10%] when the quote is accepted, $462.00", starting from the usual deposit in Jobs settings. The choices are no deposit, 5%, 10%, 20%, 30%, 50% (each with its dollar figure for this quote) and an amount in dollars. The quote's own deposit and balance lines follow the choice. Four screens: the choices open, 30%, $400.00, and no deposit.
- **Over a state's limit it warns and still sends.** At 30% the screen says "Over the 10% limit for home building work in NSW. The limit applies if this job is home building work. The quote can still be sent." It does not block, because whether the limit applies depends on the job. The limits are research (NSW 10%; Queensland 10%, or 5% on bigger contracts, and 20% at $3,300 or under; WA 6.5% from $7,500 to $500,000); warning and not blocking is the owner's direction. Which state's limit is shown comes from the business's address.
- Not drawn: typing the dollar amount (the screen shows it already entered), and a deposit as stages. **Missing**
- **Set**: the deposit per cent is a setting (10%). Home building law caps a deposit (10% in NSW; other states differ), so the setting says the cap for the business's state. The cap figures are research; showing them on the setting is my judgement.
- Not drawn: writing the quote (choosing lines from the price list), a quote with options to pick from, a quote with stages. **Missing**

**Quote sent, with undo** **Drawn 22 Dec**
- The job moves from "To quote" to "Quote sent" with the amount. Reminders until the customer answers are a setting to draw (the market list has them in ServiceM8, Jobber, Joblogic).

**A quoted job: paid in stages, a variation to accept** **Drawn 22 Dec**
- The customer's own job page, made from the work order's page. Steps across the top: Enquiry, Quote, Accepted, Work, Finished, Invoice, Paid.
- "Variation 1": the quote, the extra, the new total, the text that asked, and a second text ready. The extra work waits until the customer accepts. This is the same step as asking an agency to go over its limit (flow 5): one thing, "ask before it costs more", for both kinds of work.
- "Payments": deposit 10% paid, 30% after the rough-in paid, 60% when the work is done, and the variation.
- "Job report" is still a tab. **Set**: a customer's job has "Photos and notes", sent only when the office chooses.

**No work orders yet** (`work-orders/no-work-orders-yet`)
- One line of text. **Set**: the empty list offers "New work order" and, once only, the address to forward work orders to.

---

## 2. Arrange a time and book the visit

Click-through: `.kim/mockups/trade/walkthrough/02-arrange-a-time-and-book.html`

Recordings: **Text a tenant for a time** · **The tenant is not answering** · **Book the visit** · **A gas job needs a gasfitter** · **Book two days for a bigger job** · **Someone else booked the crew first**

**Where it assumed one way of working.** A tenant who has to be asked, a property manager to fall
back on, a two-hour window, one short visit, and gas as the licence.

**What it needs for every trade.** The person to ask is whoever is on site: a tenant, the customer
themselves, a site supervisor, or nobody. A visit is a window, an exact time, or whole days. The
licence is whatever the type of work names.

**Visits to arrange** (`arrange-access/visits-to-arrange-no-visit-open`)
- This is the third tab of Schedule. The same people are also rows on Work orders and Customer jobs. **Set**: the job lists are where the work is done from, and this tab is a view of the same rows in the same words (my pick, choice 3).
- The groups here say "Not contacted", "Texted, no answer yet"; Work orders says "Order received", "Waiting on tenant". **Fault**: one set of words.
- Tenants and customers are in one list. **Set**: right; it is everyone a time is being arranged with.

**A tenant not contacted yet** (`arrange-access/client-not-contacted`)
- The same panel as in flow 1, reached a second way. **Set**: one panel, two ways in.
- A window is offered, not a time, by text first. **Set**: the window is a setting (2 hours; also 1 or 4 hours, morning or afternoon, an exact time, a whole day), and so is the first contact.
- After "Send text" nothing is drawn for this tenant. **Missing**

**Texted, no answer yet** (`arrange-access/client-texted-no-answer-yet`)
- A second text is written ready. **Set**: it is offered one working day after the first.

**No answer after two tries** (`arrange-access/no-answer-after-two-tries`)
- The job goes back to the property manager by email. **Set**: after 2 tries (the setting is there). A customer's own job has nobody to go back to: it moves to "Not answering" and the office decides.
- "The job is on hold until we hear from you": no group is called on hold. **Fault**: "Waiting on agency".

**Property manager emailed, with undo** (`arrange-access/property-manager-emailed-with-undo`)
- The tenant leaves the list. **Set**: the job sits in "Waiting on agency" on Work orders.

**A tenant who agreed a time** (`arrange-access/visits-to-arrange`)
- The tenant's reply is plain words ("Yes that works"). **Set**: the office reads it and presses Book. The system may suggest "this looks like a yes" but never books by itself.
- "Offer another time" has no screen. **Missing**

**Book a visit** (`book-a-visit/book-a-visit`)
- "Grace agreed this by text today at 8:41 am." runs into the word "Crew" under it. **Fault**
- The second work order at an address already booked joins that visit, "45 min more". **Set**: yes; the added time is the type of work's usual length, and the office can change it.
- "Who is told" is below the fold at laptop height. **Set**: the button already names them ("Book visit and tell Grace and Nadia"), so it stays below.
- The technician is not under "Who is told" here, but is when a visit moves. **Fault**: listed in both.
- The property manager is emailed when a rental visit is booked. **Set**: a setting on each business that orders work, on for agencies.

**Visit booked, with undo** (`book-a-visit/visit-booked-with-undo`)
- The next visit to book opens by itself. **Set**: yes, while there is one in "Time agreed"; otherwise back to the list.

**A gas job: only a gasfitter can be booked** (`book-a-visit/a-gas-job-only-a-gasfitter-can-be-booked`)
- Dale is listed with "Not licensed for gas work". **Set**: shown and greyed, so the office sees why.
- The licence is whatever the type of work needs. Gas is this business's example; an electrician's is an electrical licence, an air-conditioning business's a refrigerant licence.
- "12 min from the warehouse", "20 min from home in Earlwood": driving times need the map service of flow 8. Without it the line gives where the crew is before, with no minutes.

**Book whole days for a bigger job** **Drawn 22 Dec**
- The same panel with "Days" where the window was: Thu 10 and Fri 11 Dec, 2 days, the crew who did the first stage offered first, and the customer told.
- This is the smallest thing a painter, builder or landscaper needs from booking. Whether the schedule then shows the crew as taken for the whole day is part of choice 5.

**Refused: the crew was booked a moment ago** (`book-a-visit/refused-the-crew-was-booked-a-moment-ago`)
- It says what happened but not what to do next. **Fault**: it ends with the other crews who are free.

**The text did not send** (`arrange-access/the-text-did-not-send`)
- Fine as drawn.

**Booked, but the tenant did not get the text** (`book-a-visit/the-text-did-not-send`)
- The visit stays booked though the tenant does not know. **Set**: it stays booked, and sits at the top of "To arrange" marked "Not told" until someone reaches them.

**Nobody to contact** (`arrange-access/nobody-to-contact`)
- Fine as drawn.

---

## 3. The week, and moving a visit

Click-through: `.kim/mockups/trade/walkthrough/03-the-week-and-moving-a-visit.html`

Recordings: **The week by crew** · **A tenant asks to move a visit** · **The job before ran over** · **Someone is off sick**

**Where it assumed one way of working.** Short visits in windows, several a day for each person. A
painter's week is one job across five days; a builder's is three crews on two sites.

**What it needs for every trade.** A visit that fills whole days drawn as one bar across them. Rows
that can be people or crews. The texts about a move written for a customer as well as a tenant.

**Schedule: the week by crew** (`schedule/schedule-week`)
- **Drawn 22 Dec** (the owner, choice 4): one row per crew. The row is headed with the crew's name ("Van 2") and under it who is on it ("Dale Nguyen, plumber, with Liam Kelly, apprentice"). Liam's own row, which repeated Dale's visits, is gone. The day has one column per crew, headed the same way.
- A crew is a vehicle with the people usually on it. A person with no vehicle (a painter on one site) is a crew of one, and the row carries the person's name. **Set**
- Who is on a crew on a given day follows usual hours and exceptions (flow 12): when Liam is at TAFE, Thursday's Van 2 is Dale alone. **Missing** on the block itself.
- A visit shows its window and suburb, not the customer or the address. **Set**: the suburb and the type of work on the block; the rest when it is opened.
- Visits are pressed, not dragged. **Set**: dragging is added; pressing stays for the phone. The market list calls a drag-and-drop schedule standard.
- No map. **Missing**; it comes with flow 8's map service.
- "Window ends 12:00 pm" in red on one visit is the only sign a crew is running late. **Set**: Home also gets "Running late" with the visit.
- A job booked for whole days has nowhere to show. **Missing**

**A visit, open** (`schedule/a-visit-open`)
- Dale and Liam are two crew cards, each with "Remove". **Set**: an apprentice can be taken off; the last licensed person cannot be if the work needs the licence.
- "Open job" goes to a page not drawn for a customer job. **Drawn 22 Dec** in flow 1 (a quoted job); a plain hourly job's page is **Missing**.
- In the click-through "Move visit" opens a different visit. **Fault**

**Move a visit: the tenant can't make it** (`move-a-visit/move-a-visit-the-client-cant-make-it`)
- The tenant is told the new time, not asked. **Set**: when they asked for the move and picked from the times offered, they are told. When the business moves it to another day, the text asks.
- The property manager is emailed again. **Set**: the same setting as on booking.

**Visit moved, with undo** (`move-a-visit/visit-moved-with-undo`)
- Fine as drawn.

**Schedule: the day, one column per person** (`schedule/b-day-one-column-per-person`)
- Dale and Liam share a column here but not on the week. **Fault** either way; choice 4 says which.
- "First visit at 07:17": 24-hour times here, "7:00 am" everywhere else. **Fault**
- A time worked out from where the van is reads "About 12:55 pm". **Set**: kept; plain words, not "ETA".
- One of Priya's visits has a different customer from the week's list. **Fault**

**Move a visit: the job before overran** (`move-a-visit/move-a-visit-the-job-before-overran`)
- The visit goes to another crew inside the same window and the customer is not told. **Set**: not told, unless the business's texts name the person coming.
- How the office learns Sam has overrun. **Set**: "Running late" on Home, from the crew's phone (flow 4).

**The week with someone off sick** (`schedule/someone-is-off-sick`)
- Marking someone off sick is in Time off (flow 12); the two are not joined. **Set**: "Off sick today" on the person's row here does the same thing.

**Visits to move, crew off sick** (`move-a-visit/someone-is-off-sick-no-visit-open`)
- Booked visits sit in "Visits to arrange" beside people not yet contacted. **Set**: one list, with "Visits to move" as its first group.

**Move a sick crew's gas visit to another gasfitter** (`move-a-visit/someone-is-off-sick-their-visits-to-move`)
- "Customer · not told, the window stays 10 am to 12 pm." **Set**: as above.

**Move a sick crew's visit to a later window** (`move-a-visit/move-a-visit-the-crew-is-off-sick`)
- The text says "Our plumber is off sick". **Set**: the text gives no reason ("we need to move your visit"); the business can change the wording of any text it sends. **Fault** in the words today.

**Choosing who goes, on the week** (`schedule/choosing-who-goes-for-a-visit-with-a-time-agreed`)
- A second way to book: pick the crew on the week grid. **Set**: kept; it is what dragging onto the grid does.

**No visits booked this week** (`schedule/no-visits-booked-this-week`)
- Fine as drawn.

---

## 4. The crew's day on the phone

Click-through: `.kim/mockups/trade/walkthrough/04-the-crews-day-on-the-phone.html`

Recordings: **Sam's day on the phone** · **Use a part on a job** · **Running late** · **The office adds a visit**

Not redrawn on 22 Dec. These are phone pictures drawn another way from the office screens, and
what they need is new screens, not new words.

**Where it assumed one way of working.** An office that planned the day and sent a run; a crew
that drives between short visits; parts taken from a van; and nothing typed on site but "start"
and "finish". There is no way here to be a sole trader.

**What it needs for every trade.**
- **The job recorded on site**: photos, notes, a checklist, time, the customer's signature. **Missing**, and every office screen assumes it arrives.
- **"It will cost more"**: a price and photos sent to the office, which starts flow 5 or a variation. **Missing**
- **A quote on site**, and **an invoice and a card payment on site** when the job is done. The market list has both as standard. **Missing**
- **One person with no office**: the phone has to add a job, book it, quote, invoice and take payment. **Drawn 22 Dec** as flow 14 (the owner, choice 6).
- **A day on one site**: no drive, no window; the same screen with the job's stage and what is to be done today. **Missing**
- **Something bought on the way**: supplier, what, cost and a photo of the receipt, put on the job at cost plus the business's markup. **Missing**
- **A certificate** where the type of work needs one (an electrician's in NSW goes to the customer and the regulator within 7 days). **Missing**; first a tick and a number, lodging later.
- **Urgent** in red on the visit. **Missing**

For all of this flow:

- **The map is blank.** The top half of each screen is white in these pages. **Fault**
- **No tabs are drawn**, so there is no way from My day to Van stock or Transfers. **Fault**. **Set**: My day always; Van stock and Transfers only when Stock is on.
- **A sheet that slides up is drawn below the screen** in the 10 phone pages that have one, so their pictures in the library show a grey band and no sheet. The click-throughs put the sheet where it belongs. **Fault** (in the pages on `main`)
- **There is no phone app to install yet,** and the owner reviews on Android. These are phone-sized pictures.

**Start driving opens directions** **Drawn 22 Dec**, asked for by the owner ("when I press start driving, I'd probably want to get directions to open in Google Maps or Apple Maps").

- **The order, and why.** One press of Start driving does two things: the host sends the "on the way" text, and the phone opens directions to the visit's address in the person's maps app. The text is not a second press. It was a draft with a Send button on the next screen, which would have sat unseen behind the maps app until the person came back, often after arriving. Sending it in the same press is the simplest order that cannot lose it. The wording is the saved message "On the way", edited in Saved messages. The text goes only where Jobs settings has "Text them again when the plumber is on the way" switched on.
- **The first time** the phone asks "Open directions in": Google Maps, Apple Maps (on an iPhone only) or Waze, lists only the ones installed, and remembers the answer on that phone. After that Start driving opens directions straight away. It is changed in the phone app's Settings. That Settings screen is **Missing**.
- **Coming back**, the visit shows "8 min away", the conversation with the "On the way" text in it as sent, **Arrived** as the next press, and a small **Directions** button beside the address to open the maps app again. The box is still there to text the customer something else.
- **The maps app** is drawn as a plain grey stand-in with the address, never a copy of a real one's screen.
- **No signal. Set**: directions still open, because the address is handed to the maps app on the phone and that app handles its own lack of signal. The "on the way" press is kept on the phone and goes to the host when the signal is back; the visit says "Text not sent: no signal. It sends when the signal is back." (the "No signal on the road" screen already says this). If the person presses Arrived before it could go, the text is dropped, not sent late.
- **An address with no street number** (a lot number, a new estate, a rural property, a building site). **Set**: directions go to the pin on the property when it has one, and the office or the crew can set the pin once ("Set the pin here" on arrival). With no pin, directions open on the street and suburb, the button reads "Directions to Marion Street, Leichhardt", and the property's "Getting in" note shows above it. The pin on a property is **Missing** from New property (flow 13).
- **Set**: Running late keeps its own text, written ready, because the person chooses to send it; it also gets the Directions button. Not drawn there yet.
- The first screen now shows the visit the next screens show (88 Marion Street), so the address in the button, the chooser, the maps app and the visit all match.
- Screens: "My day, before the drive", "The first time: which maps app", "Directions, in the maps app (a stand-in)", "Back in the app: on the way, the tenant texted".

**My day, before the first drive** (`crew-app-my-day/my-day-before-the-first-drive`)
- One visit is shown, the next one. **Set**: the next visit large, the rest of the day listed under it.
- "Arrive by 6:27 am" for a window "before 7 am" comes from the route plan. Without route planning it shows the window only.
- No way to see the job's history, the limit, or how to get in before driving. **Missing**

**On the way to a visit** (`crew-app-my-day/on-the-way-to-a-visit`)
- The button is "Send text to Chloe". Jobs settings says the on-the-way text goes by itself. **Fault**: it goes when the crew presses "Start driving", and the screen says it went.
- In the click-through the visit changes from 301 King Street to 88 Marion Street. **Fault**

**Arrived at a visit** (`crew-app-my-day/arrived-at-a-visit`)
- The access note is in a red box and shows only on arrival. **Set**: shown before driving too.
- The limit is not shown to the crew. **Set**: shown; the crew is who goes over it.

**On site, the visit started** (`crew-app-my-day/on-site-the-visit-started`)
- The only button is "Finish visit". See "The job recorded on site" above. **Missing**

**The day done** (`crew-app-my-day/the-day-done`)
- Finishing one visit jumps to the whole day done. **Missing**: a finish screen for one visit.
- "Driving 1 h 10 min, On site 5 h 15 min". **Set**: this is the day's timesheet, which the person can correct (flow 12).

**Running late for a window** (`crew-app-my-day/running-late-for-a-window`)
- "Jo Marsh at the office was told at 10:54 am." The office screens show nothing for it. **Missing**: "Running late" on Home.

**The office added a visit** (`crew-app-my-day/the-office-added-a-visit`)
- **Set**: the crew is told and does not have to accept.

**The run, pulled up** (`crew-app-my-day/the-run-pulled-up`)
- "Run" is the word. **Set**: kept; it is in the agreed glossary.

**Parts used** (`crew-app-use-a-part/…`)
- There is no way into "Parts used" from the visit. **Missing**
- The list is only what is in Van 1. See "Something bought on the way" above.
- The plus and minus buttons are read out as "Decrease undefined" to a screen reader. **Fault**

**More than the van shows** (`crew-app-use-a-part/more-than-the-van-shows`)
- Using more than the van shows is allowed and marks the part to be counted. **Set**: yes; the work does not stop for the count.
- The sheet does not say the part will be marked to be counted. **Fault**

**No signal** (`crew-app-my-day/no-signal`, `crew-app-use-a-part/no-signal`)
- **Set**: everything the crew records is kept on the phone and sent when there is signal. The market list says working offline is expected and done badly by most. Nothing queues a crew's writes yet (platform work, no stage).

**No visits today** (`crew-app-my-day/no-visits-today`)
- "The office has not sent a run": a crew with no plan sees nothing, though visits are booked. **Fault**: booked visits show in time order whether or not a run was sent. A business with route planning off never sends runs.

---

## 5. A job goes over the spending limit

Click-through: `.kim/mockups/trade/walkthrough/05-a-job-goes-over-the-limit.html`

Recordings: **Ask the agency to go over the limit** · **Chase an approval** · **Booking is refused until the agency answers**

**Where it assumed one way of working.** A limit set by an agency and a property manager who
approves by email.

**What it needs for every trade.** The same step under three names: an agency's limit, a
variation on a quote, and the point on an hourly job where the customer is asked before it goes
further. One screen, "ask before it costs more", with who is asked and how. The customer's case is
**Drawn 22 Dec** in flow 1 (a variation on a quoted job). An hourly job with a point to ask at is
**Missing**.

**A work order waiting on approval, open beside the list** (`work-orders/a-work-order-waiting-on-approval-open-beside-the-list`)
- A second email is written ready because of the "3 days" rule in Jobs settings. **Set**: the panel says "No answer in 3 days".
- "Open work order" opens a different job in the click-through. **Fault**

**Ask the property manager to go over the limit** (`a-work-order/ask-the-property-manager-to-go-over-the-limit`)
- Who starts this. **Set**: the person on site, from the phone ("It will cost more", flow 4); the office checks the price and sends it. The office can also start it.
- "Helen Zhou is emailed at Inner West Property Co": Helen is the landlord; the email goes to Marcus. **Fault**
- The amount comes from "Sam quoted $1,840", which Sam had nowhere to type. **Missing** (flow 4)

**A work order waiting on approval** (`a-work-order/work-order-waiting-on-approval`)
- Seven steps across the top. **Set**: every job has the steps it goes through; "Approval" shows only when one was asked for.
- Five tabs; Visits has no page. **Missing**
- A long page. **Set**: Overview keeps what is waiting, the work and the people; visits, report and invoice are their tabs.

**A work order's history** (`a-work-order/history`)
- Oldest first. **Set**: newest first, as lists of what happened read elsewhere in the product.

**Second email sent, with undo** (`a-work-order/second-email-sent-with-undo`)
- Fine as drawn.

**Refused: the visit would go over the limit** (`a-work-order/refused-the-visit-would-go-over-the-limit`)
- The button the office pressed is not on this page. **Fault**
- Going ahead anyway in an emergency. **Set**: the owner's role may, with a reason that is kept on the job; nobody else.

**Approved: the work to book** (`a-work-order/approved-the-work-to-book`)
- How the approval gets in. **Set**: the property manager answers by the link in the email, or the office records a reply by phone or email with who said it. **Missing**
- "Left to spend $0."

---

## 6. Job report and invoice

Click-through: `.kim/mockups/trade/walkthrough/06-job-report-and-invoice.html`

Recordings: **Send the job report** · **Send the invoice** · **Invoice a quoted job** · **The invoice waits for its job report** · **The invoice is over what the agency approved**

**Where it assumed one way of working.** A report an agency wants before it pays, and one invoice
at the end, for time and parts, by bank transfer.

**What it needs for every trade.** An invoice built from how the job was priced; a deposit invoice
and stage invoices before the last one; a card link; and the report as something a business sends
only to those who want it.

**Job report** (`job-report/job-report`)
- The report's own heading says "Tax invoice". **Fault**
- The technician's notes are rewritten into full sentences. **Set**: the assistant drafts, the office reads and sends; nothing goes unread.
- Does every agency want a report before the invoice. **Set**: a setting on each business that orders work, on for agencies and insurers. For a customer's own job it is off, and "Send photos and notes" is there when wanted.
- "Recommendations" as a heading. **Set**: kept. It is also where the next quote comes from: "Quote this" on a recommendation. **Missing**
- Three photos, two ticked. **Set**: the office ticks which go.

**Job report emailed, with undo** (`job-report/job-report-emailed-with-undo`)
- Fine as drawn.

**Invoices to send** (`agency-invoice/invoices-to-send-no-invoice-open`)
- Householders' invoices are in the same list as agencies'. **Set**: one list.
- Where an invoice's amount comes from. **Set**: from how the job is priced. By the hour: the call-out, the time recorded on site and the parts used. Fixed: the price. Quoted: the quote, plus accepted variations, less what is already paid.

**An invoice to send** (`agency-invoice/invoices-to-send`)
- Made out to the landlord care of the agency, quoting the agency's number. **Set**: a setting on each business that orders work (the owner care of the business; the business itself; the owner directly). Research: Commusoft and Uptick keep who pays apart from where the work is.
- "Due 7 January 2027, 30 days" from the agency's own terms. **Set**: each such business has its own terms; the business's default is 14 days.
- Pay by bank transfer only. **Set**: bank details on every invoice, and a card link when online payment is on. On for customers, off for businesses on account, each changeable.
- "Change the invoice" has no screen. **Missing**
- Nothing about an accounts package. Xero and MYOB are expected by everyone (market list). **Set**: Xero first, then MYOB, payroll left to them (the owner, choice 9).

**The last invoice of a quoted job, the deposit taken off** **Drawn 22 Dec**
- The quote's lines, the total, "Deposit paid 9 December 2026", and "To pay". Sent to the customer with a card link.
- Not drawn: the deposit's own invoice and receipt, and an invoice for one stage. **Missing**

**Invoice sent, with undo** (`agency-invoice/invoice-sent-with-undo`)
- Fine as drawn.

**An invoice waiting on its job report** (`agency-invoice/an-invoice-waiting-on-its-job-report`)
- Fine as drawn. It applies only where the report setting is on.

**Job report: no photo of the finished work** (`job-report/no-photo-of-the-finished-work`)
- The office texts the technician for a photo. **Set**: the phone asks for an "after" photo before "Finish visit" when the job's customer wants a report.

**The email the property manager receives** (`job-report/the-email-the-property-manager-receives`)
- The report is the email itself. **Set**: the email, with the same report attached as a PDF to file.

**An invoice over the amount the agency approved** (`agency-invoice/an-invoice-over-the-amount-the-agency-approved`)
- Held for $66. **Set**: held at any amount over; a setting allows a margin (5%, 10%, or an amount).
- "Old unit taken away, 1 at $107.73": an odd amount, made up to reach the total. **Fault**

**An invoice over the limit, approved by the agency**, **No invoices to send**
- Fine as drawn.

---

## 7. Getting paid, and chasing an agency

Click-through: `.kim/mockups/trade/walkthrough/07-getting-paid.html`

Recordings: **Record a payment** · **Chase an overdue agency** · **Add an agency**

Not redrawn on 22 Dec.

**Where it assumed one way of working.** Everyone who owes money is an agency, paying by bank
transfer weeks later. A householder who has not paid has no screen, and nor does a builder.

**What it needs for every trade.**
- **A page for any business on account**, not only an agency: a builder, a strata manager, an insurer, a shop. The same page, with the words of its kind. **Missing**. What the tab is called is choice 1.
- **A customer who owes**: reminders by text and email with the card link, by themselves. **Missing**
- **Card payments that record themselves**, and a payment taken on site. **Missing**
- **A builder's payment claim and money held back until the end** (retention). Research says both are normal for subcontract work. **Set**: later, not the first version.

**Unpaid invoices, one overdue invoice open** (`agency-invoice/unpaid-invoices-one-overdue-invoice-open`)
- A very long page; "Record a payment" is at the bottom. **Fault**: it moves to the top of the open invoice.
- Chase invoice by invoice, by statement, or both. **Set**: reminders for each invoice go by themselves on the days in Jobs settings; a statement goes to a business on account when the office asks, or monthly by a setting.
- Reminders are written as if Jo sends each one; Jobs settings says they go by themselves. **Fault**

**Record a payment** (`agency-invoice/record-a-payment`)
- Typed by hand. **Set**: by hand until a bank feed or accounts package is joined (choice 9).
- One payment for one invoice. **Set**: one payment can be put against several invoices of the same payer. **Missing**

**Payment recorded, with undo** (`agency-invoice/payment-recorded-with-undo`)
- "Work order M‑2231 closed": no group is called closed. **Fault**: "Paid".

**Paid invoices, one open** (`paid-invoices/paid-invoices-one-open`)
- "Receipt emailed". **Set**: a setting; on for card payments, off for businesses on account.

**Agencies** (`agencies/agencies`)
- A second tab under People. **Set**: kept, named for the kinds the business has; "Accounts" with more than one kind is drawn in flow 13 (my pick, choice 1).
- On this page the menu loses Jobs' own entries. **Fault**
- "Pays in about 47 days, terms 14 days." **Set**: kept.

**An agency with overdue invoices** (`agencies/one-agency-with-overdue-invoices`)
- History has no page, and the agency's details cannot be changed from here. **Missing**
- This page is also where that business's settings go: its limit, its terms, who its invoices are made out to, whether it wants a job report and an email on booking. **Missing**

**Statement of overdue invoices**, **Statement emailed, with undo**, **An agency with nothing overdue**
- Fine as drawn.

**New agency** (`agencies/new-agency`)
- One property manager only on the form. **Set**: more are added on the agency's page.
- No field for the email address work orders come from. **Fault**
- No choice of kind (agency, strata, builder, insurer). **Missing**

---

## 8. Plan tomorrow's runs

Click-through: `.kim/mockups/trade/walkthrough/08-plan-tomorrows-runs.html`

Recordings: **Plan tomorrow's runs** · **Move a visit to another van** · **A visit that fits no run**

Not redrawn on 22 Dec.

**Where it assumed one way of working.** Several crews, each driving to five or more short visits
a day. That is service plumbing, electrical and air-conditioning.

**What it needs for every trade.** To be off. A painter, a builder or a landscaper on one site all
day has no run to plan, and a sole trader has one. **Set**: route planning is a setting, off by
default; with it off, Schedule has no "Plan tomorrow's runs", the crew's phone lists the day's
visits in time order, and nothing is "sent". With it on, the flow stands as drawn. "Van" is the
business's own name for a vehicle.

For all of this flow: **nothing exists behind it.** No vehicle record, no map service, no stage.
The numbers come from a made-up model. Bought, not built (the owner, choice 7); the services are compared under "Route planning services".

**Schedule: the day, one column per crew** (`schedule/b-day-one-column-per-person`)
- "Plan tomorrow's runs" is the way in. **Set**: any day can be planned, at any time, and planned again.

**Tomorrow's visits, before the runs are planned** (`plan-the-day/tomorrows-visits-before-the-runs-are-planned`)
- Every visit is already booked with a person. **Set**: planning changes the order, and the crew only where the licence and the window allow; the office sees each change before it sends.
- Liam is "Plumber" here; he is an apprentice. **Fault**

**Runs planned** (`plan-the-day/runs-planned`)
- The plan is for Wednesday but the columns show Tuesday's visits. **Fault**
- Dale and Liam are two columns with the same run. **Fault**
- "Visits that changed van: 4." **Set**: allowed. A customer is told only if texts name the person coming.
- What the planner balances. **Set**: windows and licences are never broken; then the least driving; each crew starts from its own start point (home or the depot, set for each person).
- No map on a route planning screen. **Missing**

**Send the runs** (`plan-the-day/send-the-runs`)
- "Send 4 runs" for 3 vans: Van 2 is listed twice. **Fault**

**Runs sent** (`plan-the-day/runs-sent`)
- "Sent 3:12 pm · opened 3:20 pm". **Set**: kept.

**A visit moved by hand, the runs adjusted** (`plan-the-day/a-visit-moved-by-hand-the-runs-adjusted`)
- How it is moved is not shown. **Missing**: dragged, or "Move to" on the visit.

**One visit fits no run**, **Refused: the crew is not licensed for that work**, **No visits booked for the day**
- Fine as drawn.

---

## 9. Stock in the office

Click-through: `.kim/mockups/trade/walkthrough/09-stock-in-the-office.html`

Recordings: **Find a part across the warehouse and vans** · **Restock a van** · **Ask for more than a van has** · **Check a stocktake difference**

Not redrawn on 22 Dec.

**Where it assumed one way of working.** A warehouse, a storeperson, vans that carry a set of
parts, and a business big enough to count them. That is a plumber or electrician of five or more.

**What it needs for every trade.**
- **To be off.** Painters, landscapers, builders and most sole traders buy for each job. **Set**: Stock is a setting, off by default; with it off the Stock menu, the phone's stock tabs and the storeperson's screens are gone.
- **Materials bought for a job** without any stock: a purchase with its supplier, cost and receipt, put on the job (flow 4). This is what every trade needs, stock or not. **Missing**
- **Orders to suppliers.** "Deliveries due" (flow 11) needs them, and the market list has them as standard. **Missing**. **Set**: later (the owner, choice 8).
- **The business's own places**: "Warehouse" and "Van 1" are names. A shed, a ute, a trailer and a site container are all stock places. **Set**.
- **No storeperson**: anyone can be given the storeperson's screens; in a small business it is the owner.

For all of stock: nothing exists behind it yet (no Stock pack).

**Stock home** (`stock/stock-home`)
- "Booked jobs missing a part": a booked visit lists the parts it needs. **Set**: only when a type of work lists its usual parts, which is optional.

**Stock: every part in every place** (`stock/stock`)
- 17 parts; a real business has hundreds, and may have 10 vans. **Set**: search and a filter by place; the table shows the Warehouse, the total, and the places picked. **Fault** as drawn at that size.
- No price or cost, no "add a part", no supplier. **Missing**
- "Minimum" is the word, and stock is "in" a van. **Set**: kept.

**Only the parts below minimum**, **A part, open beside the table**
- Fine as drawn. Ordering more from the supplier is the missing orders above.

**Transfer made from the part, with undo** (`stock/transfer-made-from-the-part-with-undo`)
- Asked for, sent, received are the three steps. **Set**: kept. Where the crew loads its own van, "asked for" is skipped.

**Transfers** (`transfers/transfers-no-load-list-open`)
- "Vans to restock", "load list". **Set**: kept.

**A van's load list** (`transfers/transfers`)
- The list here is "what was used since the last load"; Stock settings says a part goes on it when it is below minimum. **Fault**. **Set**: one rule, below minimum, filled to its usual level.
- "Send Van 2's load list to Pat Marsh" asks Pat for it; nothing is sent. **Fault**: "Ask Pat to load Van 2".

**Load list sent, with undo** (`transfers/load-list-sent-with-undo`)
- The office has "Mark transfer sent". **Set**: kept; anyone with stock rights can.

**New transfer** (`transfers/new-transfer`)
- From one van to another, asked by the office. **Set**: allowed.

**Refused: the van does not have that many**, **Stocktakes**
- Fine as drawn.

**A stocktake difference to check** (`stocktakes/stocktakes`)
- Three choices: count again, add to a job, write off. **Set**: kept.
- The stock was already set to the count; Stock settings says the office checks first. **Fault**. **Set**: the count stands at once and the differences are listed to check; a setting makes it wait for the office.

**Add the missing part to a job** (`stocktakes/add-the-missing-part-to-a-job`)
- Added at cost. **Set**: at the part's price, as any part used on a job.
- One of the jobs listed says "Invoice sent". **Set**: a part can be added only to a job not yet invoiced.

**Written off, with undo**, **New stocktake**
- Fine as drawn.

**A stocktake not finished** (`stocktakes/a-stocktake-not-finished`)
- A text reminds Pat. **Set**: a notice on the phone; a text as well if the business chooses.

---

## 10. Stock in the van (the crew's phone)

Click-through: `.kim/mockups/trade/walkthrough/10-stock-in-the-van.html`

Recordings: **Receive parts into the van** · **Send parts to another van** · **Ask the warehouse for parts**

Not redrawn on 22 Dec. Everything in flow 9's "what it needs" applies: these screens exist only
when Stock is on.

**Van stock** (`crew-app-van-stock/van-stock`)
- A part below minimum shows first. Fine.
- When nothing has been asked for. **Set**: it offers "Ask the Warehouse for parts".

**A part, opened** (`crew-app-van-stock/a-part-opened`)
- "Receive 2 from the Warehouse" from the part itself. **Set**: allowed.

**Transfers** (`crew-app-transfer/transfers`)
- Fine as drawn.

**A transfer to receive** (`crew-app-transfer/a-transfer-to-receive`)
- A tick for each part, and "Receive all 3 parts". **Set**: both kept.

**Set how many arrived**, **One part came short** (`crew-app-transfer/…`)
- "Pat Marsh is told 1 Flexi hose 300 mm did not arrive." Nothing on Pat's screens shows it. **Missing**

**Transfer received, with undo** (`crew-app-transfer/transfer-received-with-undo`)
- "3 parts, 7 items". **Set**: kept.

**New transfer to another van**, **Choose where it goes** (`crew-app-transfer/…`)
- The stock leaves Van 1 when Sam presses send. **Set**: yes; it is on its way until received.

**Transfer sent, with undo**, **A sent transfer, not received yet** (`crew-app-transfer/…`)
- The sender can cancel until it is received. **Set**: yes.

**Ask the Warehouse for parts**
- Fine as drawn.

**More than the van has** (`crew-app-transfer/more-than-the-van-has`)
- Refused. **Set**: yes for a transfer (using more than the van shows on a job is allowed, flow 4).

**Search finds a part only in another place** (`crew-app-van-stock/search-finds-a-part-only-in-another-place`)
- No button to ask for it from there. **Missing**

**Van stock with no signal**
- See flow 4.

---

## 11. The storeperson's phone

Click-through: `.kim/mockups/trade/walkthrough/11-the-storepersons-phone.html`

Recordings: **Load a van from the warehouse** · **Receive a delivery** · **Count a van** · **The warehouse's stock on the phone**

Not redrawn on 22 Dec. These screens exist only when Stock is on. **Set**: they are given to a
person, not to a job title, so the owner or the office can have them beside their own.

**Warehouse stock**, **A part, opened** (`crew-app-storeperson-stock/…`)
- Looking only. **Set**: ordering from a supplier is the office's (flow 9); the phone can ask the office for more.

**Transfers in the warehouse**, **Load list sent, with undo**
- Fine as drawn.

**Van 2's load list to send** (`crew-app-transfer/van-2s-load-list-to-send`)
- Pat can change each amount. **Set**: yes.

**Deliveries** (`crew-app-storeperson-receive-a-delivery/deliveries`)
- A delivery is "due" because the office typed an order in; no screen for that exists. **Missing** (orders to suppliers, flow 9)
- Reece and Tradelink are this business's suppliers; the list is each business's own.

**A delivery being checked**, **A line that is short or damaged**, **Every line checked** (`crew-app-storeperson-receive-a-delivery/…`)
- Damaged items stay out of stock and the office is told. **Set**: yes.
- "Jo Marsh is told 2 … are short and 1 is damaged." Nothing on Jo's screens shows it. **Missing**

**Delivery received, with undo**, **A delivery that is not listed**
- Fine as drawn.

**Stocktakes**, **New stocktake** (`crew-app-storeperson-stocktake/…`)
- A stocktake can stay open for days while the van works. **Set**: yes.

**Counting**, **Enter a count** (`crew-app-storeperson-stocktake/…`)
- The count is made without seeing the recorded number. **Set**: yes; a setting shows it.

**Every part counted**, **Differences, before the stocktake is finished**, **Stocktake finished**
- "Van 1's stock is set to what was counted." See flow 9: one rule.

**A part used after it was counted**
- The count comes down by itself. **Set**: yes.

**No signal when receiving**
- "Not received: no signal." **Set**: receiving works without signal and is sent later, as in flow 4.

---

## 12. The team: usual hours, timesheets, time off

Click-through: `.kim/mockups/trade/walkthrough/12-the-team.html`

Recordings: **Usual hours for the week** · **Add an exception** · **Approve a timesheet** · **Approve time off** · **Set Liam's TAFE day** · **Go ahead on a TAFE day**

**Redrawn 22 Dec** (the owner, choice 10): each person has usual hours, and a day that differs is
an exception. The menu says "Hours" where it said "Roster". These were the Rostering pack's
screens, built for a gym that fills shifts; a trade crew works the same hours every week.

**How it works.**
- **Usual hours** belong to the person: the days, the start and finish, the unpaid break and where
  they work. They are set once, when the person is added, and changed from a date ("From Mon 14
  Dec"). The person is told.
- **An exception** is one day with different hours: an extra morning, an early finish, a Saturday.
  It is for that day only, and the person is told. The week marks it "this week only".
- **A day not worked** is time off, not an exception. Time off already has its own list, sends the
  day's visits back to be arranged, and has kinds (annual leave, sick, TAFE). One place for a day
  off keeps the two from disagreeing. (My decision; it was not put to the owner.)
- **A training day** (Liam's Thursdays at TAFE) is part of usual hours. Giving hours on it warns,
  and the office can go ahead for that day only (the owner, 22 Dec: "if Liam said he's not going
  to TAFE that day, then they would want to be able to force it through").
- Nothing is offered, taken or made ahead, so Team settings loses those two sentences.
- A business that runs on-call or shift work can still turn the roster on. That is a setting, off
  by default, and is not drawn.

**Team home** (`team-home/team-home`)
- Time off to answer, timesheets to approve, who is away. **Set**: kept.

**Hours: the week** (`roster/roster-week`, redrawn)
- Each person's line says the job, the usual hours and this week's total: "Storeperson · usually Mon to Thu, 7:30 am to 4 pm · 32 h this week".
- A day the person does not usually work reads "Not working". A training day reads "At TAFE".
- The button is "Add an exception". Pressing a person's name opens their usual hours.
- Every usual day still shows as a full cell, so the week is mostly the same line repeated. **Set**: fine for the first version; the build can quieten usual days so the exceptions stand out.

**One person's usual hours** (`roster/a-shift-open`, redrawn)
- The days in groups ("Monday to Thursday, 7:30 am to 4 pm"), the break, the paid hours a week, and this week's exceptions. Two buttons: "Change usual hours" and "Add an exception".

**Change a person's usual hours** (`roster/add-a-shift`, redrawn)
- Days, start, finish, break, where, and the date it starts from. The person is told in one text.
- One set of hours for the days chosen. A person with different hours on different days (a half day on Fridays) needs a second line. **Missing**

**Add an exception** (`roster/add-a-shift`, the approved "Add a shift" with new words)
- Under the day it says what the person usually does that day ("Pat usually doesn't work Fridays.").
- The text to the person ends "That day only."

**Exception added, with undo** (`roster/shift-added-with-undo`, redrawn)
- Pat's Friday reads "7:30 to 11:30 am, 4 h · this week only", and the week's total goes from 32 h to 36 h.

**One day, open** (`roster/a-shift-open`, redrawn)
- The hours, "as usual" or not, the break, and the visits booked that day. Buttons: "Add an exception" and the person's usual hours.

**A warning: Liam is usually at TAFE that day** (`roster/refused-liam-is-at-tafe-that-day`, redrawn)
- **Drawn 22 Dec** (the owner): a warning, not a refusal. Under the day it says "Liam is usually at TAFE on Thursdays. Going ahead changes this Thursday only." The button is "Add anyway and tell Liam".
- His usual hours keep the TAFE day. If TAFE moved for good, the day is changed in his usual hours.
- The reason is not asked for. **Set**: none needed; the exception is on the record with who added it.

**Liam's Thursday added, for this week only** (`roster/shift-added-with-undo`, redrawn)
- His Thursday reads "7 am to 3:30 pm, Van 2, 8 h · this week only", his week goes from 32 h to 40 h, and Undo puts the TAFE day back.
- Van 2's Thursday on the schedule then has Liam on it. **Missing** on the schedule's block.

**Timesheets** (`time/timesheets`)
- Sorted into longer than usual, shorter than usual, as usual, each against the person's usual hours with that week's exceptions. **Drawn 22 Dec** in those words.
- Jo has no timesheet. **Set**: "records time" is set for each person; an office person on a salary is off.
- The crew's phone has no way to record time. **Missing**. **Set**: the day's time comes from the visits (driving and on site), and the person corrects it at the end of the day.
- Time on a job is not joined to the job's labour on the invoice. **Missing**; an hourly job's invoice needs it (flow 6).

**A timesheet, open**, **Timesheet approved, with undo** (`time/…`)
- "in the pay run on Wed 9 Dec". **Set**: Tradies does not pay people. Approved hours go to a payroll package or a file. The market list says no product applies Australian awards by itself. **Fault** in the words; the hand-off is part of choice 9.

**Time off** (`time-off/time-off`)
- TAFE, the Christmas close and sick leave are in one list with annual leave. **Set**: one list, each with its kind.

**A time off request, open**, **Time off approved, with undo** (`time-off/…`)
- Approving sends the day's 5 visits back to Visits to arrange. **Set**: yes, into "Visits to move".
- The crew's phone has no way to ask for time off. **Missing**

**Add time off** (`time-off/add-time-off`)
- Approved at once and the person is told. **Set**: yes, when the office adds it.

**Refused: Priya is already off those days**
- Fine as drawn.

---

### Where a TAFE day is set, and the reason for a day not worked (22 Dec, approved by the owner)

The owner approved "Set Liam's TAFE day" and "Go ahead on a TAFE day" on 22 Dec ("Looks right, next", "Yes, looks good").

- **Where it is set.** In the person's usual hours. Change usual hours lists the days not worked under "Days not worked"; each has "+ Add a reason". The reason is optional.
- **The reasons** (mine, kept short): TAFE, Training, RDO, Other. With no reason the day reads "Not working".
- **What the reason drives.** The week shows "At TAFE" on that day, the person's usual hours read "Not working · TAFE", the text to them says "Thursdays are marked as TAFE", and the warning says "Liam is usually at TAFE on Thursdays". With no reason the warning says they don't usually work that day.
- **The warning** is the design system's warning block (the Alert part's warning kind: `--warning-bg`, `--warning-border`, `--warning-foreground`), with its icon, readable in light and dark. The deposit warning over a state's limit uses the same block, and so does any other warning that can be gone past.
- **Who sees the reason** (my suggestion, not drawn): whoever manages hours, and the person. Crew mates see "Not working" only, because a reason can be private (a medical day, a second job). **Missing**: no rule for this today.
- **For the owner to decide, not decided here: TAFE pay and hours.** Whether a TAFE day counts as paid hours on the timesheet sent to payroll, or is left off and handled in payroll. Awards generally require an apprentice to be paid for training time, so most businesses will need it counted somewhere. The mock-ups count Liam at 32 h a week and say nothing about pay for Thursday.

### The words, flows 1 to 13 (22 Dec)

Gone through with the `ux-writing` skill and the wording rules (U38 to U41). Words only; no screen works differently.

| Was | Now | Where |
| --- | --- | --- |
| Fix the number | Fix the mobile number | 2, a text that failed |
| An amount | A fixed amount | 1, the deposit on a quote |
| Approve | Approve time off | 12 |
| Kind | Type of time off | 12 |
| Cover | Covered by | 12 |
| Getting in | Access notes | 1, 13, a property |
| are told in 5 seconds. | will be told in 5 seconds. | 2, 3, booking and moving a visit |
| 4 h of it is overtime, in the pay run on Wed 9 Dec. | 4 h of it is overtime. | 12, the timesheet |
| Something else (a reason) | Other | 12 |
| Thursdays are down as TAFE | Thursdays are marked as TAFE | 12 |

Listed, not changed (it would change a screen): the heading "What has happened" on a work order may double the History tab.

## 13. Properties and the settings pages

Click-through: `.kim/mockups/trade/walkthrough/13-properties-and-settings.html`

Recordings: **A property and its repeat fault** · **Jobs settings** · **Agencies and builders in one list** · **An electrician with no agency work** · **Stock settings** · **Team settings**

**Where it assumed one way of working.** Properties were rentals, each with a tenant, a landlord
and an agency. Jobs settings had an agency's rules and a plumber's three prices.

**What it needs for every trade.** Every address worked at is kept, whoever owns it. The settings
are where a business says which trade it is and how it works; that is the table near the top of
this page.

**Properties** (`properties/properties`)
- Under Jobs in the menu, and grouped by agency. **Set**: it lists every address the business has worked at. A rental shows its tenant, landlord and agency; a customer's own place shows the customer. It stays "Properties" under Jobs (my pick, choice 2).
- "Repeat faults · 2". **Set**: a repeat is the same type of work at the same address within 12 months (a setting).

**One property** (`properties/one-property`)
- Tenant, landlord, agency, how to get in, and every job there. Fine.
- "Photos 23" and "History" have no page. **Missing**
- What is fitted at the place (the hot water unit, the switchboard, the air-conditioner, with its age) is not kept. The market list has it in every product that does servicing. **Missing**, and it is what repeat service visits hang from.

**A property with its first work order**, **No properties yet**
- Fine as drawn.

**New property** (`properties/new-property`)
- The landlord is a name only. **Fault**: a phone and an email.
- The form asks for an agency. **Set**: only when the business takes work orders.

**Jobs settings, with what each trade chooses** (`jobs-settings/jobs-settings`) **Drawn 22 Dec**
- New first section, "The business": "Our trade is Plumbing and gas", "The person who does the work is called a plumber".
- "Work orders" starts with a switch, "Other businesses order work from us". Off, the section and everything about agencies goes.
- "Visits" gains "First ask for a time by text".
- New section "Quotes": valid for 30 days; a deposit of 10% when a quote is accepted; a bigger job can be paid in stages; work not on the quote waits until the customer accepts it.
- "Prices" gains the out-of-hours call-out, the out-of-hours hourly rate, and what out of hours is.
- "The text gives the day, the window and the plumber's name." Every text drawn names nobody. **Fault**: the sentence becomes a switch, "Texts name the person coming", off.
- Three prices only. **Set**: the list of types of work under them is the business's price list: for each, the licence, the usual length, how it is priced and the fixed price if it has one. A new business starts with its trade's usual list and changes it. The market list has starter price lists in ServiceTitan and FieldEdge. A real list is long, so it needs search. **Missing**
- Not drawn here yet: the settings that belong to each business that orders work (flow 7), and the wording of each text.

**An electrician with no agency work: one list called Jobs** **Drawn 22 Dec**
- A second business, Bright Spark Electrical. No Work orders tab, no Properties in the menu, the menu item and the page are "Jobs", the button is "New job".
- The same six groups and the same ways to price, with an electrician's work: a fault at call-out and hourly, ceiling fans at a fixed price, a switchboard to quote, a two-day job booked.

**A carpenter who works for agencies and builders: the tab is Accounts** **Drawn 22 Dec** (my pick, choice 1)
- A third business, Corrigan Carpentry. The tab under People is "Accounts", the button is "New account", and each row starts with its kind: "Agency · Newtown", "Builder · Marrickville".
- With one kind the tab is that kind's word, as Marsh's "Agencies" is. The kinds come from Jobs settings ("Other businesses order work from us").
- A builder's terms differ from an agency's (payment claims, retention). **Missing**; it is later in the build plan.

**Stock settings** (`stock-settings/stock-settings`)
- The Warehouse is at "22 Carrington Road" here and "14 Sydenham Road" everywhere else. **Fault**
- "212 parts" in the Warehouse; the Stock table shows 17. **Fault**
- "The office checks each difference before stock is changed" disagrees with the screens. **Fault**; see flow 9.
- A part with no price is cost plus 40%. **Set**: the business's markup, a setting; 40% is this business's.
- A van has a make and a number plate here. Nothing else uses them.

**Team settings** (`team-settings/team-settings`)
- **Drawn 22 Dec**: the section is "Hours". "A shift can be offered and taken" and "Duty shifts are made 8 weeks ahead" are gone, and the other sentences say "usual hours" where they said "the roster".
- "5 checks" on a duty is still the gym's word. **Fault**
- "Staff record the time they work in the app": the crew app has no such screen. **Missing**

---

## 14. A one-person business on the phone

Click-through: `.kim/mockups/trade/walkthrough/14-one-person-on-the-phone.html`

Recordings: **One person: a call becomes a booked job** · **A missed field on a new job** · **One person: quote on site** · **One person: invoice and get paid**

**New 22 Dec** (the owner, choice 6). Mel is an electrician who works alone, as Brightside
Electrical. There is no office and no desk. Everything in flows 1 to 7 that the office does, Mel
does on the phone, between jobs. The screens are drawn from the crew app's own parts.

**What is the same as the office.** The same job, the same three ways to price it, the same quote
and deposit rules, the same invoice, the same saved messages. Only the size of the screen differs.

**What a business of one does not see.** No crews to choose (every visit is Mel's), no "Who is
told" beyond the customer, no work orders unless agencies are switched on, no timesheets, no stock
places beyond the van.

**Today, before the call**
- Three groups: today's jobs in time order, jobs waiting on a customer (a quote sent), and what is owed. One button: "New job".
- This is the crew's "My day" with the office's two lists folded in. **Set**: for a business of one it is the first screen; with more people, a person who also runs the office sees it and the crew sees "My day".

**New job, typed in after a call** (redrawn 22 Dec: the form opens empty and is filled in)
- First name, Last name (optional), Mobile, Address, "+ Add email", The work, Type of work, then the way it is priced: call-out then by the hour, fixed price, or quote first.
- A customer who has rung before is found by the mobile number as it is typed. **Missing**
- Dictating the job in place of typing it. **Set**: later.

**Book it into your own day**
- Two times are offered from the gaps in Mel's own day, with the drive from the job before, and "Another time".
- The text to the customer is the saved message "Confirm the time", shown before it is sent. One press books and texts.
- A job that runs for days is booked the same way from "Another time" (days, not a window). **Missing** on the phone; the office sheet is drawn in flow 2.

**Today, with the new job booked**
- The job is in its place in the day, and the top of the screen says it is booked and texted.

**On the job**
- What has been done so far, each line priced: the call-out, labour, parts. "Add labour or a part", "Photos", "Quote for more work".
- Labour is typed in. **Set**: it comes from the time on site (Arrived to Finish), and Mel corrects it.

**A quote written on site** (redrawn 22 Dec so every part is seen going in)
- It starts empty: the title is typed, there are no items and the total is $0.00.
- "Add an item" opens the price list, with what is often used for this type of work first, then "Search the price list", then "Add a one-off item" for something not in it. An item already on the quote is ticked.
- Three items go in one at a time and the total adds up after each: $104.50, $167.75, $187.55.
- The deposit starts at the usual 10% and shows the amount. Pressing it gives 10%, another per cent, a fixed amount or no deposit, for this quote only. Mel picks no deposit, since the work is done today.
- Quantities are 1 each here. Changing a quantity or a price on a line is **Missing**.
- Sent by text with a link. The job then says the quote is not accepted yet, with "View the quote as Nick sees it" and "Mark as accepted".
- **What the customer sees** is the page the link opens, on the customer's own phone: the lines, the total and "Accept quote". It is drawn from the app's parts as a stand-in; the customer's page will wear the business's own brand.
- A quote for a job not started is written from the job in the same way, and waits under "Waiting on a customer".

**The quote accepted**
- The quote's lines join the job, marked with the quote's number. The top of the screen says when and how it was accepted.

**The invoice, made from the job**
- Every line already recorded, labour added up, GST, the total, and who it goes to. "Change the invoice" before it is sent.

**Get paid: the ways**
- Tap to Pay on this phone, the pay link, cash, bank transfer. "Due in 7 days if it is not paid now."
- **Tap to Pay on this phone** is the phone's own card reader screen, drawn as a plain stand-in. It needs the payments provider's phone kit and the card schemes' approval for each phone model. If that slips, the link in the text is the way to be paid on the spot.

**Paid, and what is left to do**
- The receipt is texted. One thing is left: the certificate of compliance for the safety switch. **Set**: a type of work that needs a certificate adds it to the job when the work is done.

**The words** were gone through on 22 Dec with the `ux-writing` skill and the wording rules (U38 to U41), after the owner found "Something not on the list" too literal. The changes: "Add a line" to "Add an item" and the heading "Items"; "Something not on the list" to "Add a one-off item"; "What the quote is for" to "Title"; "Done so far" to "Work so far"; "Goes to" to "Send to"; "Card on this phone" to "Tap to Pay on this phone"; "Nick pays by the link" to "Pay link"; "See what Nick sees" to "View the quote as Nick sees it"; "Nick said yes in person" to "Mark as accepted"; "Another per cent" to "Another percentage"; "Book Nick Papas" to "Book a time for Nick". "Call-out, then by the hour" and "Change the invoice" were kept because the approved desk screens use the same words.

**Not drawn for one person yet.** Chasing an unpaid invoice from the phone; the price list; setting the business up on the phone (trade, prices, bank details, logo); a multi-day job on the phone; the accounts package connection (it is set up once on the web).

---

## What is missing altogether

Not on any screen, and a trade business will look for it. The first four are needed by every trade.

1. **The crew recording the job:** photos, notes, a checklist, the time, a signature, "it will cost more". The office screens all assume these arrive.
2. **A customer's own view:** a link to accept a quote or a variation, pay a deposit or an invoice, and see when the visit is. (Stage 39 step 6, not built.)
3. **Writing a quote:** lines from the price list, options to choose from, stages. Only the finished quote is drawn.
4. **Setting the business up:** the trade, the address work orders are forwarded to, the text sender, the bank details and logo on an invoice, the accounts package.
5. **An estimate** that is not a fixed price, with the point where the customer is asked.
6. **Paying on the spot** by card on the phone. **Drawn 22 Dec** in flow 14, with a stand-in for the card screen.
7. **Materials bought for a job**, and **orders to suppliers**.
8. **A job that runs for days** on the schedule and on the crew's phone. In the first version (the owner, choice 5); still not drawn on either.
9. **Repeat service visits** (a yearly gas heater service, monthly garden maintenance), and **what is fitted at a place**.
10. **Certificates** where a type of work needs one.
11. **Subcontractors**: giving part of a job to another business, and keeping their licence and insurance dates.
12. **A map** anywhere: the schedule, the runs and the crew's day.
13. **Retention and payment claims** for work under a builder.

## Route planning services

The owner chose a bought service, off by default (choice 7). None is chosen or signed up to. The
planner's job in flow 8: take tomorrow's visits, each with a window, a length and what licence it
needs, and the crews with their hours and where they start, and give each crew a run in order.

| | Google Route Optimization | NextBillion.ai Route Optimization | Amazon Location (Optimize Waypoints) |
| --- | --- | --- | --- |
| Plans every crew at once | Yes (its Fleet Routing price applies from two vehicles) | Yes | No: one vehicle a request, up to 50 stops |
| Time windows and visit length | Yes | Yes, and a window can be made soft | Yes, on its dearer "Premium" price |
| A visit that needs a licence (gas, a second person) | Yes, by which vehicles may take a visit | Yes, "skills" on visits and vehicles | No; we would split visits between crews ourselves |
| Crew hours and start points | Yes | Yes | Start and end only |
| How it is charged | For each visit in a request; one price for a single vehicle, a dearer one for a fleet, less with volume | By vehicle, not by request (its own pages; prices on asking) | For each request, two prices |
| What it adds for us | A second cloud account and its key | A new supplier and a contract | Nothing new: the host is moving to AWS |
| Good fit | Flow 8 as drawn | Flow 8 as drawn, and service visits are what it is sold for | A sole trader or one van: "put my day in the best order" |

How I would weigh them (not a choice):

- **Flow 8 as drawn needs a planner for several crews at once**, which rules out Amazon's by
  itself. It suits the business of one in flow 14 and costs nothing to connect.
- **Google and NextBillion both do all of flow 8.** Google charges for each visit planned, so a
  day planned three times costs three times. NextBillion charges by vehicle, which suits planning
  again whenever something changes, but its price is not published.
- **An open-source planner (VROOM, the engine behind openrouteservice) is a fourth way**: it is
  free, handles windows, lengths and skills, and could run on our own AWS box. That is building
  less than writing one, but it is ours to run, and it still needs road travel times from somewhere.
- **Every one of them also needs each address as a point on a map** (geocoding), which is a
  separate service and a separate price. Start driving (flow 4) hands the address to the phone's
  own maps app and needs none of this.
- **Prices were not confirmed.** The published pages give how each is charged but the figures were
  not in what I could read; they need checking on each supplier's price page before a choice.

Sources: [Google Route Optimization usage and billing](https://developers.google.com/maps/documentation/route-optimization/usage-and-billing), [NextBillion.ai Route Optimization API](https://docs.nextbillion.ai/optimization), [NextBillion.ai for home service businesses](https://nextbillion.ai/feeds/service/home-service-scheduling-api), [Amazon Location: Optimize waypoints](https://docs.aws.amazon.com/location/latest/developerguide/actions-optimize-waypoints.html), [Amazon Location routes pricing](https://docs.aws.amazon.com/location/latest/developerguide/routes-pricing.html), [openrouteservice plans](https://openrouteservice.org/plans/).

## The build plan

What the first version holds, in the order to build it. Sizes are rough: **S** is days for one
build session, **M** is one to two weeks, **L** is more than two weeks or several sessions. Each
step becomes a stage step with its own spec; nothing here is agreed as a spec yet.

### What the first version holds

For every trade, with one person or fifteen:

1. A job from the first word to the money: a customer job or a work order, priced by the hour, at
   a fixed price or by a quote, with deposits, stages and variations; booked for a window or for
   whole days; done on the phone; reported; invoiced; paid.
2. Texting from one message writer, with saved messages.
3. The schedule by crew, for the week and the day, with "To arrange".
4. The phone: the crew's day, and the whole job for a business of one.
5. Usual hours with exceptions, timesheets, time off.
6. Xero.

Not in the first version: route planning (a bought service, off by default, built after), stock
beyond a part used on a job (the warehouse, vans, transfers and stocktakes follow), orders to
suppliers, MYOB, the storeperson's phone, repeat service visits, certificates, subcontractors,
payment claims and retention.

### What the Jobs pack already does

From `packs/jobs` and stage 39's status (6 of 10 steps built).

| Already there | Where |
| --- | --- |
| Jobs on a pipeline of stages (Enquiry to Paid), with accepted, signed off and invoiced set only by the host | Stage 39 steps 1 and 5 |
| Fixed price, or time and materials, with charge-out rates (Standard, After hours, Apprentice) | Step 5 |
| Sites with hazards; visit types with a usual length, a checklist and a qualification | Step 5 |
| Visits with an arrival window, booked, on the way, on site, done, missed, cancelled | Step 5 |
| A crew on a visit, never in two places at once; moving a visit moves its crew | Steps 2 and 5 |
| Lines: estimate, variation, material, labour, with price, cost and tax | Step 5 |
| Variations: proposed, approved, declined, withdrawn; approved on the business's phone, with a kept record | Steps 4 and 5 |
| The customer signing off the work on the phone | Step 4 |
| Agency, property manager, landlord and tenant on a job | The platform's parties |
| A job's lines onto an invoice, each billed once | Step 8 |
| A crew member sees only their own jobs and visits; prices hidden without the permission | Steps 3 and 5 |
| The office's blocks: work orders and schedule; the phone's: my day and parts | `packs/jobs/blocks` |
| Invoices, quotes and credit notes; recording a payment | Stage 35 (6 of 12) |
| Usual-hours building blocks: shifts, qualifications, time off, timesheets | Stages 45 and 58 |
| Xero: 4 of 9 steps | Stage 61 |

### What is missing, in build order

| # | Step | What it adds | Builds on | Size |
| --- | --- | --- | --- | --- |
| 1 | The trade's settings | The trade and its word for a person, whether other businesses order work and their kinds, visits, quotes and deposits, prices in and out of hours, the price list by type of work with a starter list for each trade | Jobs settings (drawn) | M |
| 2 | Ways to price, and urgent | Call-out then hourly, fixed price for a type of work, quote first; urgent on a job, first in its group everywhere | Jobs' two ways to charge and its rates | M |
| 3 | Work orders | The agency's number and spending limit on a job, the six groups, typing one in. Arriving by email is its own later step (stage 36) | Parties, stage 39 | M |
| 4 | The message writer and texting | One conversation with a person, saved messages, the reply shown, a real text provider | Stage 30 (3 of 8), the approved design | L |
| 5 | Quotes for a job | Writing a quote from the price list, the deposit (changed on one quote, warned over a state's limit), stages, and acceptance moving the job | Stage 35 step 6, stage 39 step 9 | L |
| 6 | The customer's link | Accept a quote or a variation, pay a deposit or an invoice, see the visit time, with no account | Stage 39 step 6, stage 35 step 8 | L |
| 7 | The schedule by crew | Crews (a vehicle and its people), the week and day by crew, "To arrange", Book and Move with "Who is told", a visit that fills whole days as one bar | Jobs' schedule block, stage 96 | L |
| 8 | Usual hours | Usual hours on a person, exceptions (a training day warns and can be gone past for one day), Hours in place of Roster, crews following them, time off sending visits back | Stages 45 and 58 | M |
| 9 | The crew's day on the phone | The day in order, Start driving with the on-the-way text and directions, Arrived, photos, parts and labour, running late, the customer's sign-off | Jobs' native my-day block, stage 39 step 7 | L |
| 10 | Time on a job | Time from Arrived to Finish becomes labour lines and the timesheet | Stage 39 step 8b, stage 58 step 7 | M |
| 11 | The whole job on the phone, for one person | Today with what is waiting and owed, New job, book into your own day, quote on site, invoice from the job, payment by link, cash or transfer | Steps 2, 5, 6 and 9 | L |
| 12 | Card on the phone | Tap to Pay through the payments provider's phone kit | Step 11, stage 50 | M, plus the card schemes' approval |
| 13 | Over the limit | Asking the agency, chasing, booking refused until it answers | Steps 3 and 4 | S |
| 14 | Job report and invoice | The report with photos, the invoice to the agency for the landlord, the invoice waiting on its report, emailing both | Stage 35, stage 39 step 8 | M |
| 15 | Getting paid | Recording a payment, the statement of overdue invoices, Accounts by kind | Stage 35 | M |
| 16 | Xero | Customers, invoices and payments across, approved hours out as a file | Stage 61 steps 5 to 9 | M |
| 17 | Setting a business up | The first-run: trade, prices, the text sender, bank details and logo, the people and their usual hours | Step 1 | M |

After the first version, in this order: a part used on a job coming off the van, then stock at
several places (stage 37); route planning with the chosen service; the storeperson's phone;
orders to suppliers; MYOB; repeat service visits and what is fitted at a place; certificates;
subcontractors; payment claims and retention; working with poor signal.

### Notes on the order

- Steps 1 to 3 make a job real for every trade and need nothing outside Jobs. They can be built
  side by side.
- Step 4 is the longest wait on someone else: a text provider's account. Until it is live, texts
  are a stand-in and steps 6, 9 and 11 are tested against that.
- Steps 5 and 6 are what let a business of one use it at all, so they come before the schedule.
- Step 11 is put ahead of the storeperson's screens and of stock, as the owner chose. It reuses
  steps 5, 6 and 9, so most of its size is the Today screen and booking into your own day.
- Step 12 can slip without holding step 11: the link in the text is the way to be paid on the spot.
- Every screen in these steps is one of the mock-ups in `.kim/mockups/trade/walkthrough/`, and is
  checked against it when built. Screens marked **Missing** in this plan are drawn and agreed
  before their step is built.
- About seven of the steps are L. With two or three build sessions side by side, the first
  version is a matter of months, not weeks. That is a guess from the sizes above, not a measured
  rate.
