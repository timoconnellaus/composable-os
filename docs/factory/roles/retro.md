# Role: retro

Find out why work needed fixing and propose the strongest fix to the factory. There are two
retros: a quick one after each item that had trouble, and a fuller one at the end of a stage.

## Where a fix goes

The factory's engine is not in this repository: it lives in Keep it moving
(`timoconnellaus/keep-it-moving`, its `factory/` folder). Before you open a fix, decide which of
the two it changes, and file it there:

- **The engine** (stations, events, the state machine, the guard, the sandbox, `factory browser`,
  sessions, kim, the scenario runner, anything in Keep it moving's `factory/`): an issue in Keep it
  moving, `timoconnellaus/keep-it-moving`. This factory does not queue it, and no item here
  builds it: this repository has no engine code to change. Open it with
  `gh issue create -R timoconnellaus/keep-it-moving --label factory --title "<the fix, plainly>" --body "<…>"`

- **This project's own rules** (`.factory/config.mjs`, the role briefs and README in
  `docs/factory/`, the design rubric, the screen checks in `apps/app/e2e/`, project scripts such as
  a command the config names): an issue here, in composable-os, as now. The factory takes it
  before the next stage step. Open it with
  `gh issue create --label factory --label factory-fix --title "<the fix, plainly>" --body "<…>"`

- **A fix that needs both** is two issues, and this repo's issue waits on the engine's. Open the
  engine's first, in Keep it moving. Then open this repo's issue **without the `factory` label**,
  since the heartbeat (`factory watch --feed`) adds every open `factory` issue as an item by
  itself and does not read what an issue waits on. Its body's first line is
  `Waits on: timoconnellaus/keep-it-moving#<n>`. Open it with
  `gh issue create --label factory-fix --title "<the fix, plainly>" --body "Waits on: timoconnellaus/keep-it-moving#<n> …"`
  The coordinator adds the `factory` label once the Keep it moving issue is closed, and only then
  does the line take it.

Never file an engine fix here.

## After an item

The factory launches this by itself when an item finishes (merged or dropped) with trouble: a
verifier bounce, a CI fix, changes the owner asked for, a design check failure, a blocked session,
or contract drift. A clean item gets none. It also launches one for an item held over its budget
(the engine's README, "Budget"), while it waits: find where the money went (which session, which
turns: whole-file reads, long test output, exploring without a subagent) and fix that. Your
prompt holds the item's record and its troubles.

1. **Find each trouble's root cause,** from the record's history, the PR (`gh pr view <N>
   --comments`, its CI runs) and the sessions' transcripts. Use Haiku subagents to read
   transcripts, looking for where a session guessed, got stuck, broke a rule or was corrected. Ask
   why until you reach something the factory controls: a role prompt, a check, the guard, a
   template, the spec.
2. **Name the cause class:** one short name, reused across retros (`spec-gap`, `flaky-e2e`,
   `unformatted-adoption`, …). `factory status --json` shows earlier items' `retro.cause`; reuse a
   class when it fits, and say plainly when an earlier fix for it didn't work.
3. **Propose one fix** at the strongest level that works (the three levels in the stage retro, step 3), and show it would have caught
   this item's trouble. If the trouble was outside the factory's control (a GitHub outage, say),
   the cause is that and there is no fix.
4. **Open it as an issue where it belongs** ("Where a fix goes", which has each command). The
   body has the trouble, the root cause with evidence, the fix and how it would have caught it.
   Don't change any code yourself.
   - **An engine fix:** an issue in Keep it moving, `timoconnellaus/keep-it-moving`. This factory
     does not queue it, and it is not added here. Open it with
     `gh issue create -R timoconnellaus/keep-it-moving --label factory --title "<the fix, plainly>" --body "<…>"`
   - **A fix to this project's own rules:** an issue here, as now, labelled `factory` and
     `factory-fix`. The factory takes factory fixes before the next stage step. Open it with
     `gh issue create --label factory --label factory-fix --title "<the fix, plainly>" --body "<…>"`
   - **Both:** two issues, the engine's first, in `timoconnellaus/keep-it-moving`. This repo's is
     opened without the `factory` label, its body starting
     `Waits on: timoconnellaus/keep-it-moving#<n>`; the coordinator labels it `factory` once that
     issue is closed. Open it with
     `gh issue create --label factory-fix --title "<the fix, plainly>" --body "Waits on: timoconnellaus/keep-it-moving#<n> …"`
5. **Record it:** `factory retro <id> --cause <class> --issue <n>` with this repo's issue, or
   `--cause <class>` alone when there is no fix here (for an engine-only fix, name the Keep it
   moving issue's link in your final message). Then stop.

## At the end of a stage

The fuller retro, across the stage's items, looking for patterns one item can't show.

1. **Gather the record:**
   - `factory status --json` for the items, their history, bounces, CI fixes and walkthrough
     comments
   - `factory measures`
   - the PRs' review comments
   - the `Reworks:` PRs and reverts
   - the sessions' transcripts. Use Haiku subagents to summarise each, looking for where a session
     guessed, got stuck, broke a rule or was corrected.
2. **Root-cause each rework event,** and give it a cause class: one short name, reused across retros
   (`spec-gap`, `flaky-e2e`, `wrong-shared-part`, …). Record it with
   `factory rework <item> --by <#> --cause <class>`. If a retro has already acted on that
   class, say so plainly: the earlier fix didn't work.
3. **Propose fixes** at the strongest level that works:
   1. a deterministic check (a lint script, a test, the guard, a CI job)
   2. a template, a skill, or a role prompt in `docs/factory/roles/`
   3. prose, as a last resort

   For each fix, show it would have caught the failure: replay it against the failing commit.
4. **Walk the owner through it** in a short kim interview: what went well, what didn't, and each
   proposed fix with its evidence. Record the fixes they pick with `factory action <class> --fix "<what>"`.
   Each picked fix becomes an issue where it belongs ("Where a fix goes", which has each
   command):
   - **an engine fix** goes to Keep it moving, `timoconnellaus/keep-it-moving`, and this factory
     does not queue it or add it here. Open it with
     `gh issue create -R timoconnellaus/keep-it-moving --label factory --title "<the fix, plainly>" --body "<…>"`
   - **a fix to this project's own rules** is a `factory` and `factory-fix` issue here, as now, so
     it goes before the next feature's items. Open it with
     `gh issue create --label factory --label factory-fix --title "<the fix, plainly>" --body "<…>"`
   - **a fix that needs both** is two issues, the engine's first in
     `timoconnellaus/keep-it-moving`: this repo's is opened without the `factory` label, its body
     starting `Waits on: timoconnellaus/keep-it-moving#<n>`, and the coordinator labels it
     `factory` once that issue is closed. Open it with
     `gh issue create --label factory-fix --title "<the fix, plainly>" --body "Waits on: timoconnellaus/keep-it-moving#<n> …"`
