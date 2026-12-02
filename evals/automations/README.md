# Automations eval

Stage 5 acceptance criterion 9 ([docs/stages/05-automations.md](../../docs/stages/05-automations.md)),
run again through the builder by stage 87 step 3
([docs/stages/87-the-builder.md](../../docs/stages/87-the-builder.md), ADR 1090): a running
deployment's **builder** turns 10 "automate this…" messages into extensions with an automation,
each recorded in the draft by `build.extension`. Each must pass `check`, its test-mode output must
be correct, its host summary must state the intent, and the automation must do exactly what was
asked, graded by Jev (stage 11). The target is at least 8 of 10.

Since stage 87 step 10, extension authoring is not exposed over MCP or offered to the Assistant:
the builder is the only model that writes extensions. Its model is the deployment's `build` role
(Settings → AI, or the fleet's `AI_MODEL_ROLES`), so the eval needs no model credentials of its
own; the report names the model from `--model-label`. The eval reuses `evals/mcp`'s sign-in, OAuth
flow and MCP session (for the grader) and `runViaBuilder` (for the builder's turns).

**The intent grader is Jev** (stage 11, `lib/intent.ts`): it asks the product's own
`authoring.intent` questions (an unrequested condition, the wrong recipients, an unrequested
assignment, something missing, the wrong trigger) about the installed automation's declarations
against the case's request, with the thresholds calibrated in `evals/judge`. It needs
`TYPESAFE_API_KEY` (from `.env.evals`); its calls go through the judge's recorder
(`JUDGE_RECORDING`, default `auto`) into `evals/judge/recordings/eval.automations.json`. A case
Jev cannot answer is "could not be checked" and fails; it is never a pass. The report shows the
product's own check beside the grader's (the `intent/…` warnings of the grader's `extension_check`
of the recorded commit, given the case's request), since one question can miss the same fault
twice. `--grader llm` keeps the earlier LLM summary judge instead: the only model this process
calls itself, so it needs the model credentials of `evals/mcp`
([evals/mcp/README.md](../mcp/README.md#the-model)) and `--judge-model` (or `EVAL_JUDGE_MODEL`).

See [REPORT.md](REPORT.md) for the earlier real runs, made over MCP. **No run through the builder
has been committed yet.** The harness and graders are unit-tested with a stand-in builder and an
in-memory deployment (`test/`).

## How a run goes

Publishing the builder's draft is a person's (ADR 1090): the builder records changes, and an admin
publishes them in Build. So the runner works in three phases, and one person publishes everything
in one sitting:

1. **Seed.** The grader creates each case's test record (a deal owned by the eval user in a won,
   lost or open stage, a person, an organisation). This happens before any automation exists, so
   the eval's own automations never fire on them. Deals go in the New business pipeline (else the
   first pipeline) and its first stage of the case's type. Any field that stage requires (its
   stage rules) and the case left empty is filled in: an organisation (`Eval Deals Ltd <word>`,
   one per run), a value, an expected close and so on. So the fixtures work on a fresh database
   and on one seeded with `pnpm db:seed`.
2. **Author.** For each case one message goes to the business's builder (`POST /api/build/turn`,
   signed in as the eval admin). The builder writes the extension (`extension.write`), checks it
   (`extension.check`) and records it in the draft (`build.extension`, which checks it again and
   installs it on the preview copy). The message names the extension id: the case's `idBase` plus
   the run's word, so runs never collide. A case passes this gate only when a `build.extension`
   came back `recorded`.
3. **Publish, then grade.** The runner prints what was recorded and pauses (`--publish-minutes`,
   default 30). **A person must be at the app during this wait**, signed in as an admin at
   `/build`: undo any change whose check failed (Publish waits until every change in the draft
   passes), then publish. Nothing publishes for you: publishing is a person's by design. A case
   not installed when the wait ends fails as `install`. So start a run only when someone can watch
   it. Then, per case, the grader:
   1. runs `extension_check` on the recorded commit (with the case's request): it must be `ok`;
   2. finds the installed automation (`automation.list { extensionId }`). Its trigger type, from
      `automation.get`, must be one that implements the request;
   3. runs `automation.test` on the seeded record (nothing is written). The report must show the
      trigger matched, exactly the expected writes by object, the expected number of
      notifications reaching the eval user (as the deal's owner, or as an admin), and the expected
      number of waits (sleep or waitForEvent steps, skipped in test mode);
   4. reads the host summary (`automation.get` → `summary.text`, generated from the declarations
      without AI). Every keyword group of the case must match it; and the intent grader (Jev) must
      find no fault in the declarations against the request (with `--grader llm`, the LLM judge
      must pass the summary by the rubric in `lib/grading.ts`);
   5. disables the automation, so nothing keeps running.

The grader calls operations as their curated MCP tool when the server lists one (e.g.
`person_create`), and otherwise through `call_operation` (`automation.*`, `record.*`,
`user.list`).

| Case | Trigger | Test record | Expected test mode |
| --- | --- | --- | --- |
| `won-thank-you` | fieldChanged stage → won | won deal | task ×1, notify owner, no wait |
| `lost-deal-admins` | fieldChanged stage → lost | lost deal | notify admins |
| `new-person-welcome` | record created (person) | person | task ×1 |
| `org-check-in` | record created (organisation) | organisation | task ×1, 1 wait |
| `close-date-reminder` | dateRelative expectedClose −7 | open deal closing in 7 days | notify owner |
| `big-deal-alert` | record created + condition value > 50,000 | deal worth 100,000 | notify admins |
| `weekly-digest` | schedule (Monday 9:00) | none | notify admins |
| `manual-renewal-task` | manual button on organisations | organisation | task ×1 |
| `rejected-change` | approvalDecided rejected | none | notify admins |
| `new-deal-kickoff` | record created (deal) | open deal | task ×2, 1 wait, notify owner |

## Running it

1. Start and seed the app (`pnpm dev`, http://localhost:5173) with the Deals extension installed,
   the approval policy on Balanced (the grader's single creates must apply immediately), and a
   real `build` model: `AI_FAKE_MODEL` unset and the AI role set in Settings → AI. Or use any
   deployed host.
2. The eval user must be an **admin**: Build answers admins only, and the grader's
   `extension_check` needs `extensions:manage`. On a fresh database the first user to sign up is
   the admin. Each case's change stays in the business's one draft until it is published, so run
   it against a business whose draft you do not need.
3. Check the plumbing without a model. `smoke.ts` signs in, checks Build's admin check and
   `automation.list`, and has the server check each case's reference answer (`lib/reference.ts`)
   with `extension_check` (which writes nothing). The builder's own plumbing is smoke-tested by
   `evals/extensions/smoke.ts`:

   ```sh
   node --experimental-transform-types evals/automations/smoke.ts --base-url http://localhost:5173 [--only weekly-digest]
   ```

4. Run (with `TYPESAFE_API_KEY` in the environment or `.env.evals`, for the Jev grader):

   ```sh
   node --experimental-transform-types evals/automations/runner.ts --base-url http://localhost:5173 --model-label "<the build role's model>"
   # or: pnpm --filter @composable-os/evals-automations eval -- --base-url … --model-label …
   ```

   Options: `--only id,id` (all of them must pass), `--publish-minutes`, `--model-label` (or
   `EVAL_BUILD_MODEL`), `--grader jev|llm` (default jev), and for `--grader llm` `--judge-model`
   (or `EVAL_JUDGE_MODEL`), `--model`, `--temperature`, `--max-tokens`, `--reasoning-effort`,
   `--thinking on|off`; `--email` / `--password` (or `EVAL_ADMIN_EMAIL` / `EVAL_ADMIN_PASSWORD`).
   It exits 1 without a report when the deployment cannot be reached or the user cannot use Build,
   and 2 when `--grader llm` has no model credentials. It exits 0 when the target is met, 1
   otherwise.

The report goes to **`evals/automations/reports/<timestamp>.md`** and **`.json`**. Commit both and
add the run to `REPORT.md`.

**Keep the machine awake for the whole run** (plugged in, lid open; `caffeinate -ims` stops idle
sleep but not a closed lid on battery). A run takes 30 to 60 minutes, mostly waiting for the
builder and for the publish. A laptop that sleeps has no network: every builder turn or judge
request made in its brief dark wakes fails, and the case fails as `error`. The 2026-11-05 05:58 run lost 5
cases this way (see REPORT.md). Failures now name the underlying cause (DNS, refused connection,
timeout) and say when the machine slept during the failed work.

## Layout

- `prompts.ts`: the 10 cases: request, intent, accepted trigger types, test record, expected
  test-mode output and summary keywords.
- `runner.ts`: the CLI. `smoke.ts`: the plumbing check without a model.
- `lib/harness.ts`: the three phases (seed, author through the builder, grade) and waiting for
  the publish.
- `lib/crm.ts`: the grader's operation calls and seeding.
- `lib/grading.ts`: the test-report grader, the keyword check and the LLM judge.
- `lib/intent.ts`: the Jev intent grader, and the product check's verdicts for the report.
- `lib/reference.ts`: a known-good extension per case, and a stand-in builder model that writes
  and records them.
- `lib/report.ts`: the Markdown and JSON report with a failure analysis by gate.
- `test/`: unit tests in plain Node, with no network. `test/fake-crm.ts` is an in-memory
  deployment following the tools' and operations' contracts.
