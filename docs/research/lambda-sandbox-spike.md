# Pack code in Lambda: the spike (stage 69 step 1)

[Stage 69](../stages/69-lambda-sandbox.md) step 1 measures cold and warm latency, tenant isolation,
the network checks and the checks function's start in the owner's account. The spike's code and
configuration are on the local branch `aws/COS-100-spike`, not merged.

## The first attempt (2026-12-15): tenant isolation is refused

The account's concurrency limit was raised to 1000, and the spike's configuration applied in
ap-southeast-2. Every function created with tenant isolation mode (`tenancy_config`,
`PER_TENANT`) was refused:

> InvalidParameterValueException: Tenancy configuration is not supported for this account in the
> ap-southeast-2 Region.

A bare function (no VPC, no other setting) created with the same setting was refused the same way,
so this is the account, not the spike's configuration. AWS's documentation lists Sydney among the
regions that have tenant isolation (every commercial region except New Zealand). The
organisation's policy allows only ap-southeast-2, so no other region could be tried.

Nothing was measured: the spike's core question is tenant isolation, and its other checks run on
the same functions. The partial resources were destroyed.

## What decides the next step

- If AWS enables tenant isolation for the account (a support case), the spike runs as written.
- If not, the spec's design needs another isolation boundary, for example a function per client
  or the shared function with the isolation checks inside it. That is a change to the spec, for the
  owner to agree before any build.

## Decided (2026-12-15)

The owner chose the simple path: one sandbox function per client, the function being the
isolation key, created and removed by stage 70's client commands. No AWS Support case. Issue #920
records moving to tenant isolation mode once the number of clients makes a function each costly
to run (deploy fan-out, per-client settings, account limits). The spike reruns with one function
per test client in place of `tenancy_config`.
