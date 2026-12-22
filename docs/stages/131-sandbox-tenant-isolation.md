# Stage 131: One sandbox function per fleet, in tenant isolation mode

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/architecture.md`](../architecture.md),
[`CONTEXT.md`](../../CONTEXT.md), issue #920, ADRs
[1310](../adr/1310-one-target-aws.md) (decisions 18 and 19) and
[1315](../adr/1315-pack-and-extension-code-in-lambda-as-built.md), stage
[69](69-lambda-sandbox.md) (decision 13) and stage [70](70-deploy-to-aws.md) (step 5, the client
commands), [the spike's record](../research/lambda-sandbox-spike.md),
[the plan checked](../research/lambda-tenant-isolation-check.md) and
[`docs/deploying-to-aws.md`](../deploying-to-aws.md); `apps/sandbox/src/host/lambda.ts`,
`function-sandbox.ts`, `apps/sandbox/src/function/entry.ts`, `apps/app/src/node/host.ts`,
`settings.ts`, `boundary.ts`, `packages/release/src/deployment-contract.ts`,
`packages/release/src/aws/engine.ts`, `fleet-ops.ts` and `lambda.ts`.

Status: **proposed (2026-12-22), not agreed.** Written from issue #920 and the check of its plan.
The owner has not been interviewed. Nothing here is built until the questions at the end are
answered and this line says "spec agreed".

## Goal

Each fleet has one sandbox function, made in Lambda's tenant isolation mode, and every run names
its client as the tenant. Lambda then keeps each warm environment to one client, as a function per
client does today. A deploy updates one function however many clients the fleet has, and adding or
removing a client touches no function. The security statement of ADR 1315 is unchanged but for one
sentence: what keeps two clients apart is the tenant id on the invocation, not the function's name.

## What exists today (from the code)

- **A function per client.** `<functionPrefix>-<client>`, made by `cos client add`
  (`placeClientSandbox`), deleted with its log group by `cos client remove`
  (`removeClientSandbox`), given the release's package and published one at a time by
  `cos fleet upgrade` (`placeSandbox`).
- **The host picks the function by the client.** `keepLoaderApart` sends every run through
  `forClient(client)`; `startSandbox` makes a Lambda invoker for `<functionPrefix>-<client>` at
  the version `COS_SANDBOX_VERSIONS` names for that client. No version, no run.
- **The function does not know its client.** The entry takes a key (`client:<id>:…` on a fleet),
  a door and a token. It checks none of them against anything about itself.
- **Every run is a new process** inside the function (ADR 1315 decision 4).
- **The deployment contract** (contract 3) names `sandbox.functionPrefix`. The release record
  keeps `sandbox` as a map of client to version, and a rollback restarts the release before with
  its own map.
- **`cos fleet check`** proves the network rules and the host role's permissions from inside one
  client's function, then runs the conformance suite through it.
- **The account was refused the mode** in ap-southeast-2 on 2026-12-15. No AWS Support case was
  opened.

## Decided by the owner

Nothing yet for this stage. From stage 69 and ADR 1310, and not reopened here:

1. A warm sandbox serves one client only (ADR 1310 decision 18).
2. The accepted wait: 100 ms more on a warm tool call, 1.5 s cold, 5 s for an automation's first
   step, with no provisioned concurrency (decision 19).
3. The host never makes, changes or deletes a function. The OpenTofu module in the private
   repository makes it; `cos` gives it code and publishes versions.
4. One function per client was chosen on 2026-12-15 because it needed no support case and the
   number of clients was modest (stage 69 decision 13).

## The design in one page

- **One function per fleet,** `sandbox.functionName` in the contract, made by the module with
  `TenancyConfig: { TenantIsolationMode: PER_TENANT }`. The mode can only be set when a function
  is made, so this is a new function beside the clients' functions, not a change to them.
- **The tenant id is the client id.** The host's invoker sends `X-Amz-Tenant-Id: <client>` on
  every invocation. Not the sandbox key: Lambda allows 2,500 tenant environments, running or
  idle, for each 1,000 of the function's concurrency, and a key per extension version would use
  them up.
- **The process per run stays.** A client's warm environment serves every user of that client, as
  it does today.
- **The function checks the tenant it was given.** The handler reads the tenant id from Lambda's
  context and refuses a run whose key is not under `client:<tenant>:`, and throwaway code whose
  invocation names another client. This catches a mistake in the host. It is not the boundary:
  the boundary is still the microVM, the network rules and Lambda's routing by tenant.
- **One version per fleet.** `COS_SANDBOX_VERSIONS` and the record's map become one version. A
  fleet's settings say which way it runs, so one release can serve a fleet on either.
- **The move, per fleet:** the module makes the fleet function and writes the new contract
  number; `cos fleet upgrade` publishes it and starts the host on it; `cos fleet check` proves
  it; the clients' functions stay until the release before can no longer be rolled back to, then
  `cos fleet upgrade` (or a named command) deletes them and their log groups.
- **The checks function is not part of this stage.** It keeps one run per environment by exiting
  after each invocation.

## The model

| | A function per client (today) | One function, tenant isolation |
| --- | --- | --- |
| What keeps clients apart | The function's name | The tenant id on the invocation |
| A deploy | Updates every client's function | Updates one |
| A new client | A function and a log group | Nothing |
| Logs | A group per client, deleted with it | One group; a removed client's lines last until retention ends |
| Provisioned concurrency | Possible per client | Not supported |
| Price | Lambda's usual | The usual, and a charge for each tenant environment made |
| Needs from AWS | Nothing | The mode enabled for the account in Sydney |

## Out of scope

- The checks function.
- The door, the tokens, the process per run and the network rules: unchanged.
- Updating several clients' functions at once in `cos fleet upgrade`. It is a smaller answer to
  slow deploys and can be built without this stage.
- Any change to what pack code may do.

## Acceptance criteria

1. With the fleet on the new contract, every invocation carries the run's client as the tenant
   id, and a run with no client is refused before any invocation (a test reads every request the
   fake Lambda received).
2. The function refuses a keyed run whose key is not under its tenant's prefix, and says which
   two clients disagreed in its own log, never in the answer.
3. On AWS, 1,000 runs over four tenants: no environment serves two tenants, and a marker one
   tenant leaves in module scope or `/tmp` of the function's own process is never seen by
   another. An invocation with no tenant id is refused by Lambda.
4. `cos fleet check` proves criterion 3's two promises in short form on every run, beside the
   network and permission checks it has.
5. The spike's measures are taken again on the fleet function and meet ADR 1310 decision 19:
   100 ms warm, 1.5 s cold, 5 s for an automation's first step, each at the 95th percentile.
6. `cos client add` and `cos client remove` make and delete no function and no log group on a
   fleet on the new contract, and say so. On a fleet on the old contract they behave as today.
7. `cos fleet upgrade` on the new contract updates and publishes one function. Its time does not
   grow with the number of clients (measured with 4 and with 40 test clients).
8. `cos fleet rollback` to a release from before the move restarts it on the clients' functions,
   which are still there. They are deleted only by a later step that names them.
9. The host role may invoke the fleet function and the checks function and nothing else, and
   `cos fleet check` proves the other fleet's function is refused.
10. What a fleet pays for new tenant environments in a week is counted from the run history's
    `cold` and recorded beside the week's bill before live is moved.
11. ADR 1315 has a dated note, a new ADR records the move as built, and `docs/architecture.md`,
    `docs/deploying-to-aws.md` and `CONTEXT.md` say what is true.

## Dependencies

AWS Support enabling tenant isolation mode for the account in ap-southeast-2. Stage 70 (the
deploy engine and the client commands, built). Stage 97 (live on AWS): this stage does not move
live until live has run on a function per client.

## Migrations and numbers

No database migration. Deployment contract 4. ADR 1510 for the move as built (the block
1510 to 1519 was set aside for this work on 2026-12-22).

## Suggested build order

1. **The spike, rerun as stage 69 wrote it:** a function per fleet in the mode, in the sandbox
   VPC, the client as the tenant id. It answers what is still not verified (the mode in a VPC
   with no route out, what it adds to a cold start, how long an idle tenant environment is kept)
   and takes criterion 5's measures. If it fails, stop and return to the owner.
2. **The host and the function:** the tenant id on the invocation, the settings for one function
   and one version, the function's check of its tenant. Criteria 1 and 2, offline against the
   fake Lambda.
3. **Contract 4 and the deploy:** `sandbox.functionName` and the mode in the contract, `cos fleet
   upgrade` on one function, the client commands, rollback across the move. Criteria 6 to 8.
4. **The boundary check:** the two new lines, and the host role's. Criteria 3, 4 and 9, on
   staging.
5. **The move of each fleet,** staging first, with the week's count of cold starts. Criterion 10.
   Then the clients' functions deleted.
6. **Docs and the ADR.** Criterion 11.

## Decided by this spec, open to override

- **The tenant id is the client id.**
- **The function refuses a run for a client that is not its tenant.**
- **Both ways live in one release** while fleets move, chosen by the contract's number.
- **The clients' functions outlive the move** until a rollback can no longer need them.
- **A removed client's log lines are left to retention,** 30 days, since they hold a key and
  numbers and no content.

## Questions for the owner

1. **When is it worth it?** The issue says "as clients grow". A number of clients, or a deploy
   time, at which to open the AWS Support case would make this a plan with a trigger.
2. **Open the support case now?** It costs nothing and removes the one thing outside our hands.
   The spike can then run whenever the trigger is met.
3. **Is giving up provisioned concurrency for good acceptable?** It was stage 69's first fallback
   if the pass mark were ever missed.
4. **Is the extra charge per new environment acceptable,** once criterion 10's count is known?
5. **Update several clients' functions at once in a deploy first?** It answers the deploy's time
   with no change to isolation and may put this stage off for a long while.

## Status

Proposed (2026-12-22), not agreed. No step may be built until the spec is agreed.

- **Step 1** — not built — needs: an owner decision, AWS enabling tenant isolation mode for the account — The spike, rerun

- **Step 2** — not built — needs: step 1 — The host and the function

- **Step 3** — not built — needs: step 2 — Contract 4 and the deploy

- **Step 4** — not built — needs: step 3 — The boundary check

- **Step 5** — not built — needs: step 4, stage 97 — The move of each fleet

- **Step 6** — not built — needs: step 5 — Docs and the ADR
