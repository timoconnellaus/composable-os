# Second review: the class program builder's branch and the gym's one-screen setup

Written 22 December 2026 by a reviewer who built neither. Read at
`overnight-programs-issues` ea6fda8b6 and `gym-setup-build` bf07601fa, against `main` 98587290d.

## What was read

- The host's document rules (`packages/core/src/records/document-rules.ts`), the Trash restore and
  `record.usedBy` (`operations/record.ts`), the install check on `readWith`, `readWith` itself,
  record files on records (`operations/file.ts`, `records/record-files.ts`), `settings.timezone`.
- Migration 1910 against the baseline and the trigger files.
- The merge of `main` (f030daa09) by its remerge diff, every conflicted source file.
- `phaseDelete` and `pinnedBy` in the Programs pack; the setup operations and the session's setup
  gate on the setup branch; the setup screen's save.
- Two more readers, read-only: the Feedback pack with `cos review` and the test-environment tools,
  and the Programs and Bookings tools for what a member or a coach reaches.

Nothing found loses data, opens a permission, or shows one client or member another's records.

## Checked and sound

- **Phase delete.** `phaseDelete` asks `record.usedBy` before its first write; the host's own
  guard in `record.delete` uses the same read, so a caller that skips the tool is refused too.
- **Trash restore.** A program back from the Trash names its deleted phase's replacement, or stays
  there naming the path.
- **Install check.** `readWith` is refused for a runtime extension, on one's own object, and when
  the object it joins has no such declaration. A later loss of the declaration fails closed.
- **Migration 1910.** The check it replaces is the one Postgres names `core_record_file_check1`
  (the key's check names two columns, so it takes `_check`). Rows that exist pass the new check.
  The breaking mark is right: the release before would purge a record's files after a rollback.
  Trigger files run only when a schema is made, so the migration's own trigger stands.
- **The merge.** Main's side was kept where both had built the same thing (migrations after the
  baseline, the dev database); the removed live relay stays removed.
- **Setup.** A gym already set up is asked only for what it lacks (a name, a time zone); its
  country and currency change only when a person changes them.

## Fixed here

- Four pinned lists in tests had not taken the branch's changes (`settings.timezone` for customers
  and pack roles, the library item's form, the document rules' reads outside the seam), and the
  client template's customer client was stale. CI found them; the builder had run files singly.
- A sample class name that may be a real gym's was replaced by the builder with made-up ones.
- `templates/client/gitignore.template` did not ignore `.cos/`, where `cos review` keeps its
  sign-in. Added.

## Left for the builder (none blocks the merge)

1. `cos review start` against a live host is refused, but the token it just saved stays in the
   checkout: forget it when the first call is refused (`review/run.ts`).
2. The restore check reads every ref of the document, not only those that refuse a delete: a
   program in the Trash that also names an exercise deleted meanwhile cannot come back until the
   exercise does.
3. A program in the Trash holds nothing, so its current published version can name a phase
   deleted meanwhile; the restore mends the working copy only.
4. `waits` can be declared by any read tool, a customer's or the public's too: hold it to
   staff tools.
5. Review comments and their pictures are read with `records:read`; `feedback:review` guards the
   tools only. Test environments only.
6. `phaseDelete` rewrites programs one at a time; a program an older rule now refuses stops it
   part way. A second run finishes it.
7. `classRefresh` rewrites sessions of the week in progress, and drops this week's session that
   the new version no longer has (to the Trash). As described; worth the owner's eye.
8. No test calls the class tools as a coach; the role's limits are what refuse them.

## Numbers

- The text chat's branch (#953) keeps ADRs 1320 to 1329, stage 98 and block DI. The builder
  renumbered this branch: ADR 1320 is 1331, ADR 1325 is 1332, stage 98 is 105, block DI is DJ.
  Left over, for the builder: "stage 98" still said of this work in `design/parts-checks.json`,
  `design/mockups.json`, `design/tools/mockups.mjs` and the Feedback pack's docs pages.
- Migration 1910 stays. The Tradies spec's block (1910 to 1919) must start after it.
- The text branch's migrations (1890, 1891) will land after 1910; the migrator goes by name, not
  by the highest number, so the order is fine.

## Not checked

- Full suites locally: CI runs lint, typecheck and the unit suites; no end-to-end test runs on a
  pull request.
- The builder's and the setup screen's look. The owner passes screens.
- Native twins.

## Where this stands, 8:25 PM

- **The gym base** is pull request #960, at 9ba4baa8f: `main` merged through #963, the builder's
  renumbering in, mergeable. Its CI run sat in the queue from 8:10 PM and began at 8:20 PM. The run
  before it (83af26524) had passed every job that finished; `main` moved under it twice, each time
  a conflict in the docs pictures' list, a redraw and a new run. It is squash-merged when green.
- **The gym's setup** is merged onto the gym base locally (branch `timoconnellaus/gym-setup-landing`,
  two conflicts settled: the shell keeps both `build` and the setup screen, `product.ts` checks
  both). Its own tests, the products test, the API contract and the client template's check pass
  locally. Its pull request is opened once #960 is on `main`.
- #964 (the side panel and weekly times on their own) is held by its session until #960 is in or
  8:55 PM, whichever is first; if it goes first, #960 takes one more merge of `main`.
