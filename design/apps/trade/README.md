# Tradies designs

The FigCraft designs of the Tradies product: the office's staff app in `staff/` (desktop 1280 and
phone 390) and the crew's phone app in `mobile/`. Rules for every design are in
[`design/README.md`](../../README.md); what the owner agreed these screens are is in
`.kim/plans/2026-12-08-tradies-staff-app-the-first-three-areas.md`.

## The frame: slices

Every staff screen sits in `staff/_shell.figcraft`, published as the library **Trade shell**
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
| **Stock** | Home, Stock, Transfers, Stock takes, Stock settings | |
| **Team** | Home, Roster, Time, Time off | |
| Across the business (under every slice's menu) | People, Payments, Reports, Settings | People: People, Agencies |

Decided here, for the owner to confirm:

- **Properties are in Jobs.** A property is where the work is (the job's site, with its tenant,
  landlord and past jobs), and the office reaches it from a work order.
- **Agencies are under People → Agencies.** An agency is an organisation with its property
  managers, and invoices and payments reach it as well as jobs, so it sits across the business.
- **"Customer jobs"** is the tab for work from householders and businesses, from the domain's
  "customer (a householder)"; an agency's work is always a work order. The owner has not agreed it.
- **Labels follow U38:** each is understood by itself, and a text layer that carries a label is
  named by its message key (`trade.<screen>.<what>`). The arrange-access screen is titled
  "Visits to arrange", the same words as its tab.
- The top bar shows the business's name, as PR #650 does.

## The cast

Every trades design uses these, so files agree. Today is **Tuesday 8 December 2026**.

**The business.** Marsh Plumbing & Gas, plumbers and gasfitters, Marrickville, Sydney NSW
(02 9555 0142). Dan Marsh owns it. **Jo Marsh** runs the office and is the person signed in.

**Technicians and vans**

| Who | Licence | Van |
| --- | --- | --- |
| Sam Okafor | Plumber, gasfitter | Van 1 |
| Dale Nguyen | Plumber | Van 2 |
| Liam Kelly | Apprentice, works with Dale | Van 2 |
| Priya Shah | Plumber, gasfitter | Van 3 |

Stock places: the **Warehouse** (Unit 4, 14 Sydenham Road, Marrickville), **Van 1**, **Van 2**,
**Van 3**. Pat Marsh (Dan's brother) receives deliveries and runs stock takes on Fridays.

**Agencies and their property managers**

| Agency | Suburb | Property managers | Its numbers look like |
| --- | --- | --- | --- |
| Inner West Property Co ("Inner West") | Newtown | Hannah Lim, Marcus Reid | WO-48213 |
| Belle & Hart Real Estate ("Belle & Hart") | Leichhardt | Olivia Grant, Tom Petrakis | BH-11907 |
| Cooks River Realty ("Cooks River") | Dulwich Hill | Nadia Haddad | M-2291 |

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

**Work orders** (12 open)

| Agency's number | Property | Property manager | What is wrong | Spending limit | Where it is up to |
| --- | --- | --- | --- | --- | --- |
| WO-48213 | 17 Albermarle Street | Hannah Lim | Hot water system leaking at the base | $500 | New: by email, today 8:12 am |
| M-2291 | 3/41 Wardell Road | Nadia Haddad | Toilet cistern runs constantly | $350 | New: by email, today 7:48 am |
| BH-11907 | 88 Marion Street | Olivia Grant | Kitchen mixer tap dripping | $300 | New: typed in, Mon 4:40 pm (Olivia rang) |
| BH-11893 | 2/9 Livingstone Road | Tom Petrakis | Gas cooktop burner won't light | $450 | Waiting on the tenant: texted Fri 4 Dec 10:12 am, called Mon 7 Dec 9:05 am, no answer twice |
| WO-48190 | 5/212 Enmore Road | Hannah Lim | Blocked shower drain | $400 | Waiting on the tenant: texted Mon 3:10 pm |
| M-2284 | 104 Illawarra Road | Nadia Haddad | Leak under the bathroom vanity | $300 | Waiting on the tenant: offered Thu 10 Dec, 8 to 10 am |
| M-2279 | 12 Constitution Road | Nadia Haddad | Burst flexi hose, vanity water damaged | $350 | Waiting on approval: $620 quoted, asked Fri 4 Dec (4 days) |
| WO-48177 | 6/30 Stanmore Road | Marcus Reid | Hot water unit past repair, replace | $500 | Waiting on approval: $1,840 quoted, asked Mon 7 Dec 2:15 pm |
| BH-11885 | 88 Marion Street | Olivia Grant | Blocked kitchen sink | $300 | Booked: Wed 9 Dec, 8 to 10 am, Sam (Van 1) |
| M-2270 | 104 Illawarra Road | Nadia Haddad | Replace shower head and arm | $250 | Booked: Thu 10 Dec, 12 to 2 pm, Priya (Van 3) |
| M-2266 | 3/41 Wardell Road | Nadia Haddad | Garden tap leaking at the wall | $250 | Done Mon 7 Dec by Dale, $185; job report not sent |
| WO-48152 | 17 Albermarle Street | Hannah Lim | Running toilet, inlet valve replaced | $300 | Done, reported Fri 4 Dec, $214.50; not invoiced |

The work order drawn in full is **WO-48177**: Sam visited Mon 7 Dec, 10:30 am to 11:15 am, found
the 250 L electric unit rusted through at the base, and quoted $1,840 to replace it. Jo asked
Marcus Reid to go over the $500 limit at 2:15 pm.

**Customer jobs** (the client rang; handled the same way as a tenant)

| Client | Where | What | Where it is up to |
| --- | --- | --- | --- |
| Karen Whitfield, 0414 555 663 | 22 Frederick Street, Ashfield | Replace the kitchen tap | Not contacted (rang Mon 4:55 pm) |
| Corner Bakehouse (Leo Marchetti, 0420 555 384) | 301 King Street, Newtown | No hot water at the kitchen sink | Agreed: Wed 9 Dec, before 7 am |

**Stocked parts**

| Part | Unit |
| --- | --- |
| Copper tube 15 mm, 3 m | length |
| Copper tube 20 mm, 3 m | length |
| Flexi hose 300 mm | each |
| Flexi hose 450 mm | each |
| Mini cistern cock 15 mm | each |
| Tap washers 12 mm | box of 50 |
| Ceramic disc cartridge 35 mm | each |
| Cistern inlet valve | each |
| Cistern outlet valve | each |
| PTFE tape | roll |
| PVC trap 50 mm | each |
| PVC pipe 100 mm, 3 m | length |
| Tempering valve 15 mm | each |
| Pressure limiting valve 500 kPa | each |
| Electric hot water unit 250 L | each |
| Basin mixer, chrome | each |
| Cooktop thermocouple | each |
