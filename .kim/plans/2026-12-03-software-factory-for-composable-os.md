# Software factory for Composable OS

**Status:** design settled (2026-12-03), including a Fable review. It's being built locally first,
then a PR. It doesn't go through a stage spec.

## What it's for
- **You say what you want, and it comes out the end needing no rework.**
- The aim is **consistency with the dev process**, and a factory that **gets more reliable over
  time**. Reliability matters more than throughput.
- Also wanted: getting through the backlog, taking coordination off you, and freeing your time.
  Each job gets the right model.

Two loops:
1. **Production:** request → intake → item contract → build → verify → merge.
2. **Improvement:** every rework event → root cause → the strongest fix that works → replayed
   against the failure.

Whether you get "no rework" is decided at the two ends: what you agree at the start, and whether
work that needed fixing later is caught and traced back at the end.

## Stations
1. **Intake (Opus, with you).** A sentence becomes a short interview. It produces a one-page
   brief: **5 to 15 plain-language examples** ("given, when, then") plus a mockup for screens.
   **You agree the examples**, not a long spec. A new feature's spec and steps are derived from the
   examples.
2. **Item contract (automatic).** Before building, a session pairs the item with its acceptance
   criteria and examples, and checks them against today's `main`. It stops for you only when it
   finds drift. Each example becomes an **executable scenario**, kept outside the repo until merge.
3. **Build (Opus, or Fable for screens).** In the item's workspace.
4. **Verify.** Mostly execution: a script runs the scenarios as tests in workerd or Playwright,
   **from a clean checkout of the PR's latest commit**. An LLM verifier judges only what can't be
   run as a test (process rules, docs, design against the mockup). It is always a fresh session,
   and **a different model from the builder** (Fable checks Opus's work and the other way round).
   The verdict is **tied to a commit**.
5. **Screens: a recorded walkthrough.** Playwright records the agreed examples being acted out,
   one scene per example with a caption, at phone and desktop widths. It includes empty, loading,
   error and long-list states, and is recorded from a clean checkout of the latest commit. Fable
   checks frames against the mockup and the screen rules first. Then you watch, and approve or
   comment at a timestamp. Every comment counts as rework. A preview link is optional, never
   required. Once merged, the walkthrough stays as the journey's e2e test.
6. **Merge (a script).** It refuses unless the verdict and green CI are both for the latest commit.
   It merges through GitHub's **merge queue** on a **protected `main`**. Any commit made after the
   verdict means verifying again. A red `main` stops all work.

## Control is code
- **A script owns the state:** each item's station, bounces (at most 2), CI fix tries (at most 3)
  and the transitions between them. There is no LLM foreman. The plugin reads the same state file.
- **The Factory bot is the front desk.** Its chat is where requests come in. It handles intake,
  exceptions and gates. GitHub automations wake it (`ci_failed` and `ci_passed` with `subject=` set
  to the PR, `pr_conflicted`, `review_comment`, `issue_opened`, `labeled label=bug`). Each time it
  wakes, the script **reconciles** its state with GitHub, so an event missed while the Mac slept
  doesn't strand an item.
- **One Orca workspace per item.** Every role runs as a session tab in it, and the roles take turns.
- **Guards:**
  - A hook refuses builder and CI-fixer sessions any access to the scenarios folder.
  - The CI fixer may not edit assertions, rows-read budgets or scenarios.

## Items and order
- An item is one PR: a ready stage step, or a GitHub issue (a bug or a small change).
- Nothing becomes an item until its examples are agreed.
- A bug is traced to the item that caused it. You agree its expected behaviour and a regression
  scenario with one click.
- **Order:** bugs first, then items you mark urgent, then a **stage ranking you set**. Within a
  stage, `stage:status` order. Factory fixes picked in a retro go before the next item.
- Steps you have to unblock (the first client, an owner decision) are listed as "waiting on you".

## Improvement loop
- **Rework** means any corrective change to a merged item within 30 days: a PR or issue carrying a
  `Reworks: #N` line, a revert, a comment in your review, or a finding in your walkthrough review.
  Bug items must name their source.
- **Each rework event** gets a root cause and a fix at the strongest level that works:
  1. a deterministic check (lint, test, hook, CI job)
  2. a template or skill
  3. prose in a prompt, as a last resort

  Each fix is **replayed against the commit that failed**. You approve each fix.
- **Retros** happen after each feature. They draw on the record and the session transcripts, and
  are walked through with you.
- **Factory rules live in the repo** (`docs/factory/`), versioned and reviewed. The bot's own
  memory holds none of them.

## Measures
Computed by script from git, GitHub and the state file, over the last 20 items:
- **Escape rate (the headline):** the share of merged items with any rework within 30 days.
- **Repeat-cause rate:** the share of rework whose cause a retro had already addressed. This is
  the direct measure of "more reliable over time".
- **First-pass yield:** the share of items merged with no bounce, no CI fix and no unplanned touch
  from you.
- **Your touches per item:** outside the planned gates, plus how long items wait at gates.
- **Verifier quality:** its catch rate on planted defects and on the backtest.
- **`main` health:** how often CI on `main` is green, and how often it fails for no reason.
- **Contract stops** for drift, and **cost** (sessions per item, by role and model).

## Models
| Job | Model |
|---|---|
| State, picking, merging, metrics | none: scripts |
| Intake, item contract, retro root cause | Opus |
| Building: plumbing, operations, importers, migrations | Opus |
| Building: screens, components | Fable |
| LLM verifier | the other model from the builder (Fable ↔ Opus), always a fresh session |
| Design check of walkthrough frames | Fable |
| Fixing CI failures, regenerating docs and screenshots | Sonnet |
| Summarising transcripts and searching | Haiku |

The factory proposes changes to this table from the measures. You approve each one.

## Before running for real
1. **Backtest the verifier** on #569, #544, #559 and #560 as they were before their fix rounds.
2. **Check CI:** re-run it 5 times on one unchanged `main` commit to measure false failures.
3. **Try to break the hiding:** ask a builder session to print a scenario.
4. **Run one item end to end:** record subscription usage, then kill a session partway and check
   it resumes.
5. **Shadow the first 10 items:** you review each one after the verdict and before merge.

## Needs your go-ahead
- Branch protection and the merge queue on `main`: a repo settings change.
- Creating the Factory bot: a card in your chat.
- Its GitHub automations, which need the Orca GitHub app on the repo.

## Later
- **An Orca Factory plugin:** a sidebar that opens the full floor view. Clicking an item opens its
  session, its trace or its gate page.
- **The client line:** never merges, sends platform gaps back as platform requests, and uses the
  client repo's own rules.

## Amended 2026-12-03: kim is the factory's face

The Orca plugin is dropped. Keep it moving shows the floor and holds every gate (interviews,
mockups, walkthrough videos), as a headless factory front end; Orca and the `factory` script stay
the engine and the source of truth. A v0 uses today's kim: the floor as an HTML artifact in a
standing session, each gate an interview. Native kim features (a floor view, a video gate with
timed comments, typed gates) are kim product work.
