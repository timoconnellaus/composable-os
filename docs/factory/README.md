# The factory

The factory is how Composable OS gets built by agents. The owner says what they want, and it comes
out the end needing no rework. Each failure makes the factory better, not just the one PR it
happened on. Reliability comes before throughput.

It runs locally, in Orca, on the owner's Claude subscription. The design and the reasons for it are
in `.kim/plans/2026-12-03-software-factory-for-composable-os.md`.

## Using it

1. **Say what you want** to the coordinator, in a sentence or two. Today the coordinator is a
   Claude session in this repo; later, the Factory bot. It interviews you in kim until you agree
   5 to 15 examples, then adds the item: a GitHub issue, a stage step, or a private brief.
2. **Watch the floor** in kim's Factories (`factory kim` prints its link). It puts what waits for
   you first. There you can also drag the stages into the order you want them built, and stop or
   restart the line.
3. **Answer gates in kim** when the floor says so: pick a mockup (or ask for another round), or
   watch a walkthrough and approve it or pin comments to its moments. A held item with neither
   asks you what next (send it back to the builder, try again, drop it). Each decision becomes
   the item's next event.
4. **Keep the heartbeat running:** `factory watch --merge --feed` waits on kim for events: your
   decisions, ranking and line, and GitHub's CI results, merges and pushes to `main` (kim's
   webhook on the repo). After each batch, and at the latest every 30 minutes, it reconciles
   (reads GitHub for the truth), merges what is ready and starts the next item when the line has
   room, launching each next session. If kim can't be reached it tries again a minute later;
   `factory watch --poll` reconciles every two minutes instead (`--every <s>`). On the owner's
   Mac it runs as a launchd agent, `dev.composableos.factory` (in `~/Library/LaunchAgents/`,
   running `factory watch --merge --feed` and logging to
   `~/Library/Logs/composable-os-factory/watch.log`), so it survives restarts. To stop it, run
   `launchctl bootout gui/$(id -u)/dev.composableos.factory`. To stop the line but keep the heartbeat, run `factory line stop` (or stop it in kim).

When an item merges or is dropped, the factory removes its Orca workspace and branch, and its hidden scenarios (merged, they are regression tests in the repo). Its brief, walkthroughs and session transcripts stay for the retro.

Everything else happens on its own: each station's session starts when the item reaches it, in
the item's Orca workspace. `factory merge <id>` merges once the verdict and green CI are for the
same commit.

## Two loops

1. **Production:** request → intake → item contract → build → verify → merge.
2. **Improvement:** every rework event → root cause → the strongest fix that works → replayed
   against the failure.

## Items

An item is one PR. It is either:

- a ready stage step (`pnpm stage:status --next`, whose spec the owner has already agreed), or
- a GitHub issue labelled `factory`: a bug (also labelled `bug`) or a small change. `screens`
  marks one that changes a screen (it gets the design check and a walkthrough), and
  `mockup-agreed` a small screen fix that needs no mockup round.
- a private brief (`factory add brief <id>`), for work that shouldn't be described on GitHub
  before it ships, such as a security fix. The brief stays in the factory's home and goes into
  each session's prompt.

Nothing becomes an item until the owner has agreed its examples. Every item gets its own Orca
workspace, and each role runs as a session tab in it, taking turns.

**Order** (`factory next`, `factory queue`): bugs first, then factory fixes from a retro, then
items the owner marks urgent, then stages in the owner's ranking (dragged into order in kim, or `factory rank 91 29 …`), then
step number. The factory works `parallel` items at once (`factory parallel 10`, the owner's
setting since 2026-12-04), and runs at most `browsers` of their browser runs at once (`factory
browsers 2`, the default): see "Browser work runs through the factory". Two rules shape the ranking (`plan.mjs`, agreed 2026-12-03):

- **A started stage is finished first.** A ranked stage with built steps or items goes before
  every ranked stage not yet started.
