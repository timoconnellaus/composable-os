# Insurance

Status: **not agreed: written from defaults, to revisit.** The owner set insurance and law aside on 2026-12-03 ("we'll come back to insurance later ... same with law"). The draft stays so the archetypes work (stage 89) has a second and third example; nothing here is decided.

## Who it is for

A small general insurance broker, 2 to 20 people, holding an Australian financial services licence
(AFSL) or working as an authorised representative of one. It arranges cover for households and
small businesses with several insurers, renews it every year, makes changes during the year, and
helps clients with their claims. Today it runs on spreadsheets, email and an old broker system.

| Who | Uses it to |
| --- | --- |
| Principal (the owner, the licensee's responsible manager) | See renewals and claims at risk, commission, complaints and compliance |
| Account manager (a broker) | Look after a book of clients: renewals, changes, advice, claims |
| Claims officer | Lodge and chase claims with insurers, keep the client told |
| Client | See their policies and documents, ask for a change, lodge a claim |

Australian specifics: ASIC and the Corporations Act (general advice warning, the Financial Services
Guide given before advice, a statement of advice for personal advice to retail clients); the
duty to take reasonable care not to misrepresent (consumer insurance); internal dispute resolution
within 30 days and AFCA after it; GST and stamp duty on premiums.

## The first version

What a first client would need, as recommended (the owner has not answered this yet):

- clients (people and businesses) and their policies with insurer, cover, premium and dates;
- renewals: a queue of what renews in the next 60 days, with tasks and reminders;
- claims: lodged, with the insurer, assessed, settled or declined, with documents and deadlines;
- compliance records: advice given, disclosure documents sent, a complaints register.

Later: quotes from several insurers compared, commission tracking, a client portal, premium
funding and taking premiums through the broker (trust money).

## Glossary

| Insurance word | Means | Platform word |
| --- | --- | --- |
| Client | A person or business the broker acts for | core person, organisation |
| Policy | Cover a client holds with an insurer for a period | none yet (a held record) |
| Insurer (underwriter, market) | The company that carries the risk | a library object |
| Class of insurance | Home and contents, motor, business pack, public liability, … | a setup object |
| Period of insurance | From and to dates of the cover | fields on the policy |
| Sum insured, excess, premium | What is covered, what the client pays first, what the cover costs | fields on the policy |
| Schedule, certificate of currency | The insurer's documents for a policy | files on the policy |
| Renewal | The policy's next period, offered before it ends | a renewal (work) |
| Endorsement | A change during the period (a new car, a higher sum insured) | a log of the policy |
| Claim | A client's request for the insurer to pay for a loss | a staged record |
| Lodgement, assessment, settlement | The claim's stages | stages |
| Assessor, repairer | Others on a claim | parties on the claim |
| Advice | What the broker recommended, general or personal | a log on the client |
| FSG, PDS | Documents given before advice and with a product | files sent and recorded |
| Complaint | A client's dispute, answered within 30 days | a record with a clock |
| Commission | What the insurer pays the broker on a policy | later |

## Objects

| Object | Role | From | Notes |
| --- | --- | --- | --- |
| Policy | log of the client, worked through renewals | none (gap) | Held for a period: insurer, class, sum insured, premium, from and to, status |
| Renewal | work | none (gap) | Queue: due in the next 60 days, not yet renewed or lapsed |
| Endorsement | log, `partOf` policy | none (gap) | Made from the policy |
| Claim | work | none (gap) | Stages: lodged, with insurer, assessed, settled, declined, closed; documents; parties |
| Claim party | log, `partOf` claim | none (gap) | Assessor, repairer, third party, each a person or organisation |
| Insurer | library | none (gap) | With its classes and its contacts |
| Class of insurance | setup | none (gap) | |
| Advice record | log | none (gap) | On the client: kind (general or personal), date, documents given |
| Complaint | work | none (gap) | States and a 30-day clock |
| Task | work | core | On Today; reminders |
| Document | log | core files | On the policy, the claim, the client |

## Slices

- **Clients**: Home (renewals due, claims waiting, complaints), Clients, Policies, Renewals;
  Clients settings (insurers, classes of insurance).
- **Claims**: Claims (a queue by stage), Claim settings (stages, reasons declined).
- **Compliance**: Advice, Complaints, Documents given.
- **Across**: People, Payments (later), Reports, Settings.

## Day in the life

1. **The account manager, a Tuesday.** Mia opens Today: 14 policies renew in the next 60 days, 3
   with no renewal terms in yet, and two tasks from yesterday. She opens a business pack renewing
   in three weeks: the insurer's renewal terms came by email; she attaches them, records the new
   premium and sum insured, and sends the client the terms with the duty of disclosure notice. The
   client replies "go ahead"; she marks the renewal accepted and the new period becomes the
   policy's current one. A policy whose client has not answered with a week left moves to the top.
2. **The claims officer, after a storm.** Raj gets a call: a client's roof is damaged. He lodges a
   claim on the home policy, records the date of loss and the excess, attaches the photos the
   client sent, and lodges it with the insurer (by email at first). The claim waits at "With
   insurer"; the insurer appoints an assessor, whom Raj adds as a party. Ten days without word puts
   it on his Today. The insurer accepts; the settlement amount is recorded and the claim closes. The
   client could see each step from a link (later).
3. **The principal, month end.** Ana opens Compliance: every client given personal advice has a
   statement of advice on file; one complaint is 24 days old and must be answered within 30. She
   opens the Clients home: renewals retained this month against lapsed, claims open by age.

## Needs and how each is met

| Need | Met by | Where, or what is missing |
| --- | --- | --- |
| Clients, people and businesses | Platform | Core person and organisation |
| A policy held for a period, with insurer, cover and premium | Gap | No pack holds a thing a person holds that was not sold through the host (Memberships holds what it sells) |
| Renewals queue, due in 60 days | Gap | A queue opens on states (stage 86), not on a date window; no record makes the next period |
| Reminders and tasks | Platform | Core tasks, automations (stage 5) |
| Endorsements during the period | Gap | A log of changes to a held record |
| Insurers and classes | Product | Library and setup objects a pack declares; the product seeds the classes |
| Claims moving through stages | Pack (partly) | `stages` is the platform's; no claims pack. Jobs' pipeline shape fits but its object is a job |
| Parties on a claim (assessor, repairer) with roles | Gap | Deals has participants; nothing general holds parties with roles on any record |
| Documents on a policy and a claim | Platform | Core files |
| Deadlines: chase after 10 days, complaint answered in 30 | Gap | No clock on a record's time at a stage; approach 5 (process) |
| Email in and out on a claim | Platform | Inbox (stage 36 step 2, not built) |
| Advice records and documents given | Gap | Agreements record acceptance of a business's documents; nothing records what advice was given and which document went |
| Complaints register | Gap | A record with states and a clock (approach 5) |
| Client sees policies and claims (later) | Platform | `customerVia` read scopes and My account sections (stage 48) |
| Commission (later) | Gap | Money owed by a third party against a policy |
| Insurer quotes compared (later) | Gap | Connections to insurers; not planned |
| Screens for each object | Gap | Stage 86 patterns and bindings (approach 2) |
| Words: client, policy, claim | Product | The product's glossary (stage 86 Part H) |

**Gaps in the first version:** almost the whole domain layer. The platform gives people,
organisations, files, tasks, `stages`, states and automations; an insurance pack is needed for
policies, renewals, claims and compliance records, and three platform shapes are missing: a held
record with periods and renewals, parties on a record, and clocks.
