# The move to Lambda's tenant isolation mode: the plan checked (issue #920)

Checked on 2026-12-22 against `main` at 52f9f61 and AWS's documentation as it read that day.
Issue #920 plans a move from one sandbox function per client
([ADR 1315](../adr/1315-pack-and-extension-code-in-lambda-as-built.md) decision 1) back to one
function per fleet in Lambda's tenant isolation mode, once there are many clients. This record
says what in the plan holds, what it leaves out, and what the check fixed. The proposed build is
[stage 131](../stages/131-sandbox-tenant-isolation.md), not agreed.

Nothing here was run on AWS. The account is still refused the mode in Sydney as far as this
repository records ([the spike](lambda-sandbox-spike.md), 2026-12-15).

## What holds

- **The isolation today is what the documents say.** A deployment's host has no function of its
  own. Every run goes through `keepLoaderApart` (`packages/db/src/client-bindings.ts`) to
  `forClient(client)`, and from there to the function `<functionPrefix>-<client>` at the version
  the release published for that client (`apps/app/src/node/host.ts`). A client with no version
  is refused, not sent to another function. A run with no client is refused. Inside the function
  every run of client code is a new process.
- **The four reasons to move are real in the code.** `cos fleet upgrade` reads, updates and
  publishes each client's function one after another (`placeSandbox` in
  `packages/release/src/aws/engine.ts`), `cos client add` and `remove` make and delete a function
  and a log group, and every client has its own package copy and settings.
- **The move is a change of name, not of design.** The function's package, the door, the tokens,
  the process per run and the network rules do not depend on which function a run is sent to.

## What the plan leaves out

1. **The mode is set when a function is made and cannot be changed after.** AWS: "Tenant
   isolation is an immutable function property. It can only be enabled when creating a function."
   So the move makes a new function per fleet beside the clients' functions. Step 3 of the issue
   reads as a switch; it is a second function, a release that can send runs to either, and the
   clients' functions deleted only after the last release that names them can no longer be rolled
   back to.
2. **The tenant id must be the client, not the sandbox key.** Stage 69's first design passed the
   sandbox key (client, extension, commit, host modules, runtime) as the tenant id. AWS allows
   2,500 tenant environments, running or idle, for each 1,000 of the function's concurrency. A
   key per extension version would spend that on a few clients. With the client as the tenant id
   the count is clients in use at once, and the process per run (ADR 1315 decision 4) still keeps
   one user's run from the next. The issue says "tenant id" without saying which; the spec should.
3. **Each new environment costs extra in this mode.** AWS charges when it creates a tenant's
   environment, by memory and architecture, on top of the usual price. The spike found an idle
   environment cold again after about a minute, so a quiet client pays it on most first calls.
   The charge has to be read from the pricing page and multiplied by the cold starts a fleet
   really has before the move is chosen on cost. The run history already keeps `cold` per run
   (migration 1765), so the number can be counted.
4. **Provisioned concurrency is ruled out for good.** The issue lists "a future
   provisioned-concurrency choice" as a per-function setting that multiplies by the client count.
   In tenant isolation mode provisioned concurrency, SnapStart and function URLs are not
   supported at all. Stage 69's fallback for a failed pass mark (provisioned concurrency for the
   keys customers wait on) would be gone, and that should be decided knowingly.
5. **One log group for every client.** Today `cos client remove` deletes the client's function
   and its log group. A fleet function has one log group. The entry logs only the key, cold or
   warm, the time and the outcome, never the code's output, but the key names the client, so a
   removed client's lines stay until retention ends (30 days). `cos client remove` and the
   export's description of what is deleted must say so.
6. **A version per fleet, not per client.** `COS_SANDBOX_VERSIONS` and the release record's
   `sandbox` are a map of client to version. They become one version, the deployment contract
   gets a new number, and `cos fleet rollback` must still be able to start the release before on
   the clients' functions while they exist.
7. **Nothing in the function checks the tenant.** The host would be the only thing that ties a
   run to a client: it sends the tenant id header, and a wrong one would put a run in another
   client's environment. The function can read the tenant id Lambda gives it. It should refuse a
   run whose key does not start with that client's prefix (`client:<id>:`). This is a check
   against our own mistakes, not a boundary.
8. **`cos fleet check` has to prove the new key.** Today it proves the network and the host
   role's permissions from one client's function. The mode's own promises need a line each: an
   invocation with no tenant id is refused, and a marker one tenant leaves in an environment is
   never seen by another tenant (the spike's 1,100-run check, kept as a short one).
9. **Three things are still not verified on AWS:** that the mode works for a function in a VPC
   with no route out, what it adds to a cold start, and how long an idle tenant environment is
   kept. Stage 69's spike never measured them because the account was refused. AWS's page does
   not answer the first. They are the spike's rerun, step 2 of the issue.

## What would put the move off

The first reason in the issue is the deploy's time. `placeSandbox` updates one client's function
at a time. Updating several at once (Lambda's API allows it) would cut a deploy's time by that
factor with no change to the isolation, and is a small change next to the move. It is worth doing
first if deploy time is what hurts. It is not done on this branch: it changes the order of a
deploy's steps, and the owner has not asked for it.

## What the check fixed (branch `cloud/tenant-isolation`)

- **A prefix too long for a client's function.** The contract allowed `sandbox.functionPrefix`
  up to 40 characters, and a client id is up to 30, so `<functionPrefix>-<client>` could be 71
  characters. Lambda's limit is 64. `cos client add` would have made the client and then failed
  at its function. The contract now refuses a prefix over 33 characters.
- **A checks function under the prefix.** Nothing stopped `checks.functionName` from being
  `<functionPrefix>-checks`. "checks" is a valid client id, so that client's sandbox function
  would have had the checks function's name. The contract now refuses it. The documented names
  (`…-sandbox`, `…-checks`) never met this.
- **A client id that is a name every object has.** A client could be called `constructor`. The
  host looked its version up in a plain object and found the object's own constructor in place of
  nothing, so its runs failed with a crash in place of "no sandbox function yet". The lookup now
  reads own properties only.

No weakness that lets one client reach another was found in this check.

## Sources

- AWS Lambda Developer Guide, Tenant isolation:
  <https://docs.aws.amazon.com/lambda/latest/dg/tenant-isolation.html>
- Enabling tenant isolation:
  <https://docs.aws.amazon.com/lambda/latest/dg/tenant-isolation-configure.html>
- Invoking with tenant isolation (the `X-Amz-Tenant-Id` header):
  <https://docs.aws.amazon.com/lambda/latest/dg/tenant-isolation-invoke.html>
- `TenancyConfig` (`TenantIsolationMode: PER_TENANT`):
  <https://docs.aws.amazon.com/lambda/latest/dg/API_TenancyConfig.html>