- **What a stage waits on is pulled forward.** When a not-built step of a ranked stage needs a
  step of a lower-ranked stage (directly, or through steps in between), that step takes the
  waiting stage's rank and goes before its steps. Nothing is pulled through a step that waits on
  something outside the specs (the owner's agreement, a client): it can't be built anyway.

**Feeding the line** (`factory feed`, or `watch --feed`): when there is room, the factory starts
the next queued item, or else adds and starts the next of the open `factory` issues and the ready
steps of ranked stages (and the steps pulled for them). Screen steps wait until screens are
proved on small fixes: `factory screens proved` lets them in.

## Stations

`scripts/factory/machine.mjs` is the state machine. A script owns the state, not a model.

| Station | Who | Ends with |
|---|---|---|
| intake | the Factory bot (Opus), with the owner | 5 to 15 examples the owner agrees, plus a mockup for screens; then an issue or a stage |
| contract | Opus (`roles/contract.md`) | `contract-ok`, or `contract-drift`, which holds the item for the owner |
| mockup | screens without a mockup agreed at intake: the designer (Fable; `roles/designer.md`) writes a brief from the job, draws 2 or 3 real options, has an Opus critic score them against `design/rubric.md`, and revises | `mockup-ready`, which holds the item for the owner: `mockup-approve`, or `mockup-change` (design rework) |
| build | the builder (Opus, or Fable for screens; `roles/builder.md`) | `built --pr N --sha S` |
| verify | the scenario runner (a script) plus the verifier (the other model; `roles/verifier.md`) | `verify-pass --sha S` (needs a passing scenario run at S) or `verify-fail` |
| design | Fable (`roles/design.md`), screens only | `design-pass` or `design-fail` |
| walkthrough | the owner watches the recorded walkthrough | `walkthrough-approve`, or `walkthrough-comment` (counts as rework) |
| ci | GitHub Actions; `factory reconcile` reads the result | `ci-passed` on the verified commit, or `ci-failed` |
| ci-fix | Sonnet (`roles/ci-fixer.md`) | `fixed --sha S`, which goes back to verify; a re-run with no new commit (S is still the verified commit) goes back to ci with the verdict kept |
| merge | `factory merge` | merged through the merge queue |

**Limits:** ten returns from the verifier and ten from the design check (each its own count), and
three CI fixes. What can't be fixed stops sooner: a check marks a finding still there from its
last return (`--repeat`), and one back unfixed twice in a row holds the item; a builder that
can't fix a finding in the item says so (`blocked`). Every return or block carries a
`--summary`, one plain sentence that kim shows the owner, with the agents' Markdown detail folded
under it; a block the factory caused (`--factory`) files a `factory-fix` issue and is shown as a
factory problem. Past any of these, the item waits for the
owner, who decides in kim (a decision gate): send it back to the builder (counted apart, so it doesn't use up a check's returns), pass
the design check over its finding, try the station again, or drop it.

**Verdicts are tied to a commit.** CI passing on a commit the verifier didn't see, or any new commit
on the PR after the verdict, sends the item back to verify. The one exception is the commit that
adds the verified scenarios as regression tests: the factory makes it itself, and it may change
only those files.

## Guards

- **Hidden scenarios.** Scenarios live in the factory's home (`~/.composable-os-factory/scenarios/`),
  outside every checkout, until merge. The guard hook (`scripts/factory/guard.mjs`, installed
  with `factory install` and written into each item workspace's `.claude/settings.local.json` by
  `factory start`) refuses every session in an
  item's workspace any reference to that home, except the contract session, which writes the
  scenarios. The scenario runner is a script, so no LLM verifier needs to see them.
- **Roles send only their own events.** A builder can't mark its own work verified
  (`factory event` checks the caller's workspace).
- **Only a factory item changes the screen checks** (`apps/app/e2e/factory-checks.ts`,
  `machinery-text.ts`, `factory-known.json`), so a builder can't make a finding pass by listing
  it as known.
- **A stale API contract can't be built.** `factory event <id> built` (and `fixed`) runs the
  contract guard (ADR 0417, `pnpm --filter @composable-os/core exec vitest run
  test/api-contract.test.ts`) in the item's workspace, under the same sandbox as `factory browser`,
  and refuses the event while `packages/core/api/v1/*.json` is stale or has uncommitted changes
  (`scripts/factory/contract.mjs`). A prompt can't scope it away: any change to a tool's or
  operation's schema or description makes it stale, wherever the change is. Only the owner, outside
  item workspaces, can skip it (`--no-contract`). Where the factory itself already runs in a sandbox
  (its tests in a session), which a second sandbox can't be applied inside, the guard runs plainly.
- **The CI fixer can't edit tests.** If a test is wrong, the item goes back to the owner.
- **A red `main` stops the line** (`factory line stop`).
- **Browser work runs through the factory.** Chromium can't start in a session's sandbox (it
  registers a macOS service at launch). So a session asks `factory browser e2e|shoot|docs`, and
  the factory runs only those commands in the item's workspace, under its own macOS sandbox
  (`scripts/factory/browser.mjs`). That sandbox hides the factory's home as the session's does,
  but doesn't limit the network (the owner's choice, 2026-12-04).
  e2e runs, pictures and the factory's own scenario runs each take one of `browsers` slots
  (`slots.mjs`) and wait for a free one, so many sessions can work while only two drive
  Chromium. Each slot has its own e2e port.

## Design

Screens should be well designed, not just free of broken rules. That work happens before the
build, in the mockup station:

- **The brief** starts from the job: who uses the screen, in what moment, and the one thing it must
  make easy.
- **Options:** two or three that really differ, with real content.
- **A critic on another model** scores them against the rubric (`design/rubric.md`) and the owner's
  exemplars (`design/exemplars.md`).

After the build:

- the walkthrough runs deterministic screen checks on every scene: machinery text, accessibility,
  layout and console errors. Problems already on `main` are listed as known, and each is a
  factory item to fix.
- the design check scores the screenshots against the mockup and the rubric

Every choice the owner makes on a mockup or a walkthrough is logged with its reason
(`design/decisions.md`). A reason that comes up twice becomes a rubric line, or a check if it can
be one. The owner's gates on mockups and walkthroughs come off one screen kind at a time, once the
checks have caught everything the owner raised on 10 screen items of that kind in a row.

## Rework and the improvement loop

**Rework** is any corrective change to a merged item within 30 days:

- a PR or issue whose body has `Reworks: #N`, naming the PR it repairs
- a revert
- a change the owner asks for in review or in a walkthrough

A bug item must name its source once it has been traced. Record rework with
`factory rework <item> --by <#> --cause <class>`.

For each rework event, find the root cause and fix it at the strongest level that works:

1. a deterministic check (a lint script, a test, the guard, a CI job)
2. a template or a skill
3. prose in a role prompt, as a last resort

Replay the fix against the commit that failed, to show it would have caught it. Record it with
`factory action <class> --fix "<what changed>"`. The owner approves each fix.

**Retros** happen at two levels (`roles/retro.md`):

- **After each item** that had trouble (a bounce, a CI fix, changes the owner asked for, a design
  check failure, a blocked session, contract drift), the factory launches a quick retro by
  itself, in a standing `factory-retro` workspace on main. It finds the root cause, opens the fix
  as an issue labelled `factory` and `factory-fix` (which the line takes before the next step),
  and records `factory retro <id> --cause <class> --issue <n>`. A clean item gets none.
- **At the end of a stage**, a fuller retro across its items, looking for patterns one item can't
  show, walked through with the owner in kim.

## Measures

`factory measures`, over the last 20 merged items:

- **Escape rate (the headline):** the share of merged items with any rework within 30 days.
- **Repeat-cause rate:** the share of rework whose cause a retro had already acted on. This is the
  direct measure of "more reliable over time".
- **First-pass yield:** the share of items merged with no bounce, no CI fix, no change asked by the
  owner and no drift stop.
- **`main` health:** the share of recent `main` CI runs that are green.

## Models

| Job | Model |
|---|---|
| State, ordering, scenarios, merging, measures | none: scripts |
| Intake, item contract, retro root cause | Opus |
| Building: plumbing, operations, importers, migrations | Opus |
| Building: screens, components | Fable |
| Verifier | the other model from the builder (Fable ↔ Opus), always a fresh session |
| Design check of the walkthrough | Fable |
| CI fixes | Sonnet |
| Summarising transcripts, searching | Haiku |

The factory proposes changes to this table from the measures. The owner approves each one.

## Commands

`pnpm factory install` puts the factory outside every checkout: its scripts in
`~/.local/share/composable-os-factory/bin/` and a `factory` command on the PATH that reads its rules from this
checkout. Sessions use that command, so an item's workspace needs nothing from its branch, and a
builder can't change the rules it runs under. Run it again after changing `scripts/factory/`.
`factory` with no arguments lists the commands. The commands used most:

```sh
factory queue            # what could become an item
factory add 91.2         # a ready stage step becomes an item (or: add issue 702 --kind bug)
factory next             # what to start
factory start s91-2      # its Orca workspace and contract session
factory status           # the items on the line
factory kim              # the floor's link in kim
factory kim --init       # make the factory in kim and its GitHub webhook (once)
factory watch --merge --feed   # the heartbeat (the launchd agent runs this)
factory reconcile        # catch up with GitHub (the heartbeat runs it)
factory merge s91-2      # only when the verdict and green CI are for the latest commit
factory measures
```

The state file is `~/.local/share/composable-os-factory/state.json`, next to the walkthroughs, the gates' files and the last snapshot sent to kim (`kim/`; `$FACTORY_SHARED` moves them). The hidden scenarios, private briefs and scenario runs are in `~/.composable-os-factory/` (`$FACTORY_HOME`), closed to every session but the contract.

## Sessions in kim

The owner can open any factory session in kim, watch it live, approve what it asks to do and
reply when it stops, while Orca still runs it as a chat. Orca starts each chat as
`claude --input-format stream-json …`. `factory install` writes a stand-in `claude`
(`scripts/factory/session.mjs`) to `~/.local/share/composable-os-factory/shim`; with that folder
first on the PATH Orca reads (`export PATH="$HOME/.local/share/composable-os-factory/shim:$PATH"`
last in `~/.zshrc`, then restart Orca), every `claude` Orca starts goes through it.

- **Anything that isn't a factory chat** (a terminal, `claude -p`, a chat outside an item's
  workspace) is handed straight to the real `claude`, the next one on the PATH, by the shell
  script, without starting Node.
