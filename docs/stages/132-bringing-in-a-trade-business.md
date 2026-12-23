# Stage 132: Bringing in a trade business's customers and jobs

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/importing.md`](../importing.md) (the import
door and its four commands), ADRs [0470](../adr/0470-the-import-door.md) (the import door),
[1760](../adr/1760-people-and-organisations-through-the-import-door.md) (people and organisations by key),
[0455](../adr/0455-staff-invites-and-native-sign-in-by-tokens.md) (accounts are invited, never made by an import) and
[0629](../adr/0629-the-rosters-screens-role-clients-with-grants-and-the-roster-import.md) (the
roster import, the nearest command to this one); stage
[104](104-tradies-first-version.md) ("First customer live") and stage
[105](105-stock-and-stocktakes.md); code: `packages/create-composable-os/src/import-door/`,
`packages/core/src/operations/record-import.ts`, `packages/core/src/operations/import.ts`,
`packs/jobs/index.ts` (`jobs.site`, `jobs.job`, `jobs.visittype`, `jobs.crewteam`),
`packs/stockkeeping/index.ts`.

Status: **spec agreed** (the owner, 2026-12-23, through the coordinator: "Yes, all four" to the
four questions under "The owner's answers"). Progress is in the Status section.

## Goal

A trade business that moves to Tradies brings what it already has: its customers, the businesses
that order work from it, the addresses it works at, its open jobs, its types of work and its parts.
One command reads a folder of CSV files, checks all of it, says what it would do, and writes only
when told to. Run again, it makes nothing twice.

The business keeps its old system running beside Tradies for a while, so the command is run more
than once: a first load, then again for what was added since.

We run it for the first businesses, not the business itself (the owner, 2026-12-23).

Nobody brought in is sent anything because of it: no email, no text, no invite. No account is made
for anyone, and nobody is marked as having agreed to marketing.

## What comes in, and what does not

| Comes in | As |
| --- | --- |
| Customers | People, with mobile, email and tags |
| Businesses that order work or are billed (agencies, builders, strata managers) | Organisations |
| Addresses the work is at | Sites (`jobs.site`), each with its customer |
| Open jobs | Jobs (`jobs.job`), each with its customer, site, type of work and whether it is urgent |
| Visits already booked for a later day | Visits, through the booking the office's Schedule makes, each with its people or its crew |
| Types of work | Visit types (`jobs.visittype`), with the usual minutes |
| Parts | Stock's parts (`stockkeeping.part`), with code and unit |

| Does not come in | Why, and what happens |
| --- | --- |
| Staff and their sign-ins | Accounts are invited, never imported (ADR 0455). Crews are made by hand in Jobs settings once people are invited |
| Past and finished jobs | They stay in the old system for now (the owner, 2026-12-23). They are the likely next addition, as closed jobs |
| Visits that have already happened | They belong to past jobs |
| Quotes, invoices, payments | They wait for the shared quote and invoice model (stage 129) and the accounting connection |
| Stock numbers | A count sets stock (ADR 1387). The business does a first stocktake of each place; the import brings the parts so there is something to count |
| Prices | The price list is the business's own, typed in Jobs settings. A later step, once pricing screens are built |

## The folder

```
export/
  customers.csv
  businesses.csv      optional
  sites.csv
  jobs.csv
  visits.csv          optional
  work-types.csv      optional
  parts.csv           optional
