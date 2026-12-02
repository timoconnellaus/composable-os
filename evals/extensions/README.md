# Extensions authoring eval

Stage 3 acceptance criterion 9 ([docs/stages/03-extensions.md](../../docs/stages/03-extensions.md)),
run again through the builder by stage 87 step 3
([docs/stages/87-the-builder.md](../../docs/stages/87-the-builder.md), ADR 1090): each of 10
natural-language prompts goes to a running deployment's **builder** as one message in Build, and
must end with an extension of the business's own recorded in the draft by `build.extension`, its
commit passing `check`. The target is at least 8 of 10. The report's failure analysis, especially
the check issues the builder hit on the way, feeds improvements to the builder's extension guide
(`BUILDER_EXTENSION_GUIDE` in `packages/core/src/build/tools.ts`) and the SDK docs
([packages/sdk/README.md](../../packages/sdk/README.md)).

Since stage 87 step 10, extension authoring is not exposed over MCP or offered to the Assistant:
the builder is the only model that writes extensions. So this eval needs no model credentials of
its own. The model is the deployment's `build` role (Settings → AI, or the fleet's
`AI_MODEL_ROLES`), and the report names it from `--model-label`.

**No report from the builder has been committed yet.** The harness is unit-tested against scripted
builder turns and a fake grader, and the smoke run checks the plumbing against the scripted
builder. The first real run should commit its report to `reports/`.

## Running the real eval

1. Start the deployment with a real `build` model: `pnpm dev` with `AI_FAKE_MODEL` unset and the
   AI role set in Settings → AI, or any deployed host.
2. The eval user must be an **admin**: Build answers admins only, and the grader's
   `extension_check` needs `extensions:manage` (MCP's `admin` scope). On a fresh database the first
   user to sign up is the admin; otherwise pass an admin's credentials.
3. Run:

   ```sh
   node evals/extensions/runner.ts --base-url http://localhost:5173 --model-label "<the build role's model>"
   # or: pnpm --filter @composable-os/evals-extensions eval -- --base-url … --model-label …
   ```

   Options: `--only id,id` (all of them must pass), `--model-label` (or `EVAL_BUILD_MODEL`),
   `--email` / `--password`. It exits 0 when the target is met, 1 otherwise, and 1 without a report
   when the deployment cannot be reached or the user cannot use Build.

The report goes to **`evals/extensions/reports/<timestamp>.md`** and **`.json`**. Commit both.

Each prompt's change stays in the business's draft (the builder has one draft per business, and
each message adds to it): discard the draft in Build after the run. Run it against a business
whose draft you do not need.

## What it measures

For each prompt the runner:

1. picks the extension id: the prompt's `idBase` plus the run's generated word
   (`renewal` + `varodin` → `renewalvarodin`), so runs never collide in the extension workspace.
   The message asks the builder to use that id and to put the extension in the draft once it
   passes its check;
2. sends the message to the builder (`POST /api/build/turn`, signed in) and records its turn: the
   tool calls the builder made (`extension.read`, `extension.write`, `extension.check`,
   `build.extension`, …) with their results, streamed back as Build's events;
3. grades the run. A prompt **passes** when all of these hold:
   - a `build.extension` call came back `status: "recorded"` (a `check_failed` answer does not
     count; the last recorded one for the requested id is graded, or the last one at all, with a
     note);
   - `extension_check { id, commit }` on the recorded commit, called by the grader on its own MCP
     connection after the turn, is `ok`;
   - the manifest from that check has what the prompt asked for (`expect` in `prompts.ts`, such
     as "organisation has a `date` field whose name or label mentions renewal").

The report records, per prompt, the builder's steps, its tool calls, the `extension.write` /
`check` / `build.extension` counts, the recorded change (id, commit, its words), and every check
issue the builder saw along the way (from its `extension.check` calls and from `check_failed`
builds), with stage, code, path and message. The summary tallies failures by kind (nothing
recorded, the recorded commit fails check, expectation unmet, harness error) and the check issues
by `stage/code` across all prompts.

| Prompt | Asks for | Expectations |
| --- | --- | --- |
| `renewal-date` | a renewal date on organisations | organisation `date` mentioning renewal |
| `projects` | a Projects object linked to organisations, with status, budget, spent and remaining-budget formula | object with `relation` to `organisation`, a `select`, a `currency` and a `formula` using it |
| `days-until-renewal` | a contract renewal date and a days-until-renewal formula | `date` + `formula` that uses it and `today()` |
| `task-priority` | priority on tasks: low, medium, high, urgent | task `select` mentioning priority, with those options |
| `lead-source` | lead source on people with five options | person `select` mentioning source, with those options |
| `vendors` | a Vendors object: name, website, email, phone, contract end | object with a text title field, `url`, `email`, `phone`, `date` |
| `interests` | interests on people, several allowed | person `multiSelect` mentioning interests, with the four options |
| `ticket-tool` | a Tickets object and a read-only tool counting open tickets per organisation | object with status `select` (open, closed) and `relation` to organisation; a counting tool with risk `read` and an organisation input; the `ops` module |
| `linkedin-url` | a LinkedIn URL on people | person `url` mentioning LinkedIn |
| `discount` | annual contract value, discount percent, discounted-value formula on organisations | `currency`, `percent`, and a `formula` using both |

Option and name matching is loose (case, spaces, `camelCase` or `snake_case`); the predicates
only check what the user actually asked for.

## The smoke run

```sh
node evals/extensions/smoke.ts --base-url http://localhost:5173 [--only projects] [--no-builder]
```

It checks the plumbing without a model of its own: sign-in, Build's admin check, the grader's MCP
connection, and each prompt's reference answer (`reference/<idBase>.ts`) checked by the server
(`extension_check` with the files, which writes nothing) and graded by the prompt's expectations.
Then it sends one message to the builder ("Add a record called Smoke…"), which a deployment
running the scripted builder (`AI_FAKE_MODEL=true`, as `pnpm dev` and the e2e tests do) answers by
writing an extension and recording it with `build.extension`; the harness must recognise the
recorded change and its commit must pass the grader's check. `--no-builder` skips that step on a
deployment with a real model. The recorded change stays in the draft: discard it in Build.

## Environment

| Variable | Use |
| --- | --- |
| `EVAL_BUILD_MODEL` | what the report names the model when `--model-label` is not given |
| `EVAL_ADMIN_EMAIL`, `EVAL_ADMIN_PASSWORD` | the admin eval user; fall back to `MCP_EVAL_EMAIL` / `MCP_EVAL_PASSWORD`, then `mcp-eval@example.com` |

## Layout

- `prompts.ts`: the 10 prompts, their id bases and their `expect` predicates.
- `reference/`: a known-good extension per prompt. The unit tests run each through the SDK's
  `createTestHost` (no issues) and the prompt's predicates (no failures); `smoke.ts` has the server
  check them.
- `runner.ts`, `smoke.ts`: the CLI and the plumbing check.
- `lib/harness.ts`: running and grading one prompt; `lib/manifest.ts`: manifest helpers for the
  predicates; `lib/report.ts`: the report; `lib/reference.ts`: reference sources.
- `test/`: unit tests (plain Node, no network): the prompts file, the predicates on sample
  manifests, the harness flow against scripted builder turns and a fake grader, the CLI and report.

Sign-in, OAuth, the MCP session, driving the builder (`runViaBuilder`) and the grading helpers come
from `@composable-os/evals-mcp/lib/*`.
