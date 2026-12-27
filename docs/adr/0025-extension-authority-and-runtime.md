# ADR 0025: Extension authority and runtime

Status: accepted, 2026-11-04 (stage 3 interview).

## Decision
- Runtime extension source lives in an `@cloudflare/computer` Workspace in a DO in `ros-runner`. Git provides versions, diffs and rollback. Code runs in the `worker-javascript` backend with `globalOutbound: null`.
- **Shipped extensions** run through the same runtime and permission model. There is no static fast path.
- Each extension runs as principal `extension:<id>`, with permissions declared in its manifest and approved like OAuth scopes. Calls are gated as actor `extension`, and automations as `automation`. Widening permissions is reviewable.
- **Host modules:** `codemode:crm`, `codemode:storage` (per-extension KV), `codemode:log`, `codemode:ai` (model roles). There is no HTTP module; external access is through gatekeepers (stage 6).
- After 3 consecutive failures an extension is **quarantined**: disabled, admins notified, and rollback to last-known-good offered.
- **Approvals** show the git diff, a host-computed impact summary (schema, permissions, host modules, triggers), the `check` result, and an AI-written summary labelled as such.
- **Code Mode MCP tool:** scripts run as the connected user's `mcp` actor, under the same gate and simulation.

## Note, 2026-11-04 (stage 3a build)
The principal (`core_user` kind `extension`), the `extension` actor and its gate row, the workspace
DO, host-module wiring, run history, quarantine and the `installExtension` path that stage 3b's
approve will call are described in [ADR 0040](0040-extension-runtime-build.md).

## Amendment, 2026-11-04 (stage 3b build)
- **Approvals** are built as ADR 0041 describes: `extension.propose` queues one pending action
  (`extension.apply`, risk `extension`, plus `schema` in its impact when the schema changes) with
  the diff and the host-computed impact; approving it installs the commit in one batch with the
  approval and audit row. `extension.apply` always waits for a person (`alwaysReview`), and
  approving it needs `extensions:manage`.
- **Widening permissions** is computed against the installed manifest (read, write, operations,
  modules) and shown on the proposal; it can never auto-apply.
- **The AI-written summary** uses model role `build`, Workers AI by default; with no AI configured
  the screen says none is available.
- **Code Mode** is built as ADR 0042 describes.

## Amendment, 2026-11-04 (runtime rework, [ADR 0043](0043-extension-executor-and-stable-loader-ids.md))
- **Where code runs.** Code runs in the stateless runner entrypoint (and, from stage 5, in Workflow
  steps), not in the workspace DO. Runs no longer queue behind each other org-wide. The DO keeps
  git, working copies, and the build and summary caches.
- **What is unchanged.** Every guarantee above still holds:
  - no network (`globalOutbound: null`);
  - only the declared host modules, refused by a per-run host `RpcTarget` as well as left out of
    the entry module;
  - `codemode:crm` calls are gated as `extension:<id>`;
  - deadlines, run history, the failure counter, quarantine and rollback.
- **Reuse.** A tool's Dynamic Worker is reused across runs of the same extension version (one
  stable id per extension, commit and host-module set). Run state lives only in the per-run host.
- **Code Mode** needs `records:write`. It runs one script per user at a time, and is rate limited
  per user.

## Amendment, 2026-11-21 (stage 27): what counts towards quarantine
A failed tool run counts towards the 3 consecutive failures only when it is the extension's
doing: a crash, a timeout, an output that does not match its schema, a build failure, or an
error the host does not recognise as the caller's. An operation error the tool lets escape that
is the caller's or the data's doing (`invalid_input`, `not_found`, `conflict`, `forbidden`,
`rate_limited`, and an unknown tool) does not: it says nothing about the code, and counting it
would let any caller, the public included, quarantine a pack by asking for what is not there
(`CALLER_ERRORS` in `apps/runner/src/executor/executor.ts`). A run that ends in one does not
reset the counter either. Automation runs are unchanged.

## Amended 2026-12-15 (stage 69 step 9, [ADR 1315](1315-pack-and-extension-code-in-lambda-as-built.md)): where the code runs
The authority model is unchanged: the `extension:<id>` principal, the declared host modules, no
static fast path for shipped packs, the gate, run history and quarantine. What enforces "no
network" changed. Code no longer runs under Worker Loader with `globalOutbound: null`: it runs in
the client's own Lambda function, in subnets with no route out and no name resolution, and its one
path is the door of the host process that invoked it, with a token for that run alone. Every run
is a new process, so no run sees what another left. Code Mode needs a per-user lease row in
Postgres where it needed a `CodeModeGate` Durable Object.

## Amended 2026-12-25 ([ADR 2600](2600-proved-packs-run-in-the-host-process.md)): a fast path for proved packs
"There is no static fast path" no longer holds for every pack. A shipped pack that the release
lists as proved, and that the deployment names in `COS_IN_HOST_PACKS`, runs in the host process
from the code compiled into the release. The permission model is the same for it: the principal,
the declared permissions and modules, the gate, approvals, run history and quarantine. Every other
pack, every runtime extension and Code Mode run in the sandbox as before.

## Amended 2026-12-27 (stage 167): how much source one extension may have
The build refuses an extension whose source, comments included, is over a set size
(`MAX_SOURCE_BYTES` in `packages/extension-check/src/build.ts`). It was 1,000,000 characters, and
Bookings passed that when booking an adult with a child joined it, so it is 1,500,000. The limit bounds
how much text one build reads, for every extension alike, and gives no authority: what code may
import, call or reach is decided above and has not changed. One written by a business still arrives
inside the HTTP surface's 1 MB body. The number is not meant to keep going up: a pack that comes near
it again is split, or its shared parts move to the SDK or the host.
