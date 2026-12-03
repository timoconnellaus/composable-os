# Law

Status: **not agreed: written from defaults, to revisit.** The owner set insurance and law aside on 2026-12-03 ("we'll come back to insurance later ... same with law"). The draft stays so the archetypes work (stage 89) has a second and third example; nothing here is decided.

## Who it is for

A small general practice of 1 to 20 people in Australia: conveyancing, wills and estates, family
law and small disputes. Partners and solicitors run matters with a paralegal or a legal secretary;
a practice manager or bookkeeper bills. Today they use a practice management system (LEAP,
Smokeball, Actionstep) or Word, Outlook and a spreadsheet.

| Who | Uses it to |
| --- | --- |
| Principal (a partner) | Accept new matters, supervise, see work in progress, unbilled time and debtors |
| Solicitor | Run their matters: advice, documents, key dates, time |
| Paralegal, secretary | Open matters, prepare documents from precedents, file, keep dates |
| Practice manager | Bill, chase payment, keep the costs disclosure on file |
| Client | Give instructions, sign the costs agreement, upload documents, see progress, pay |

Australian specifics: the Legal Profession Uniform Law (NSW, Victoria, WA) and its state
equivalents: costs disclosure before work starts and a costs agreement, itemised bills on request,
trust money kept to strict rules; conflict of interest checked before a matter is accepted;
limitation periods; records kept for seven years.

## The first version

What a first client would need, as recommended (the owner has not answered this yet):

- new matter intake with a conflict check against past parties;
- matters with their parties, stages and key dates (limitation and court dates) that warn before
  they run out;
- time recording and disbursements on a matter;
- bills from a matter (fixed fee or time), with a costs agreement;
- documents and precedents (templates filled from the matter);
- a client portal: see progress, upload documents, sign.

