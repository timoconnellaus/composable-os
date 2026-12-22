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

## Pick-up note, 10:30 PM

**The gym base, pull request #960** (`timoconnellaus/overnight-programs-issues`, head c360c68ca,
`main` merged through #975): reviewed and passed; every fix is pushed. 13 of 14 jobs pass. The
one left, `Unit runner 1/3`, times out in tests this branch does not touch
(`bookings-drop-in`, `rostering-checklists`) since CI moved to GitHub's runners at 8:54 PM; the
same job fails the same way on `main` (5ced20808) and on #964. The session that moved the
runners has been told. A rerun of the job is the only thing waiting.

- When that job passes and the pull request is mergeable: `gh pr merge 960 --squash`, then tell
  the #964 session the commit. Never `--admin`.
- If `main` moves first and #960 conflicts: in the worktree `review-builder-and-setup`, on the
  branch `timoconnellaus/review-builder-and-setup`, merge `origin/main`; for `screens.json` and
  any picture take ours, then `pnpm --filter @composable-os/screens shoot`, then
  `pnpm --filter @composable-os/docs generate`; push with
  `git push origin HEAD:refs/heads/timoconnellaus/overnight-programs-issues`. `main` split
  `operations/record.ts` (#978): this branch's record changes now live in the `record-*.ts` files.
- After a redraw, check each picture's size in `screens.json` against its file: this machine under
  load measured two short (rostering-pay, shop-checkout), which fails the docs test.
- Before each push, the new commits and messages are scanned for secrets, private hosts and names.

**The gym's setup** (`timoconnellaus/gym-setup-landing`, pushed, no pull request yet): the setup
branch bf07601fa merged onto the gym base, two conflicts settled, its targeted tests passing
locally. Reviewed and passed.

- Once #960 is on `main`: merge `origin/main` into this branch (the same changes arrive squashed,
  so expect none or only the pictures' list), redraw and regenerate if the check says stale, push,
  open the pull request against `main`, wait for green, squash-merge.
- Its description should say: one setup screen (Your gym) in a frame without the menu, Get started
  on Today, `setup.dismissGetStarted`, `setupRequires` now holds the name too; a gym already set up
  is asked only for what it lacks.

Merging only: no release, tag, publish, deploy or migration run.