- **A factory chat** runs through `kim factory relay` (kim's `docs/factory.md`). It passes the
  stream through untouched both ways and connects the session to kim:
  - **Always, as small events:** the session started or resumed, an approval needed (and who
    settled it), a turn stopped, the session ended.
  - **At every stop:** a snapshot of the conversation, to kim's file storage, not its Durable
    Object.
  - **Only while the owner has the session open:** the live stream.
  - **From kim:** the owner's approvals, denials and replies go into Claude's input.
- **Secrets stay out.** The contract's and the verifier's sessions read the hidden scenarios, and
  a private item's brief is in all of its sessions' prompts. Those sessions send events with no
  content (a tool's name and description, not its input), and no snapshot or live stream.
- **A restart is the same session** (Orca resumes it with the same id): kim marks it resumed, and
  an approval still pending from before is expired. A relaunched station is a new session under
  the same item.
- **kim never holds a session up.** If kim is slow or down, the stream between Orca and Claude
  goes on. If the relay can't start, the stand-in runs the real `claude`.

## Where the owner sees it

Orca runs the sessions; Keep it moving (kim) is where the owner sees the floor and answers its
gates, in kim's Factories (the contract is the interviewer repo's `docs/factory.md`). Requests and
retros are still kim interviews. The engine (this script) stays the single source of truth:

- **After every change** it pushes its whole state to the factory in kim (`kim factory push`,
  from `scripts/factory/kim.mjs`): the stations, the line, the measures, every item with its
  history, every unfinished stage with its steps (built, building, pulled forward or not built)
  in the working order, and the gates. A push that fails never stops the line; it is logged.
- **Each item's time and tokens** go with it: when it started (its first event), when it reached
  done or dropped, and the tokens its sessions used (`tokens.mjs`: the transcripts of every
  session run in its workspace, each counted once; input, cache writes and output, not cache
  reads, which re-read the same context every turn).
- **Gates** are the factory's own: a walkthrough gate (the recording in parts, at desktop and
  phone width, with its scenes and their checks) and a mockup gate (the designer's options in
  rounds, with the critic's scores and pick, `roles/designer.md`), and a decision gate for any
  other item held for the owner (why it is held, what held it, and its choices, from
  `machine.mjs`'s `decisionOptions`). A push replaces everything in kim, so the engine keeps its
  gates in its state.
- **The owner's inputs come back as events** (`kim factory wait`, in `factory watch`): a decision
  on a gate becomes the item's event (a walkthrough approved, or sent back with the owner's
  comments as Markdown with each one's time, part and width; a mockup picked, or another round
  asked; a decision's choice, with the owner's note), the stage order becomes the ranking, and a stop or run becomes the line's state.

Hidden scenarios and private briefs never go to kim.