Left out at first: trust accounting (regulated, audited yearly; connect to the firm's own), court
forms and e-filing.

## Glossary

| Law word | Means | Platform word |
| --- | --- | --- |
| Matter | One piece of legal work for a client, from intake to closed and archived | a staged record |
| Client | Who the firm acts for | core person, organisation |
| Party | Anyone on a matter: the other side, their solicitor, a witness, a co-purchaser | parties on the matter |
| Conflict check | A search of past and current parties before accepting a matter | none yet |
| Practice area | Conveyancing, wills and estates, family, litigation | a setup object, one pipeline each |
| Responsible solicitor | Who answers for the matter | the matter's owner |
| Key date | A date that must not be missed: limitation, settlement, a court date | a date with a clock |
| Costs disclosure, costs agreement | What the client is told and agrees about fees before work | an agreement accepted (stage 44) |
| Time entry | Six-minute units of work on a matter, at a rate | core time entry (`workedOn`) |
| Disbursement | A cost paid for the client (search fees, filing fees) | a line on the matter |
| Bill (invoice) | What the client owes | core invoice |
| Work in progress (WIP) | Time and disbursements not yet billed | lines not yet billed |
| Precedent | A template document filled from a matter | none yet |
| File note | A record of a call or meeting | core note |
| Trust account | Money held for clients | not in the first version |

## Objects

| Object | Role | From | Notes |
| --- | --- | --- | --- |
| Matter | work | none (gap) | Stages per practice area; queue: waiting on the client, a key date near, ready to bill |
| Party | log, `partOf` matter | none (gap) | Role (client, other side, their solicitor, witness), a person or organisation |
| Key date | scheduled | none (gap) | Limitation, settlement, hearing; warns before |
| Time entry | log | core (stage 58) | On the matter and the person; six-minute units |
| Disbursement | log, `partOf` matter | none (gap) | A line, like a Jobs material line |
| Bill | work | core (stage 35) | Queue: unpaid and overdue |
| Precedent | library | none (gap) | A template with fields from the matter |
| Document | log | core files | On the matter |
| Practice area | setup | none (gap) | Each with its pipeline and precedents |
| Rate | setup | none (gap) | Per solicitor or per level, like Jobs' rate |
| File note | log | core notes | On the matter |
| Task | work | core | On Today |

## Slices

- **Matters**: Home (new matters to accept, key dates this week, matters waiting), Matters,
  Key dates, Documents; Matters settings (practice areas, stages, precedents, rates).
- **Billing**: Work in progress, Bills, Debtors.
- **Across**: People (clients and parties), Payments, Reports, Settings.

## Day in the life

1. **Intake, Monday.** A new enquiry from the website form: a couple buying a house. The paralegal
   opens a conveyancing matter at Intake, adds both buyers as clients and the vendor and their
   conveyancer as the other side. The conflict check searches past parties and finds the vendor
   was a client two years ago; the principal reads it and accepts the matter. The costs disclosure
   and agreement go to both buyers by link; both sign; the matter moves to Acting, and the
   settlement date becomes a key date that warns two weeks and two days before.
2. **The solicitor, a working day.** Lee opens Today: two key dates this week, three matters
   waiting on her. She drafts a will from the wills precedent: the client's name, executors and
   gifts come from the matter. She records time as she goes (0.4 on a call, 1.2 drafting), and a
   title search fee as a disbursement. A file note records a call with the other side's
   solicitor. The limitation date on a dispute is 30 days away and shows red.
3. **Billing, month end.** The practice manager opens Work in progress: each matter's unbilled
   time and disbursements. A conveyancing matter on a fixed fee is billed at settlement; a family
   matter is billed for the month's time, itemised. Clients pay by card from the bill's link. The
   principal sees debtors by age and work in progress by solicitor.

## Needs and how each is met

| Need | Met by | Where, or what is missing |
| --- | --- | --- |
| Clients | Platform | Core person and organisation |
| A matter moving through stages per practice area | Pack (partly) | `stages` with pipelines (as Jobs and Deals); no matters pack |
| Pipelines per practice area | Product | The product's setup (stage 91) seeds them |
| Intake from the website | Platform | Forms (`intake`) |
| Parties on a matter with roles | Gap | Deals has participants; nothing general holds parties with roles on any record |
| Conflict check against past parties | Gap | Duplicates (stage 16) finds the same person; nothing searches parties across matters and records who cleared it |
| Accepting a matter only after the conflict check is cleared | Platform | A stage that needs a host fact (ADR 0750), set by the check |
| Key dates that warn before they run out | Gap | No clock on a date field; approach 5 (process) |
| Costs disclosure and costs agreement signed by the client | Platform | Agreements (stage 44, built): a document attached to the matter's agreement point |
| Time recording on a matter | Platform | Time entries with `workedOn` (stage 58 step 7, not built) |
| Six-minute units and rates per solicitor | Gap | Time entries record minutes; units and charge-out rates per person are not general (Jobs has rates) |
| Disbursements | Gap | Jobs' lines hold it for jobs only |
| Bills: fixed fee or time, itemised | Platform | Core invoices (stage 35) with a `billable` seam (stage 39 step 8, Jobs only) |
| Documents on a matter | Platform | Core files |
| Precedents filled from a matter | Gap | The PDF writer and agreement documents exist; nothing fills a template from a record's fields |
| File notes | Platform | Core notes |
| Client portal: progress, upload, sign | Platform | `customerVia`, My account (stage 48), acceptances (stage 44); uploads by a customer are not built |
| Seven-year retention | Platform | Retention rules exist per record kind (stage 44 step 8 and others) |
| Trust accounting (left out) | Gap | Not planned |
| Screens | Gap | Stage 86 patterns and bindings (approach 2) |
| Words: matter, client, party, bill | Product | The product's glossary (stage 86 Part H) |

**Gaps in the first version:** a matters pack; parties with roles; the conflict check; clocks on
key dates; precedents filled from a record; rates and lines that are not Jobs' own. Billing,
agreements, files, notes and intake are already the platform's.