```

Every file is a CSV with a header row, UTF-8, columns in any order. A column not listed here is a
problem, so a typo never drops data without a word. A file that is absent is skipped. At most 5,000
rows a file; a larger one is refused before anyone signs in.

**Keys.** Every row has a `key`: its id in the old system, or any text that stays the same between
runs (1 to 200 letters, digits or `._:-`). A row names another file's row by that key
(`customer_key`, `site_key`). Keys are how a second run finds what the first made.

### `customers.csv`

| Column | | What |
| --- | --- | --- |
| `key` | required | The customer's id in the old system |
| `first_name` | required | |
| `last_name` | optional | |
| `mobile` | one of these two | As written; the host stores it in one form |
| `email` | one of these two | |
| `business_key` | optional | The business they belong to (`businesses.csv`) |
| `notes` | optional | Goes on the person's description |
| `tags` | optional | Separated by `;` |
| `same_as` | optional | The answer when the host says they may already be on file (below): `new`, or the id the report gave |

An email is on one row only: the host keeps an email on one person.

### `businesses.csv`

| Column | | What |
| --- | --- | --- |
| `key` | required | |
| `name` | required | |
| `kind` | optional | `agency`, `strata`, `builder`, `insurer`, `facilities` or `other`. Kept as a tag |
| `email`, `phone` | optional | Kept in the business's notes: an organisation has no email or phone of its own. The people to ring are customers with this `business_key` |
| `same_as` | optional | As for a customer |

### `sites.csv`

| Column | | What |
| --- | --- | --- |
| `key` | required | |
| `customer_key` | optional | Who lives or is met there |
| `line1` | required | Street address |
| `line2`, `suburb`, `region`, `postcode` | optional | `region` as the state's code (`NSW`) |
| `country` | optional | ISO code (`AU`). Empty: the business's country |
| `name` | optional | What the business calls it. Empty: `line1` |
| `hazards` | optional | What a crew must know before going (a dog, asbestos, a locked gate) |

### `jobs.csv`

| Column | | What |
| --- | --- | --- |
| `key` | required | |
| `title` | required | The work, at most 200 characters |
| `customer_key` | one of these two | |
| `business_key` | one of these two | The business that ordered it |
| `site_key` | optional | |
| `work_type` | optional | A type of work by name (`work-types.csv`, or one the business already has) |
| `pricing` | optional | `callout`, `fixed` or `quote` |
| `urgent` | optional | `yes` or `no` |
| `description` | optional | |
| `order_number` | optional | The ordering business's work order number; needs `business_key` |

### `visits.csv`

A visit already booked for a later day. The staff are invited and the crews made before the run:
the import makes neither.

| Column | | What |
| --- | --- | --- |
| `key` | required | |
| `job_key` | required | The job it is a visit of (`jobs.csv`) |
| `date` | required | `2027-01-12`, a day in the business's time zone |
| `start` | required | `07:30` or `14:00`, on the business's clock |
| `minutes` | optional | 15 to 1440. Empty: the usual length of its type of work |
| `work_type` | optional | Empty: the job's type of work. One of the two must give it |
| `staff_emails` | one of these two | Who goes, by the email they sign in with, separated by `;` |
| `crew` | one of these two | A crew by its name |
| `window` | optional | The arrival window the customer was told, as words (`8 to 10 am`) |
| `notes` | optional | For the crew |

A visit that starts before the run is left out and reported. A visit the host refuses (someone
would be in two places, nobody on the crew works that day) is reported with its line and the
reason, and its job waits in "Book a visit". A visit brought in is never changed by a later run:
from then it is moved on the Schedule.

### `work-types.csv`

| Column | | What |
| --- | --- | --- |
| `name` | required | Also its key: a type of work of that name is used, else one is added |
| `minutes` | optional | The usual length, 15 to 1440. Empty: 60 |
| `pricing` | optional | `callout`, `fixed` or `quote` |

### `parts.csv`

| Column | | What |
| --- | --- | --- |
| `key` | required | |
| `name` | required | |
| `code` | optional | The business's or the supplier's part number |
| `unit` | optional | Any words: `each`, `m`, `box`, `roll` |

## The command

```bash
cos jobs import ./export --host https://admin.example.com              # a dry run
cos jobs import ./export --host https://admin.example.com --apply      # writes
```

It is a dry run unless `--apply`, as the roster import is. `--email` works as for content. It exits
0 when every row went through, 1 on a problem found before writing (nothing written), 2 on a wrong
command line, and 3 when it wrote and some rows were left: a conflict, a customer who may be on
file, or a row whose parent was refused. The report lists each.

1. **Reads the folder and checks it,** before anyone signs in: every column, every value, every
   key named by another file. Each problem names its file and line (`sites.csv:14`), never a
   person's name or address.
2. **Signs the person in** for the run only (the import door, ADR 0470). Every write is an
   operation that person's session calls, checked and audited as theirs.
3. **Asks the host what each row would do** (a dry run of every write), in this order: work types,
   businesses, customers, sites, jobs, visits, parts. Without `--apply` it stops here and prints
   the report. A visit is not booked to find out: its dry run checks its job, its type of work and
   its people, and the run says whether anyone is busy.
4. **Writes,** in the same order. A row whose parent was refused is skipped and reported with its
   parent's line.

**The report** counts, for each file: new, updated, unchanged, already on file (below), conflicts
and skipped, then lists each row that is not new or unchanged with its line and the reason.

### A second run makes nothing twice

- A key seen before whose record still holds what the import wrote: the fields the file changed
  are updated; unchanged, nothing is written.
- A record someone has edited in Tradies since: a **conflict**, reported with its fields and left
  as it is. Tradies is where the business works now, so its edits win.
- A job the office already booked, moved on a stage or closed is never changed by a later run.

### A customer who is already on file

A new customer goes through the host's check for someone already on file, the same check the New
job form uses:

- **The same email as someone on file:** the row is that person. Their key is recorded and nothing
  they have is changed; a mobile they did not have is added. This is a choice of this plan: the
  New job form is refused in the same case and the office picks the person.
- **The same mobile or the same name:** reported as "may already be on file" with the line, and
  not written. The person running it decides with the row's `same_as` (`new`, or the id the report
  printed), and the next run does as it says.
- **A business of the same name as one on file** is reported and decided the same way.
- **Two rows of the file alike** (two customers of one name, or sharing a mobile) are two people:
  the old system holds them as two.

Nobody is merged by the import, and a person or business that was already on file is never changed
by a later run (ADR 1760).

## Where the files come from

Each job-management system has its own export. Turning one into this folder is a conversion done
beside the import, by a person or an agent following a skill (`skills/import-trade-business`, to
be written with the command), as `import-content` does for a blog. The command reads only the
format above, so the platform holds nothing about any one system.

A business's export holds real people. It is never committed: not to this repository, not to the
product repository. The build and its tests use a made-up folder (`packages/create-composable-os/test/fixtures/trade-folder/`, every
name, address, number and email invented; mobiles from the numbers set aside for fiction,
emails at `example.com`).

## What it reuses, and what the platform lacks

Reused as it is: the import door's sign-in, host client and record writer
(`packages/create-composable-os/src/import-door/`), `record.import` (keys, dry run, conflicts) for
sites, visit types and parts, and the duplicate check. A row may name a row this run has not
written yet: `record.import` leaves that check to the write (`checkReferences: false`), as the
courses import relies on. A parts list can already come in
from a CSV file on the Parts page (the host's import for any pack's records); `parts.csv` here is
the same list with a key, so a second run updates it.

Platform work it needed (ADR 0405: never a workaround in the command):

1. **People and organisations by key.** Built: `person.import` and `organisation.import`
   (ADR 1760). `record.import` takes extension objects only, and the CSV import of people matches
   by email alone; a trade's customers often have a mobile and no email.
2. **A job written by key.** `record.import` cannot write a job as the office's form does: a
   job's type of work, its way to price and its request key are read-only to a person's write,
   and only `enquire` sets them. A keyed write of a job in the Jobs pack (a tool the command
   calls, never the database) makes it at its first stage as `enquire` does, updates it only
   while it is still as the import left it, and answers a conflict otherwise.
3. **A job the office has worked on is left alone.** The keyed write refuses to change a job with
   a visit, or one past its first stage, and says so.
4. **The day a job came in.** A job has no field for it; the host sets when the record was made.
   Not in the file format until a job has one.
5. **Jobs and visits start nothing.** What `person.import`, `organisation.import` and
   `record.import` write starts no automation and sends no message. A job and a visit are written
   by the Jobs pack's tools, whose record writes are ordinary ones; today neither sends anything
   (texts on booking are not built). When they are, an imported booking must tell nobody: the
   origin of a tool's calls has to carry "imported" (ADR 1760, Consequences). Not built.

## Build steps

| # | Step | Needs |
| --- | --- | --- |
| 1 | People and organisations through the import door, by key, and a job written by key in the Jobs pack (the ADR, the operations, their tests on the real host) | this plan agreed |
| 2 | The folder's reader and checker, with the made-up folder and a test for every refusal | nothing |
| 3 | `cos jobs import`: dry run and report, for work types, businesses, customers, sites, jobs, visits and parts | 1, 2 |
| 4 | `--apply`, a second run, conflicts, a customer already on file and `same_as`, visits already booked | 3 |
| 5 | `docs/importing.md`, the skill `import-trade-business`, and the docs site's pages | 4 |

All five steps are built (Status, below). The command has run against the real host in its tests
and never against a deployed one.

## Acceptance

1. The made-up folder imports into a new Tradies business: every customer, business, site, open
   job, type of work and part is there, each job at its first stage with its customer and site,
   and the jobs are listed in "Book a visit" on the Schedule.
2. A dry run writes nothing, and its report equals what `--apply` then does.
3. A second `--apply` of the same folder writes nothing.
4. A row changed in the file updates its record; a record edited in Tradies is reported as a
   conflict and left.
5. A customer with the mobile of someone on file is not written and is reported; with `same_as`
   set, the next run does as it says, and no second person is made.
6. Every problem in a file (an unknown column, a missing key, a key no file has, a bad date) stops
   the run before sign-in and names its file and line.
7. The report and every error name rows by file and line, never by a person's name, number or
   address.
8. A crew account running it is refused; a staff member without `jobs:manage` is refused.

## The owner's answers

The owner, 2026-12-23, through the coordinator ("Yes, all four"):

1. **Past jobs** stay in the old system for now. Customers, their addresses and open jobs come
   across. Past jobs are the likely next addition.
2. **Visits already booked for later** are brought in.
3. **We run the import** for the first businesses, not the business itself.
4. (Stage 104) **A tradie moves their own visits from the phone,** and the office is shown what
   changed.

Choices of this plan the owner has not seen, each with what is built:

1. A row with the email of someone on file is taken to be that person, without asking.
2. A business's email and phone go in its notes; the people to ring come in as customers.
3. A visit brought in is never changed by a later run.
4. A visit the host refuses is reported and its job left to be booked by hand; nothing is forced.
5. A visit that starts before the run is left out.
6. Jobs and visits are written by ordinary operations (platform work, item 5 above).

## Status

Spec agreed (2026-12-23). Each build step changes its own line here (CONTRIBUTING.md, Working in
parallel).

- **Step 1** — built — branches `tradies-import-platform` (PR #1057), `tradies-import-jobs` —
  `person.import` and `organisation.import` (ADR 1760,
  `packages/core/src/operations/people-import.ts`, tested on a real Postgres in
  `packages/core/test/people-import.test.ts`): no migration. In the Jobs pack, `importJob` (a job
  by key, field by field; a job the office has booked or moved on a stage is left) and
  `importVisit` (a visit already booked for later, by key, on the business's own day and clock;
  never changed by a later run), tested on the real host in `apps/runner/test/jobs.test.ts`.
  Deviation: a job or a visit written by these tools is made by an ordinary write, so its events
  are not marked as imported (platform item 5 above, not built); nothing sends on a new job or a
  booked visit today
- **Step 2** — built — PR #1055 — The folder's reader and checker
  (`packages/create-composable-os/src/jobs-import/`: `format.ts` reads and checks the six files,
  `disk.ts` reads them off the disk), the made-up folder and its tests
  (`test/jobs-import.test.ts`). Built before the plan is agreed, at the coordinator's request. No
  command yet, no host call, no ADR, no migration. Beyond the format above it refuses a file with
  a quote that is never closed, a row with more values than the header has columns, more than 20
  tags on a customer, and text longer than its column holds; it counts the files it does not read
  and never names them, and names a header's column by its place, so a problem never repeats a
  customer's details; a key is told apart by its case, a work type's name is not
- **Step 3** — built — branch `tradies-import-jobs` — `cos jobs import` (`jobs-import/engine.ts`,
  `run.ts`): the checks before writing (who may run it, staff and crews set up, types of work),
  the dry run of every row and the report by file and line. The folder gained `visits.csv`,
  `same_as` on a business, and an email on one customer row only
- **Step 4** — built — branch `tradies-import-jobs` — `--apply`, a second run, conflicts, a
  customer already on file and `same_as`, visits already booked, tested on the real host with the
  Jobs and Stock packs (`apps/runner/test/jobs-import.test.ts`). Not run against a deployed host.
  Not tested: a member of staff without `jobs:manage` (a crew account is)
- **Step 5** — built — branch `tradies-import-jobs` — "A trade business" in `docs/importing.md`,
  the skill `skills/import-trade-business`, the CLI reference; the marketing page does not name
  the command until it has run against a live host (`apps/marketing/SITE.md`)
