# Handoff

The standing rules for a fresh session, whether it coordinates (interviewing the owner, writing
and amending specs and ADRs, starting build sessions, reviewing what they produce) or builds a
step. Where the build stands is not kept here: run `pnpm stage:status`, and read each stage
spec's Status section for what each step built.

Read this, then [`../AGENTS.md`](../AGENTS.md) and [`../CONTEXT.md`](../CONTEXT.md), then
[`parallel-work.md`](parallel-work.md) if you are building alongside other sessions, then the
spec of whatever you pick up.

## What this is

Composable OS (composableos.dev) is a platform for composing software products for companies. A
trusted host owns identity, one operations registry, approvals, audit and gatekeepers. Products are
built from packs on a typed contract: a product is in `products/<id>/product.ts` (`gym`, `crm`),
what is deployed is a host in `hosts/<id>/host.ts` (ADR 1002). Ghetto Movement, a gym, is the
first client. The direction is in ADRs 0400 to 0405. Licensed FSL-1.1-ALv2 (source available, each
release becomes Apache 2.0 after two years) with a CLA.

## How the owner works

- **One stage at a time: interview → spec → build → review → PR → merge.** Interviews run ahead of
  builds so an agreed spec is always waiting.
- **Interviews use the `interviewer` skill and its `kim` CLI.** Give each question a recommended
  default and the short reason. The owner accepts most defaults in one click and pushes back in the
  interview's chat when something is overthought. Answers arrive through the skill's hooks.
- **Simple beats thorough.** The owner removed an eval harness ("test the deterministic code, fix
  the skill when it goes wrong") and a gap-logging scheme ("don't take shortcuts" was enough).
  When asked to choose, they have said "whatever is best long term": decide, say what you decided
  and why, and say it can be overridden.
- **Who builds what.** The coordinating model writes specs and ADRs, builds or reviews each
  stage's spine, and reviews everything. Opus subagents build the rest. Each spec's "Suggested
  build order" ends by naming its spine.
- **Ask before committing, pushing or opening a PR,** unless the request itself can only be met by
  one (a CI change). The owner answers quickly. The coordinator merges a reviewed PR once its
  checks are green.
- **Never handle credentials.** When a token is needed, the owner creates it and pipes it from
  the clipboard into `gh secret set` themselves.
- **Report plainly.** Say what you checked yourself, what you are taking from a build's report, and
  what you did not check. Builds report in a confident register whether or not they are right.

## Tracking

- **Stages** are tracked by `pnpm stage:status` and each spec's Status section, not by issues or
  the roadmap.
- **GitHub issues** are for features left out for later and for follow-ups.

## How a build session is run

- Start it in its own worktree of this repository, with a brief that names the spec, the binding
  "Decided at the interview" table, the spine it must do itself, where it must stop, and the
  other sessions working at the same time.
- Tell it not to push or open a PR until the owner says, and to stop for review after the spine.
- When it reports, read the diff and the tests it names before repeating anything it says. Ask for
  a proof that does not depend on its word: stage 22 ran an isolation test that fails when the
  filter is removed; stage 25 hashed stage history before and after.
- A review can change the design. Stage 22's review added the rule that a customer's call gets no
  raw database and no write queue, which made a list of unmoved reads harmless by construction.
- Use Node 24 (`.nvmrc`).

## Git

- **PRs are squash-merged. Never force-push.** Never bypass CI (`--admin`). Bring `main` into a
  branch by merging it, and resolve conflicts by keeping both sides.
- Parallel builds use **disjoint migration and ADR number ranges** ([`parallel-work.md`](parallel-work.md)).
  `CORE_SCHEMA_VERSION` (generated from the migration files, never edited) equals the highest
  migration, and the database's schema version is the highest migration applied, so out-of-order
  ranges are safe (ADR 0002 amendment).

## Standing rules

- **The CRM's scope is standard CRM features.** Tried-and-tested features mainstream CRMs ship; AI
  as a convenience on top; no invented metrics or scores.
- **No Claude or Anthropic as a default AI provider.** Every model role defaults to Workers AI behind
  AI Gateway (ADRs 0009, 0180, 0203). The assistant is never called "Claude".
- **Code asks for a model role, never a model id.** Typed judgements of meaning go through the Judge
  seam and Jev (ADR 0230, `docs/jev.md`): place Jev yourself by its placement rule.
- **Cloudflare cost rules** (`docs/research/cloudflare-cost-audit.md`): `LOADER.get(stableId)` for code
  that runs more than once; no per-request D1 writes on hot paths; index every query; `rows_read`
  budget tests.
- **Keys are never stored in D1.** Worker secrets, or AI Gateway BYOK (self-hosted), or tenant Worker
  secrets set by the control plane (hosted, `hosts/crm/apps/control`).
- Integrations go only through gatekeepers. The gatekeepers listed in `UPSTREAMS.md` are vendored:
  edit them deliberately and note local changes there.
- Marketing and docs copy: calm, plain, no em dashes (https://github.com/conorbronsdon/avoid-ai-writing).

## Decided conventions

- **A pack tool runs as the customer who called it.** The host always decides rows; a tool
  declares any extra fields it may set (ADR 0414).
- **An admin's "send writes to review" floor does not apply to customers,** who are never queued.
  A floor that denies still denies.
- **`stages` and `states` share one engine and one history table,** `core_transition_history`
  (ADR 0425). Stage moves are for staff and the platform only.
- **Three names from stage 20:** the `cos` command, the `COS_` variable prefix, release files named
  `composable-os-<product>-X.Y.Z`.

## Evals

Credentials live in the main checkout's gitignored `.env.evals` (DeepSeek and `TYPESAFE_API_KEY`), or
`$EVAL_ENV_FILE`; every eval runner loads it from any worktree. Keep the machine awake during a run (plugged in, lid open). Extension and automation
proposals need a human approver at `/approvals` during the run.

## Local dev

- `pnpm dev` serves http://localhost:5173; `pnpm db:seed` loads sample data.
- Use your own port for any extra dev server. Never kill processes you didn't start.
- Run only the Playwright specs for the area you changed (CONTRIBUTING.md, End-to-end tests); the
  full suite runs in CI.
