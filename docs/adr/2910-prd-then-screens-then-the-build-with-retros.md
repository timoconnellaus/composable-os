# ADR 2910: A PRD first, then the screens, then the build, with a retro closing each

Status: accepted, 2026-12-29 (the owner). It adds the steps before and after a stage's spec and
build. ADRs [1770](1770-a-screen-is-built-from-the-mock-up-the-owner-agreed.md) and
[1830](1830-figcraft-is-retired-and-every-view-is-hand-owned.md) (a screen is built from its agreed
mock-up) and [1950](1950-every-piece-of-work-has-an-issue.md) (an issue for each piece of work, amended the same day with epics) stand.

## Context

Features that began with a carefully settled requirements document went well, and most of the product
was built without one. A stage went from an interview to a spec that mixed what people need with how
it is built, and its screens could be designed before, during or after it. The list of corrections
covered mockups only, so a mistake found on a built screen, or by a reviewer, could be fixed there
and made again on the next one.

## Decision

1. **The order is PRD, screens, back end and tests, deploy.** Each step is finished before
   the next starts, and a short retro closes it. `AGENTS.md` (How a feature
   is built) is where the steps are written.
2. **A PRD says what people need; a stage spec says how it is built.** A PRD is in
   plain business language with no screens or technical design. The spec is written after the screens
   are agreed, links the PRD and the mockups, and does not repeat them. A feature has one PRD and as
   many specs as its build needs. Whether agreed PRDs can be in this public repository is not yet
   decided by the owner; until it is, an agreed PRD stays private, its spec names the epic
   (`PRD: epic #12`) and `pnpm lint` refuses one in `docs/prds/`. It names the feature's epic. It can change during the build, first and with a dated note; it is never skipped.
3. **The corrections list covers every screen, drawn or built, whoever finds the mistake.** A
   correction goes on it the same day, and later mockups are compared with it (`kim compare`).
4. **A check holds the order** (`scripts/rules/process.mjs`, in `pnpm lint` and CI's documents job).
   A spec that says "spec agreed" with a date from 2026-12-29 names an agreed PRD and the agreed
   mockups, each compared with the rules and corrections as it stands now. Where there is nothing to
   name it says "not needed" and why.
5. **A retro closes the PRD, the screens and the deployed back end.** The first two are in the
   session that did the work, and a new session starts the back end. A retro's result is a changed
   process: a check, a skill or a rule, merged or with its own issue, so that a retro never holds up
   the next step. A rule a machine can judge becomes a check and leaves the skill it was in. A rule that isn't helping
   is dropped. No retro documents are kept, only a short note in the pull request.
6. **Bug fixes, small changes and maintenance need no PRD.** The `write-prd` skill draws the
   line.
7. **Every part already built goes through the same steps,** one part at a time, starting from a look
   at the part as it is. Work already being built on 2026-12-29 carries on as it began.

8. **An epic has eight lines, ticked in order by one command** (`pnpm epic`, `scripts/epic.mjs`), each
   with a link that proves it: PRD agreed, its retro, screens agreed, their retro, back end and tests
   built, reviews answered, live, final retro. The command moves the stage label, so the two can't
   disagree, and `node scripts/epic.mjs list --json` is what a page showing every part reads.
9. **Once a part has an epic, what has not been started under it waits for its PRD,** even if its spec
   was agreed before. Work with no epic carries on. "Names its issue" holds this on each pull
   request that names an issue under an epic; a bug, an issue labelled `no-prd` and documents pass.
10. **A built pull request is reviewed twice, by models that did not build it** (`review-build` skill):
    a fresh Opus agent and Gemini through Antigravity, looking for corners cut, tests that prove
    nothing and promises missed. Each finding is answered: fixed, wrong with the proof, or left to an
    issue. Security, privacy and money findings are kept in a private repository, because this one
    is public. The record says which commit was read: any other commit that no answer names as a fix is
    looked at again before the review counts as answered. A pull request that needs no review has the label
    `no-review`, and its description says why.

## Consequences

- Neither the reviews nor "Names its issue" is required by branch protection. An epic can't pass
  "Reviews answered on every pull request" without them.

- Specs agreed before 2026-12-29 are not checked. The few with no date in their Status line are
  listed in `scripts/rules/process.left.json`, and the list only shrinks.
- The check reads what a spec says. Whether the PRD is any good, and whether a piece of work should
  have had one, is for the review.
- A mockup changed after its spec was agreed has to be compared again before `pnpm lint` passes.
- Rule 1 in `.kim/design-rules/rules.md` still speaks of the owner and mockups. Changing its words
  would ask every compared mockup for a new answer, so the wider rule is in that file's introduction.
