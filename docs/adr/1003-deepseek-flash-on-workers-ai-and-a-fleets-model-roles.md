# ADR 1003: DeepSeek V4.1 Flash on Workers AI, and a fleet's model roles

Status: accepted, 2026-12-01 (the owner: "let's also get the AI assistant setup in staging - I
want to use deepseek flash on workers ai"). Amends ADRs
[0192](0192-deepseek-provider-and-model-role-presets.md) (a second DeepSeek preset),
[0351](0351-assistant-model-roles.md) (thinking on Workers AI) and
[0618](0618-the-operators-commands-for-a-host-of-many-clients.md) (AI on a fleet after its first
install), each by reference here.

## Context
The `deepseek-flash` preset (ADR 0192) runs DeepSeek V4.1 Flash on **DeepSeek's own platform**,
through AI Gateway with a DeepSeek key held as BYOK. The owner wants the same model as Cloudflare
hosts it, through the **Workers AI binding**, with no third-party key, for the staging host of
many clients.

Cloudflare's model page ([deepseek-v4.1-flash-1017](https://developers.cloudflare.com/workers-ai/models/deepseek-v4.1-flash-1017/)
and its `sync-input.json` and `sync-output.json` schemas; the
[pricing page](https://developers.cloudflare.com/workers-ai/platform/pricing/), modified
2026-11-18), read 2026-12-01:
- `@cf/deepseek-ai/deepseek-v4.1-flash-1017`, text generation; tags function calling, reasoning,
  vision, zero data retention; a 1,048,576-token context. No maximum output is stated.
- "Paid access required": the Workers Paid plan or prepaid AI Gateway credits.
- Input: `messages` (image parts as `image_url`), `tools` and `tool_choice`, `response_format`
  `text | json_object | json_schema`, `max_completion_tokens` (`max_tokens` deprecated),
  `temperature`, `reasoning_effort` `none | low | high | max` (default `high`; `medium` maps to
  `high`, `minimal` to `none`), and `chat_template_kwargs` with `enable_thinking` (default false)
  and `clear_thinking`. The page does not say how `enable_thinking` and `reasoning_effort` combine.
- Output: OpenAI-shaped; no reasoning field on the message, only
  `usage.completion_tokens_details.reasoning_tokens`. Nothing about passing reasoning back in a
  tool-call loop (DeepSeek's own API requires it with thinking on, ADR 0192).
- $0.30 per million input tokens, $0.006 cached input, $1.20 output.
- The earlier `@cf/deepseek-ai/deepseek-v4-flash-0731` is deprecated (2026-11-20).

On a host of many clients, AI was the fleet's choice at its **first install only**: `cos fleet
install` refused `--ai` on a re-run, the fleet had no way to set `AI_MODEL_ROLES`, a client cannot
set its own (`packages/db/src/registry.ts`: "per-client AI waits for usage"), and the staging fleet
was installed with AI off (its token's gateway permissions were unconfirmed).

## Decision
1. **The catalogue gains the model** as a Workers AI entry: tool use, `jsonSchema`, vision, a
   1,048,576-token context, the page's prices, and a note that it needs the Paid plan. Its
   comment says what is from the documentation and what was not probed (no account was used):
   `json_schema`, image input by data URI, thinking across tool-call turns, and whether
   `reasoning_effort: "none"` alone turns thinking off. The deprecated 0731 model is not added.
2. **Thinking reaches a Workers AI model as its `reasoning_effort`** when its catalogue entry has a
   `reasoningEffort` map (off → `none`, `low` → `low`, `medium` and `high` → `high`; `true` sends
   nothing, the model's default). The runner sends it under `providerOptions["workers-ai"]` in
   both spellings: the binding's provider reads `reasoning_effort`, and the REST path's
   OpenAI-compatible client reads `reasoningEffort` and writes `reasoning_effort` over a copied key
   of that name. Other Workers AI models still get nothing (ADR 0351). `max` is never sent.
3. **A new preset, `workers-deepseek-flash`**: `deepseek-flash`'s roles and params, on the Workers AI
   model, each falling back to its shipped Workers AI model, **except `review`**, which is left at
   its shipped model (gpt-oss 120B) so the adjudicator does not share the assistant's model
   (ADR 0031). `embed` and the speech roles are untouched. **`deepseek-flash` is not renamed**: a
   deployment that chose it keeps getting DeepSeek's platform.
4. **A fleet chooses its model roles**: `cos fleet install --model-roles <preset|file|default>`
   (first install or re-run) and `cos fleet upgrade --model-roles …` (with the new release) set the
   deployment's `AI_MODEL_ROLES`, which every client inherits, kept in the deployment state as for
   one deployment. An upgrade with nothing newer refuses `--model-roles` (it would deploy nothing)
   and names the re-run. Clients still cannot set their own.
5. **AI may be turned on for a fleet by a re-run** with `--ai on`: the Vectorize index, the AI
   binding and the gateway (as `provisionAiGateway` does for any install) are made then. It is
   never turned off that way: the index and every client's vectors would be left behind.
6. **Fleet operate** takes `model_roles` for `fleet-install` and `fleet-upgrade`: `as-installed`,
   `default` or `workers-deepseek-flash`, a fixed list of preset names that need no provider key
   (a run cannot store one), never JSON or a file; it needs `ai` not `off`. The install's dry run
   says whether AI is on and which roles are set, and whether the run turns AI on.

## Why
- The owner asked for the Workers AI binding and no key; that is a different route from
  `deepseek-flash`, so it is a different name rather than a changed one.
- Keeping `review` off the assistant's model is ADR 0031's rule; `deepseek-flash` broke it
  knowingly, and nothing here needs to.
- Without a way to turn AI on after the first install, the staging fleet would need a reinstall,
  which a host with clients cannot have.

## Consequences
- Every client's AI calls on a fleet are billed to the fleet's account, uncapped and uncounted per
  client (usage is counted per client only on a hosted deployment). Per-client choices and limits
  still wait for that count.
- A gateway made without its token sends Workers AI over the binding through the gateway, which
  logs prompts (ADR 0330); the deploying guide says to give the fleet's token both permissions or
  neither.
- The model's undocumented behaviours are checked on staging before anyone relies on them; if
  `reasoning_effort: "none"` does not turn thinking off, or tool-call turns fail with thinking on,
  the preset's params change, not the code.

## Alternatives considered
- **Rename `deepseek-flash` to say "platform".** Rejected: deployments store the name; renaming
  would need an alias and changes nothing for them.
- **Per-client `AI_MODEL_ROLES`.** Rejected for now: the registry keeps AI the fleet's until usage
  is counted per client.
- **Free JSON in the workflow's input.** Rejected: what every client runs on is a reviewed list.
