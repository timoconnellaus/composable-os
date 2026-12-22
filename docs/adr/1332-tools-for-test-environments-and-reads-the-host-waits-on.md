# ADR 1332: Tools for test environments only, and reads the host waits on

Renumbered 2026-12-22 from ADR 1325, and its stage from 98 to 105: the text chat line keeps ADRs 1320 to 1329 and stage 98.

Status: accepted, 2026-12-16 (stage 105 step 2, the Feedback pack). Designed in
[stage 105](../stages/105-review-on-the-real-screen.md), decisions 6, 9 and 17. Builds on
[ADR 1060](1060-a-clock-an-invocation-carries-into-a-tool-run.md) (`onTestEnvironment()`), [ADR 0436](0436-pack-roles-and-the-door-role.md)
(`ctx.caller`) and [ADR 0512](0512-one-per-person-and-tools-only-a-person-may-call.md) (`humanOnly`).

## Context

The Feedback pack keeps review comments on a running app. The owner decided that review happens on
local development and staging only (decision 6), and that an agent hears of a new comment through
an MCP tool that waits for one (decision 9), as `cos review wait` and the Stop hook do (decision
17). Three things a pack's tool could not say:

- that it must never run on a live client. `onTestEnvironment()` is the host's, and a tool in the
  sandbox cannot read it; a check in the tool would be a rule in extension code (ADR 0405);
- that it waits. A tool runs in the sandbox for at most 30 seconds (`TOOL_TIMEOUT_MS`), and a
  sandbox held open to sleep would hold an isolate for nothing;
- who at the account asked. The owner and the agent acting for him over MCP are one staff account,
  so `ctx.caller` named the same person for both, and a reply could not say it was the agent's.

## Decision

1. **`testOnly: true` on a tool.** The host refuses every call of it unless `onTestEnvironment()`
   (a staging client, or a single-client deployment marked `COS_TEST_ENVIRONMENT`, as local
   development is), before the tool runs, whoever calls: `forbidden`, rule
   `test_environment_only`. It only narrows who may call, so any extension may declare it. The test
   host refuses it with `createTestHost(ext, { testEnvironment: false })`.
2. **`waits: { until, maxSeconds, everySeconds }` on a read tool.** While the answer's `until` key
   is empty (missing, `null`, `false`, an empty list), the host runs the tool again every
   `everySeconds` (0.25 to 10) until it is not, or until `maxSeconds` (at most 60) have passed
   since the call, and answers the last run. The caller shortens the wait with the input key
   `waitSeconds`, which the tool must take (0 answers at once). Each run is an ordinary short run;
   the waiting is the host's, between runs, in the operation's handler (`extensions/tools.ts`),
   never the sandbox's. The contract refuses it on a tool that writes, an `until` that is not a key
   of the answer, and an input without `waitSeconds`. The test host waits the same way.
3. **`ctx.caller.actor`** on a staff caller: `human`, `assistant` or `mcp`, from the pipeline's
   verified actor, never the input. It is for recording who said something (an agent's reply);
   who may do what stays the host's (`humanOnly`, the declared moves). An automation's or another
   extension's call still has no caller.

## Consequences

- Feedback's tools are all `testOnly`; `x.feedback.commentWait` is a waited-on read, usable as an
  MCP tool that answers within a minute. A live client's MCP list still shows the tools (the list
  is the registry's); every call is refused.
- Polling every two seconds reads the database at most 30 times a minute per waiting caller, on a
  test environment only. A notify channel (the live room, ADR 1030) can replace the polling inside
  the host later without changing the declaration.
- `humanOnly` is now held by the test host too (`runTool(…, { actor })`), so a pack's test shows
  that an agent is refused a person's tool.

## Amended 2026-12-16 (stage 105 step 4): `cos review` is an MCP client

`cos review` and its hooks call the Feedback tools as an agent, so a reply is recorded as the
agent's and `commentDone` is refused it. A call over the HTTP surface (`/api/v1/op`) with a device
session's token is the person's own (actor `human`), and a token cannot say otherwise. So the
CLI does what any MCP client does: it registers itself with the host's OAuth provider, the person
allows it once on the consent page (scopes `read` and `write`, PKCE, a redirect to 127.0.0.1), and
it calls each tool through `/mcp`'s `call_operation` as the actor `mcp`, under the connection's
scopes, rate limits and the approval policy's `mcp` column, listed in Settings as a connected app
that can be revoked. No platform change was needed. The tokens are kept in the checkout's
`.cos/review/auth.json` (mode 0600, ignored by git), since the hooks call after every tool call
and cannot ask anyone to sign in.


## Amended 2026-12-16 (stage 105): an agent reads a comment's picture

A comment's picture is a record file attached to the comment (ADR 0834, amended the same day):
Feedback's `screenshot` field of type `file`, `readOnly`, declaring `agentReads: "testEnvironment"`.
`commentAdd` writes the reviewer's own upload to it, and the host refuses an upload that is not the
caller's or is already attached. The agent reads the picture with the core operation `file.read`
through `call_operation`, on a test environment only (the same test as `testOnly`), audited.
`cos review show` saves it as `.cos/review/pictures/<id>.jpg` (`.png` or `.webp` for those types)
and prints the path; `cos review wait` and the hooks do the same for the comments they hand over.
Where the host refuses, the comment shows the picture's address instead.
