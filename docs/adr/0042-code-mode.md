# ADR 0042: Code Mode

Status: accepted, 2026-11-04 (stage 3b build). Refines ADR 0025's Code Mode bullet.

## Context
MCP tools are one call at a time. Some work is a loop or a join ("tag everyone at Acme who came to
the offsite", "which organisations have no activity this quarter"), and a model does it better as a
short program than as dozens of tool calls. ADR 0025 decided a single `code` tool whose scripts run
as the connected user's `mcp` actor, under the same gate and simulation. The build had to decide
how the script reaches operations, as whom, and within what limits.

## Decision
- **Operation and tool.** `code.run` is an operation (actors `mcp` and `assistant`, permission
  `records:read`, `bookkeeping` so the call itself is never queued, input redacted in the audit
  log). It is the curated MCP tool `code` (new `mcp.toolName`). Its description is written for the
  model, with a complete example and the advice to use one `*Many` operation for many records.
- **Where it runs.** The app calls `ExtensionHost.runCode` on ros-runner. The workspace DO
  transpiles the script (TypeScript allowed, sucrase), allows only `import … from "codemode:crm"`
  (rewritten to a wrapper whose `crm.call` returns values and throws errors with `code` and
  `details`), writes it under `/code/<uuid>/`, and runs an entry module in a Dynamic Worker with
  `globalOutbound: null`, read-only filesystem access and the same `codemode:crm` host module
  extensions use. The entry captures `console.*` and returns the default export (awaited, called
  when it is a function) as JSON.
- **As whom.** The DO's current-run context carries the caller (actor, user, origin with the MCP
  session, granted scopes, reason) instead of an extension. `codemode:crm` then invokes the
  pipeline exactly as `callForMcp` would: role ∩ scopes, the gate, simulation overlay for the
  session's reads, and a `review` decision queues a pending action in the caller's change set with
  the script's reason. A queued call returns its `pending_approval` result rather than throwing,
  and the run's result lists every pending action. Scripts cannot call `extension.*`, `x.*` (the
  runtime is busy running the script) or `code.run`.
- **Limits.** 30 s, 100 operation calls, 200 log lines (2,000 characters each) and a 256 KB result
  (larger results are replaced by a preview and a note). Runs are serialised with extension runs in
  the one workspace DO.
- **Audit.** The `code.run` call is audited (summary: ok, operations, pending); every operation the
  script calls is audited on its own as actor `mcp`, as if called as a tool.

## Consequences
- AC8 holds by construction: a script tagging 30 people through `person.updateMany` is one
  bulk-write pending action in the caller's change set, and the script's later `person.get` sees
  the tags (tested in `apps/runner/test/code-mode.test.ts`).
- A script looping over single updates gets the same per-call decisions as tool calls, so the
  description steers models to `*Many` operations.
- Code Mode shares the extension DO's serial queue; a long script delays extension tools. Sharding
  executions (ADR 0040) fixes both.

## Amendment, 2026-11-04 (runtime rework, [ADR 0043](0043-extension-executor-and-stable-loader-ids.md))
- **Where it runs.** Scripts run in ros-runner's stateless entrypoint, not the workspace DO. Each
  runs in a throwaway Dynamic Worker (`LOADER.load()`: the code is new every time). The source is
  passed straight to the worker, so nothing is written under `/code/<uuid>/`. `codemode:crm` is
  the per-run host `RpcTarget`.
- **Permission.** `code.run` needs `records:write`, not `records:read`: a script can change records.
- **Limits.**
  - One script per user at a time, held by a `CodeModeGate` DO per user. A second concurrent run
    fails with `rate_limited`.
  - A per-user rate limit through the `CODE_MODE_RATE_LIMIT` Workers Rate Limiting binding in
    ros-app (10 a minute by default; see docs/deploying.md).
  - Scripts no longer share a queue with extension runs.

## Amended 2026-12-15 (stage 69 step 9, [ADR 1315](1315-pack-and-extension-code-in-lambda-as-built.md))
- **Where it runs.** In the client's own Lambda function, as throwaway code: the host builds the
  script as before, the function writes it into a directory of its own, runs it in a new process
  and deletes it after. `codemode:ops` is answered by the per-run host over the door of the host
  process that invoked the function, with a token for that run alone.
- **One script per user at a time** is a lease row in the client's schema
  (`packages/core/src/code-mode-lease.ts`), expiring on its own after the script's timeout and a
  margin; `CodeModeGate` is deleted. A second script while one runs answers `concurrency_limit`.
- **The rate limit per user** is counted in the web process (stage 68 step 9), with the same
  numbers; `CODE_MODE_RATE_LIMIT` is now that count, not a Workers Rate Limiting binding.
- **The limits** (30 s, 100 calls, 200 `console` lines, a 256 KB result) are unchanged.
