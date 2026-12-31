---
name: review-build
description: Review a built pull request before it is merged, to find corners cut, tests that prove nothing and promises missed - a fresh Opus agent and Gemini (through Antigravity) read the same brief, and every finding gets an answer. Use when a pull request that builds part of an epic is ready, or one that touches money, permissions, sign-in or private details, or when asked to review what was built.
---

# Review what was built

Describes extension contract version 1. Nothing here depends on it: the line is for the skills
check.

Two reviewers who did not build it read the change against what was promised (ADR 2910). A review
looks at the work; a [`retro`](../retro/SKILL.md) changes the process.

## Which pull requests

| Pull request | Reviewed by |
| --- | --- |
| Builds part of an epic, or touches money, permissions, sign-in or private details | Opus, then Gemini |
| Other code | Opus (`post --opus-only`) |
| Documents only, or a bug fix | Neither has to |
| Under an epic, and there is truly nothing to review | Neither: label it `no-review` and say why in its description |

Never one from a fork: its text would reach a model here. The command refuses it.

## Steps

1. **Make the copy** once the pull request's checks have passed:
   `pnpm review:build prepare <pr>`. It is a throwaway folder with the change, the PRD, the issue,
   the epic and the brief ([`brief.md`](brief.md)). For a PRD kept private add `--prd <file>` only
   if the owner agreed that Gemini may read it; without it, the spec's acceptance criteria are used.
   The builder's own summary is left out on purpose.
2. **Opus:** start a fresh Opus agent. Give it the path to the brief and the copy, the schema
   ([`schema.json`](schema.json)) and where to write (`out/opus.json`), and nothing about what you
   think of the work.
3. **Gemini:** `pnpm review:build gemini <pr>`. It can run while Opus does; neither sees the other's
   review. It tries twice, and prints how much of its week is left. At medium effort a change of
   3,000 lines took 11% of a week (2026-12-29); at high effort one of 10,000 lines took 32%, so
   high is for a change to money, permissions, sign-in or private details that is hard to follow:
   `COS_REVIEW_MODEL=gemini-helium-high`.
4. **Put the findings on the pull request:** `pnpm review:build post <pr>` shows what would
   be public and posts nothing. Read it: a weakness that a reviewer called a bug has its kind changed
   to security, privacy or money first. Then `post <pr> --checked`. Those three kinds go to an issue
   in the private repository, and the pull request says only how many. Never write one of them in a
   public comment, commit or issue.
   It refuses a promise called missing that has no finding: write one in the review's file, in words
   that can be public, and put its title in the line's `finding`.
5. **Answer each finding yourself, after reading the code it names.** A reviewer can be wrong and
   sound sure.
   - `pnpm review:build answer <pr> 3 fixed <commit>`, a commit of this pull request, or one that
     reached main after it.
   - `pnpm review:build answer <pr> 3 wrong "<what proves it>"`. For "this test proves nothing",
     break the feature where the finding says and show that the test fails.
   - `pnpm review:build answer <pr> 3 later <issue>`. Something the PRD promised is left for later
     only if the owner agrees (`--owner-agreed`).
   - `pnpm review:build answer <pr> p1 …` for a private one.
6. **If you and a reviewer disagree,** a fresh Opus agent decides from the code, told both sides. A
   disagreement about money, privacy or permission is the owner's:
   `pnpm review:build answer <pr> 3 owner "<question>"`.
7. **If something serious was fixed,** run `prepare`, then `gemini <pr> --again` and `post`, once.
   It is told what was fixed, and a finding it gives again is open again. A commit after the review
   that no answer names also needs this.
8. **Merge when nothing is without an answer:** `pnpm review:build status <pr>` after the last push.

The epic's line "Reviews answered on every pull request" can't be ticked until this is done for all
of them.

## When Gemini can't be reached

The command labels the pull request `gemini-owed`. It can be merged on the Opus review, and the
Gemini review is done later: the epic's line waits for it. A change to money, permissions, sign-in
or private details waits for Gemini before merging, unless it is an urgent fix. Tell the owner if it
is signed out or its weekly limit is gone; don't sign in or change its settings.

## The check

`pnpm review:build status <pr>` says 0 without an answer, and the newest commit has a green
"Review answered".
