---
name: retro
description: Run the short retro that closes each stage of a feature - after the PRD is agreed, after the screens are agreed, and after the back end is deployed - and change the skills, rules and automatic checks so the next one goes better. Use when a PRD or a feature's screens have just been agreed, when a feature has been deployed, or when asked for a retro.
---

# Run a retro

Describes extension contract version 1. Nothing here depends on it: the line is for the skills
check.

A short retro closes each stage of a feature (ADR 2910). It improves the process; it does not
produce a document. It is done when what it changed is on `main` or has its own issue, or when
there was nothing to change.

| Closes | When | Look at |
| --- | --- | --- |
| The PRD | Same session, once it is agreed | Each decision of yours the owner had to correct, and what would have made you decide well |
| The screens | Same session, before a new one starts the back end | The rounds each part took, the corrections given (`kim corrections`), changes to the PRD |
| The back end | Once it is deployed | The review findings (`review-build`) and their answers, fixes on the pull requests, deviations in the spec, changes to the PRD, mistakes in built screens, tests that failed after merging, the deploy |

## Steps

1. **Go through what happened,** from the row above. Ask the owner only what the record doesn't say.
2. **For each thing that went wrong or took twice, find what would have stopped it.** A finding that
   came up in more than one review always counts. Take the first of these that can:
   1. **An automatic check.** If a machine can judge it, write the check: a rule in `scripts/rules/`
      with its test, or the screen checks in `design/tools`.
   2. **A skill,** when it is about how to do a kind of work, or what a product is
      (`product-<id>`). Change the step that let it through.
   3. **A written rule,** when it holds everywhere: `docs/ui-rules.md` or `docs/screen-standards.md`
      for screens (with the owner's agreement), `AGENTS.md` for the rest.
3. **Turn written rules into checks.** Go through the rules this stage added or leaned on. Each one
   a machine can judge becomes a check, and its sentence comes out of the skill or `AGENTS.md`,
   unless it is about money, safety, privacy or permission, which stays written too. A UI rule keeps
   its text, which people cite, and names its check. A correction keeps its file and gets
   `coveredBy` with the check's name, so mockups are no longer asked about it.
4. **Drop a rule that isn't helping:** one nobody needed, that got in the way or that another
   covers. A rule about money, safety, privacy or permission is dropped only by the owner, and so is
   any rule the owner gave.
5. **Make the changes now,** in one pull request (the stage's own, if it is still open). A change
   too big for it gets its own issue. Neither holds up the next stage.
6. **Leave a short note:** five lines at most in that pull request's description, saying what
   changed and why. No retro file is kept.
7. **Tick the retro's line** (2, 4 or 8), which moves the epic on, and closes it after the last:
   `pnpm epic done <number> <line> <link to the pull request or the issue>`. When nothing needs
   changing: `pnpm epic done <number> <line> "nothing to change"`.

## The check

`pnpm lint` passes with the new checks in it, and every written rule that became a check is gone from
where it was, or names its check.
