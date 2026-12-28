# ADR 1950: Every piece of work has an issue

Status: accepted, 2026-12-25 (the owner: "I want to visualise what we've got backed up / done and
progress. Plus make sure we don't miss anything"; to the proposal below, "Yes, set it up").

## Context

Work was written down in several places: stage specs, open issues, pull requests, plans and chats.
Nobody could see all of it at once, and a piece could be dropped without anyone noticing.

## Decision

1. **An issue for each piece of work, and it is the one place the work is tracked.** A stage spec
   still says what to build and what each step built (CONTRIBUTING.md, Working in parallel). A
   milestone is something launched, not a round of building.
2. **A pull request names its issue:** "Closes #12" for the one it finishes, "Part of #12" when more
   pull requests are to come. The check "Names its issue" (`scripts/work-tracking.mjs --pr`) fails
   one that names no open issue. It passes a pull request opened before 26 December 2026 (UTC), one
   opened by a bot, and one labelled `no-issue`, whose description says why.
3. **An issue being built has the label `building`.** Whoever starts it adds the label.
4. **Once a day, one issue labelled `tracking`** lists the pull requests with no issue, the issues
   being built with no pull request and nothing new for three days, and the pull requests with
   nothing new for three days. It is rewritten in place and closes when it is empty.
5. **The repository is public.** No customer's name, private product or unfixed security weakness
   goes in an issue, a milestone or a label. That work is tracked in a private repository.

**Amended 2026-12-29 (the owner): epics.**

6. **One epic for each feature or part of the application.** It is an issue, and each piece of work
   is a sub-issue of it (GitHub's own). A bug fix, a small change or maintenance needs no epic.
7. **One label says which stage it is at,** and makes it an epic: `epic: prd`, `epic: screens`,
   `epic: build` or `epic: deployed`. It moves on once that stage's retro is done
   ([ADR 2910](2910-prd-then-screens-then-the-build-with-retros.md)), and the epic closes with the
   last retro, so a retro has no label of its own.
8. **The PRD names its epic (`Epic: #12`) and the epic links its PRD.** `pnpm lint` fails a PRD with
   no epic, and an agreed spec with no PRD. "Names its issue" also fails a pull request adding a PRD
   whose epic is not an open epic. The daily list adds the epics past their first stage with no link
   to a PRD, and those with two stage labels.

## Consequences

- Branch protection does not require the check. Making it required is the owner's to decide.
- The checks find a new feature by its spec or its PRD. One built from an issue alone, with neither,
  is for the review to catch.
- The daily list knows only what has an issue or a pull request. A branch with neither is missed.
