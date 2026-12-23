---
name: import-trade-business
description: Bring a trade business's customers, businesses it works for, sites, open jobs, visits already booked for later and parts from its old job system (Simpro, ServiceM8, Tradify, a spreadsheet) onto its Composable OS host with cos jobs import - convert the export to the folder of CSV files (each row with the key the old system gives it), set up the staff and crews first, dry run, read the report, answer who is already on file with same_as, then --apply. Use when asked to move a tradie's, an electrician's or another trade's customers and jobs onto Tradies or the Jobs pack.
---

# Import a trade business

Describes extension contract version 1.

## When to use it

A trade business moves from another job system and its customers, their addresses and the work
that is open should be in Jobs on its host. The import runs as a member of staff who signs in for
the run (ADR 0470). People and businesses come in through their own door (ADR 1760). Read "A trade
business" in `docs/importing.md` in full first: it defines the folder. This skill is the order to
do it in.

## The steps

1. **Check the host has what it needs:** the Jobs pack installed (Stock too, if there is a
   `parts.csv`); the business's trade and time zone set; you are staff who manage jobs.
2. **Set up the staff and the crews first.** The import makes no account and no crew: invite each
   person who is on a visit, and make each crew the visits name, before the run. A visit naming
   one that is not there stops the run before anything is written.
3. **Write the converter** from the old system's export to the folder:
   - every row gets a `key`, its id in the old system, the same between runs;
   - a customer needs a mobile or an email; an email is on one customer row only;
   - only open jobs. Past jobs stay in the old system;
   - only visits that start later than the run. A visit names its job, its day and time on the
     business's clock, and who goes (`staff_emails`) or a crew.

   List whatever does not convert and say so. Never drop anything without a word.
4. **Keep the export out of every repository.** It holds real people. Work on it in a folder
   outside the repo, and never paste a row into an issue, a PR or a chat. The command's own report
   names rows by file and line only, so the report can be shared.
5. **Dry run:** `pnpm cos jobs import <folder> --host <url>`. Fix every problem it names in the
   converter until there are none. Then read the report: what each row would do.
6. **Answer "may already be on file".** For each such row, look at the person the report's id
   names and set the row's `same_as` to that id, or to `new`. The import never decides a likeness
   itself and merges nobody.
7. **Write:** the same command with `--apply`. Exit 0: every row went through. Exit 3: some rows
   were left, each listed with its line and why.
8. **Look** at the Schedule: the jobs wait in "Book a visit", and the visits brought in are on
   their days. Open one customer and one site.
9. **Run it again later** with a fresh export if the business is still working in the old system:
   nothing is made twice, what the file changed is updated, and what someone changed here, or a
   job the office has booked, is left and reported.

## The rules

- Nobody brought in is sent an email, a text or an invite, given an account, or taken to have said
  yes to marketing. Do not add a step that does any of these.
- A visit brought in is never changed by a later run: it is moved on the Schedule.
- Never work around a refusal (a customer who may be on file, a conflict, someone in two places)
  by changing the host or the database. Fix the folder, or decide it on the screen.
- The import runs as a person. Do not look for a stored token or an API key: there is none, by
  design (ADR 0470). Running it with `--apply` is a person's act, never an AI's own.
- Real customer details never go in a repository, a test or a fixture. The made-up folder in
  `packages/create-composable-os/test/fixtures/trade-folder` shows the format.
