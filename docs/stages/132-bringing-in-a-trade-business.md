# Stage 132: Bringing in a trade business's customers and jobs

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/importing.md`](../importing.md) (the import
door and its four commands), ADRs [0470](../adr/0470-the-import-door.md) (the import door),
[0455](../adr/0455-staff-invites-and-native-sign-in-by-tokens.md) (accounts are invited, never made by an import) and
[0629](../adr/0629-the-rosters-screens-role-clients-with-grants-and-the-roster-import.md) (the
roster import, the nearest command to this one); stage
[104](104-tradies-first-version.md) ("First customer live") and stage
[105](105-stock-and-stocktakes.md); code: `packages/create-composable-os/src/import-door/`,
`packages/core/src/operations/record-import.ts`, `packages/core/src/operations/import.ts`,
`packs/jobs/index.ts` (`jobs.site`, `jobs.job`, `jobs.visittype`, `jobs.crewteam`),
`packs/stockkeeping/index.ts`.

Status: **plan, not agreed.** Written on 2026-12-23 at the coordinator's request, with the file
format, so the build can start against made-up data. The owner has not read it. Step 2 (the folder's
reader and checker, which reads files and calls nothing) is built at the coordinator's request
ahead of that; nothing else is.

## Goal

A trade business that moves to Tradies brings what it already has: its customers, the businesses
that order work from it, the addresses it works at, its open jobs, its types of work and its parts.
One command reads a folder of CSV files, checks all of it, says what it would do, and writes only
when told to. Run again, it makes nothing twice.

The business keeps its old system running beside Tradies for a while, so the command is run more
than once: a first load, then again for what was added since.

## What comes in, and what does not

| Comes in | As |
| --- | --- |
| Customers | People, with mobile, email and tags |
| Businesses that order work or are billed (agencies, builders, strata managers) | Organisations |
| Addresses the work is at | Sites (`jobs.site`), each with its customer |
| Open jobs | Jobs (`jobs.job`), each with its customer, site, type of work and whether it is urgent |
| Types of work | Visit types (`jobs.visittype`), with the usual minutes |
| Parts | Stock's parts (`stockkeeping.part`), with code and unit |

| Does not come in | Why, and what happens |
| --- | --- |
| Staff and their sign-ins | Accounts are invited, never imported (ADR 0455). Crews are made by hand in Jobs settings once people are invited |
| Past and finished jobs | The old system keeps the history. A later step can bring them as closed jobs if a business asks |
| Booked visits | A booking checks who is free and who works that day. The office books the open jobs on the Schedule. A later step can bring future visits through `bookVisit`, one by one, each refusal reported |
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

### `businesses.csv`

| Column | | What |
| --- | --- | --- |
| `key` | required | |
| `name` | required | |
| `kind` | optional | `agency`, `strata`, `builder`, `insurer`, `facilities` or `other`. Kept as a tag |
| `email`, `phone` | optional | |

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
   businesses, customers, sites, jobs, parts. Without `--apply` it stops here and prints the
   report.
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
  not written. The person running it decides: `customers.csv` takes one more optional column,
  `same_as` (`new`, or the id the report printed), and the next run does as it says.

Nobody is merged by the import.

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

Missing, and platform work (ADR 0405: never a workaround in the command):

1. **People and organisations by key.** `record.import` takes extension objects only, and the CSV
   import of people matches by email alone. A trade's customers often have a mobile and no email.
   Needed: people and organisations through the import door with a source key, a dry run, the
   duplicate check's answer for each row, and conflicts left alone. This is the first build step
   and wants an ADR.
2. **A job written by key.** `record.import` cannot write a job as the office's form does: a
   job's type of work, its way to price and its request key are read-only to a person's write,
   and only `enquire` sets them. `enquire` in turn has no import key, no update and no conflict
   answer; sent again, it only finds the job. Needed: a keyed write of a job in the Jobs pack (a
   tool the command calls, in the pack, never the database) that makes it at its first stage as
   `enquire` does, updates it only while it is still as the import left it, and answers a
   conflict otherwise.
3. **A job the office has worked on is left alone.** `record.import` compares only the fields the
   import wrote, so a job that has since been booked or moved on a stage would still take an
   update. The keyed write of item 2 refuses to change a job with a visit, or one past its first
   stage, and says so.
4. **The day a job came in.** A job has no field for it; the host sets when the record was made.
   Not in the file format until a job has one.

## Build steps

| # | Step | Needs |
| --- | --- | --- |
| 1 | People and organisations through the import door, by key, and a job written by key in the Jobs pack (the ADR, the operations, their tests on the real host) | this plan agreed |
| 2 | The folder's reader and checker, with the made-up folder and a test for every refusal | nothing |
| 3 | `cos jobs import`: dry run and report, for work types, businesses, customers, sites, jobs and parts | 1, 2 |
| 4 | `--apply`, a second run, conflicts, a customer already on file and `same_as` | 3 |
| 5 | `docs/importing.md`, the skill `import-trade-business`, and the docs site's pages | 4 |

Step 2 is built: it reads files and calls nothing. The command (step 3) is not there yet, so
nothing runs it outside its tests.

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

## For the owner

1. Whether past jobs should come across at all, or stay in the old system.
2. Whether future booked visits should be brought in, or booked again by the office on the
   Schedule.
3. Who runs the import for a business: us for them, or the business itself from its own computer.

## Status

Plan, not agreed (2026-12-23). Each build step changes its own line here (CONTRIBUTING.md, Working
in parallel).

- **Step 1** — not built — needs: this plan agreed
- **Step 2** — built — PR #1055 — The folder's reader and checker
  (`packages/create-composable-os/src/jobs-import/`: `format.ts` reads and checks the six files,
  `disk.ts` reads them off the disk), the made-up folder and its tests
  (`test/jobs-import.test.ts`). Built before the plan is agreed, at the coordinator's request. No
  command yet, no host call, no ADR, no migration. Beyond the format above it refuses a file with
  a quote that is never closed, a row with more values than the header has columns, more than 20
  tags on a customer, and text longer than its column holds; it counts the files it does not read
  and never names them, and names a header's column by its place, so a problem never repeats a
  customer's details; a key is told apart by its case, a work type's name is not
- **Step 3** — not built — needs: steps 1, 2
- **Step 4** — not built — needs: step 3
- **Step 5** — not built — needs: step 4
