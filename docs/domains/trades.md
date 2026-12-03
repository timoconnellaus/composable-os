# Trades

Status: **agreed (owner, 2026-12-03)**, from the interview "Trades, insurance and law: what each
must do first". A first customer is lined up; its four first features are the owner's own words.

## Who it is for

A small trade business of 2 to 15 people: electricians, plumbers, air-conditioning, handymen. An
office (often the owner's partner, or one admin) takes the work, books it and plans the day; crews
of one to three work from vans and record what they did on a phone, often with poor signal. Much of
the work comes from **real estate agencies**: their property managers send work orders for rental
properties, the tradie arranges access with the tenant, and reports and invoices the agency (or the
landlord it acts for). The rest comes from householders and small businesses, most of whom never
make an account.

| Who | Uses it to |
| --- | --- |
| Owner | See what is booked, what is in stock and where, what is owed |
| Office (dispatcher) | Take work orders and enquiries, book visits, plan every crew's route for the day, order stock |
| Crew (a technician, an apprentice) | See today's visits in order, get there, record time, parts used from the van, photos and a checklist |
| Storeperson (often the owner or office) | Receive stock into the warehouse, load vans, run stock takes |
| Property manager (at an agency) | Send a work order, see it booked and done, get the report and the invoice |
| Tenant | Agree a time for access |
| Customer (a householder) | Agree a time, pay the invoice by link |

Australian specifics: GST on every invoice; licences per trade and state; an agency pays on behalf
of a landlord, quoting its own work order number; entry to a rented home needs the tenant told in
advance (notice periods are set by each state's tenancy law).

## The first version

The owner's four first features, for the customer lined up:

1. **Stock management**: stock per place (the warehouse and each van), moves between them, parts
   used on a job taken off that van, and stock takes that record the differences.
2. **Scheduling**: visits booked with a crew, nobody booked in two places at once.
3. **Route planning for the whole team at once**: who goes where today, in what order, optimised
   for driving time, within each visit's time window.
4. **Real estate work**: work orders from agencies' property managers; access arranged with the
   tenant; the report and the invoice to the agency (or the landlord).

Also in the first version: the crew's phone (address, time, parts, photos, checklist) and an
invoice from the job, paid online.

Not in the first version (second wave): quotes accepted by link, variations approved by the
customer, the customer's sign-off, Xero, repeat service visits, compliance certificates, reorder
points and purchase orders to suppliers.

## Glossary

| Trades word | Means | Platform word |
| --- | --- | --- |
| Job | A piece of work for a customer, from the first call to paid | `jobs.job` (a staged record) |
| Work order | A job sent by an agency, with its own number and a spending limit | a job whose customer is an agency |
| Agency, property manager | The real estate business and the person there who orders the work | core organisation and person |
| Landlord (owner) | Who owns the property and, through the agency, pays | core person, a party on the job |
| Tenant | Who lives there and gives access | core person, a party on the job |
| Approval limit ("not to exceed") | What the tradie may spend before asking the agency | a field on the job |
| Property, site | Where the work is: an address, its hazards, its tenant | `jobs.site` |
| Visit | One booked time at the site | `jobs.visit` |
| Time window | When the tenant or customer said someone may come | the visit's arrival window |
| Crew | The people on a visit | `jobs.assignment` (each a shift, `staffed`) |
| Run (route) | One person's (or van's) visits for a day, in order | none yet |
| Van | A vehicle, a stock place, and usually one crew | none yet |
| Warehouse | Where stock is kept and vans are loaded | a stock place, none yet |
| Part (material) | Something kept in stock and used on jobs | a stocked object |
| Stock take | Counting a place and recording the differences | a count (`stockMoves` set) |
| Transfer | Moving stock from the warehouse to a van, or van to van | a stock move between places |
| Job report | Photos and notes sent to the agency when the work is done | none yet |
| Invoice | What the agency, landlord or customer owes | core invoice (stage 35) |
| Licence | A person's right to do a kind of work | a qualification (`qualified`, Rostering) |

## Objects

Jobs is not yet in stage 86's role table; the roles below are proposed for it.

| Object | Role | From | Notes |
| --- | --- | --- | --- |
| Job (work order) | work | Jobs | Queue: new work orders, waiting for access, to book, done and not invoiced |
| Site (property) | library | Jobs | With its tenant, landlord and agency, and its jobs |
| Job party | core party | core (stage 89 step 5) | Agency, property manager, landlord, tenant: roles Jobs declares (ADR 1141) |
| Visit | scheduled | Jobs | The schedule: a week by person, and the day's runs |
| Crew place | log, `partOf` visit | Jobs | A shift on the roster |
| Run | scheduled | none (gap) | One van's visits for a day, in order, with drive times |
| Line | log, `partOf` job | Jobs | Material and labour lines; a part used comes off the van |
| Part | library | none (gap) | Stocked, at several places |
| Stock place | setup | none (gap) | The warehouse and each van |
| Transfer, stock take | log | none (gap) | Moves between places; a count and its differences |
| Invoice | work | core (stage 35) | Queue: unpaid and overdue; billed to the agency, landlord or customer |
| Visit type | setup | Jobs | Its checklist and the licence it needs |
| Rate | setup | Jobs | |
| Pipeline, stage | setup | Jobs | Seeded "Trades" today; moves to the product's setup (stage 91) |
| Time entry | log | core (stage 58) | On the job and the person |

## Slices

- **Jobs**: Home (what waits today), Jobs (the queue and the board), Schedule (visits by person
  and the day's runs), Invoices; Jobs settings (pipelines, visit types, rates, checklists).
- **Stock**: Stock (by part and by place), Transfers, Stock takes; Stock settings (places, parts).
- **Team**: Roster, Time, Time off (Rostering and Timesheets, as the gym has).
- **Across**: People (customers, agencies, tenants, landlords), Payments, Reports, Settings.

A crew account sees one place on the phone: My day (today's run in order), with their van's stock.

## Day in the life

1. **The office, first thing.** Jo opens Today: four new work orders from two agencies, each with
   its number, a property and a tenant to call; two done jobs not invoiced. For each work order she
   texts the tenant for a time; replies set each visit's window. She books the visits, and the
   schedule refuses Sam for a job that overlaps his morning. At 3pm she plans tomorrow: the
   planner takes every visit with its window, length and the licence it needs, every van with its
   crew and where it starts, and lays out each van's run in order with driving times. She moves one
   visit by hand, the runs adjust, and she sends them; each crew sees theirs on the phone.
2. **The crew, on the road.** Sam opens My day: five visits in order. At the first, a leaking tap
   at a rental, he sees the address, the tenant's name, the hazards and the checklist. He records
   two washers and a cartridge from his van (the van's stock goes down), takes photos before and
   after, ticks the checklist, and his time runs from on site to done. The job report (photos and
   notes) goes to the property manager. The repair would cost more than the approval limit at the
   third job, so he stops and the office asks the agency (later, by link).
3. **Stock, Friday.** Pat receives a delivery into the warehouse, then loads each van from what it
   used this week (a transfer per van, suggested from the week's use). On the last Friday of the
   month he runs a stock take of van 2: he counts each part, and the differences are recorded with
   who counted. The office invoices the week's done jobs: each work order is billed to its agency
   with the agency's number and the landlord's name; householders get a link and pay by card.

## Needs and how each is met

| Need | Met by | Where, or what is missing |
| --- | --- | --- |
| **Stock** | | |
| Parts kept in stock, not sold through a shop | Platform (partly) | `stock` and `stockMoves` (stage 37 steps 1 and 2, built) count a record moved by `stockMoves`; the only stocked object today is the Shop's variant. A parts object needs a pack: Shop, or Stock split from it (approach 3's question) |
| Stock at several places (warehouse, each van) | Gap | Designed in stage 37, not built (step 14, waiting for "a trades client who needs it": this one) |
| Transfers between places | Gap | Comes with stock at several places |
| A part used on a job comes off that van | Gap | Jobs' material lines do not move stock; needs a line to be a `stockMoves` remove at the crew's van |
| Stock takes with differences | Pack (not built) | Counts (stage 37 step 6), per place once step 14 is built |
| Receiving stock into the warehouse | Pack (not built) | Receipts (stage 37 step 6) |
| **Scheduling** | | |
| A job moving through stages | Pack | Jobs (built, stage 39 step 5) on `stages`; the pipeline moves to the product's setup (stage 91) |
| Visits booked with a crew, nobody in two places | Pack and Platform | Jobs visit and crew place on `staffed` with `timesFrom` (built) |
| Only a licensed person on that kind of work | Platform | `qualified` through the visit type (Rostering, built) |
| A time window agreed with the tenant | Pack | The visit's arrival window (built) |
| **Route planning** | | |
| Vans, each a stock place with a crew and a start point | Gap | No vehicle object; locations (stage 64) are the business's own sites |
| Every visit's position on a map | Gap | Sites hold an address, not a position; no geocoding connection |
| Planning every van's run at once, optimised for driving time within windows and licences | Gap | No routing or optimisation connection (a gatekeeper to a route optimisation service) and no run object; the plan must respect `staffed` and `qualified` |
| Moving a visit by hand and the runs adjusting | Gap | As above |
| A crew's day in order on the phone, with directions | Gap | The phone view (Jobs step 7) plus the run |
| **Real estate work** | | |
| Work orders from agencies, with their number and approval limit | Pack (partly) | A job with an organisation (built); the agency's number and limit are fields Jobs lacks |
| Work orders arriving by email from agencies' systems | Platform (not built) | Inbound email (stage 36 step 2); reading a work order out of an email is new |
| Agency, property manager, landlord and tenant on a job, each with a role | Platform (not built) | Parties, a core record (stage 89 step 5, ADR 1141) |
| Texting the tenant for a time and recording it | Platform (not built) | Texts (stage 30, waits on the first client's provider accounts) |
| The job report (photos, notes) to the agency | Gap | Media (stage 28) holds the photos; nothing sends a report of a record |
| Invoice to the agency on the landlord's behalf | Platform (partly) | Core invoices (stage 35, steps 1 to 5 built) to an organisation; "on behalf of" and the agency's number on the invoice are not there |
| **Also first** | | |
| The crew's phone: today's visits, address, hazards, parts, photos, checklist | Pack (not built) | Jobs step 7 (blocks and screens), the `mine` reach (built), checklists (ADR 0650, built) |
| Time on the job | Platform (not built) | Time entries with `workedOn` (stage 58 step 7) |
| Invoice from the job, paid online | Pack and Platform (not built) | `billable` (stage 39 step 8) and invoice payment by link (stage 35 step 8) |
| Working with poor signal | Gap | Nothing queues a crew's writes offline |
| Screens for each object | Gap | Jobs has no blocks; stage 86's patterns and approach 2's bindings would draw them |
| Words: job, work order, crew, van, run | Product | The product's glossary (stage 86 Part H) |
| **Second wave** | | |
| Quotes accepted by link; variations; sign-off | Platform (not built) | Stage 35 step 6, stage 39 steps 4 and 6 |
| Xero | Platform (not built) | Stage 61 steps 6 and 8 |
| Repeat service visits | Gap | `recurring` exists; nothing makes visits of a job from a service agreement |
| Compliance certificates | Gap | Nothing fills a document from a record's fields |
| Reorder points, purchase orders | Pack (not built) | Shop (stage 37 step 6) |

## The first version's gaps, by layer and owner

Every line above not yet met, with the layer that would meet it and the stage that owns it.

| Gap | Layer | Owner |
| --- | --- | --- |
| Stock at several places, transfers | Behaviour (`stock` and `stockMoves` gain a place) | Stage 37 step 14 (its trades client is this one) |
| Stock takes and receipts | Pack | Stage 37 step 6 |
| A parts object stocked but not sold | Pack | Stage 37 (Shop) or a Stock pack split from it: stage 78's question (approach 3) |
| A part used on a job comes off the crew's van | Pack (Jobs' material line moves stock) | Nobody yet: a new Jobs step after stage 37 step 14 |
| Vans (a vehicle, a stock place, a crew, a start point) | Pack | Nobody yet: the route planning stage (new) |
| Positions of sites on a map (geocoding) | Platform (a gatekeeper) | Nobody yet: the route planning stage (new) |
| Planning every van's run at once, optimised | Platform (a routing gatekeeper) and pack (the run) | Nobody yet: the route planning stage (new); the run takes `scheduled` (stage 89 step 4) |
| The crew's day in order on the phone | Pack | Stage 39 step 7, with the run |
| The agency's number and approval limit on a job | Pack | Stage 39 (a new Jobs step) |
| Work orders arriving by email | Platform | Stage 36 step 2 (inbound email); reading the order out of it: nobody yet |
| Parties on a job | Platform (core record) | Stage 89 step 5 |
| Texting the tenant for a time | Platform | Stage 30 |
| The job report to the agency | Pack | Nobody yet: a Jobs step (photos from stage 28's media) |
| Invoice to the agency on the landlord's behalf | Platform (core invoice) | Stage 35 (a new step), with `billable` (stage 39 step 8) |
| Time on the job | Platform | Stage 58 step 7 |
| Invoice paid online | Platform | Stage 35 step 8 |
| Working with poor signal | Platform | Nobody yet |
| Screens for every trades object | Product and platform (patterns and bindings) | Stage 86 and approach 2's amendment; Jobs step 7 |
| Words (job, work order, van, run) | Product | Stage 86 Part H, the trades product (stage 91) |

**Gaps in the first version:** stock at several places and parts used from a van; vans, positions
and the route planner (a new connection); parties with roles on a job; the job report; working
offline; screens. The scheduling half is built. The trades product is mostly platform work first,
not composition.
