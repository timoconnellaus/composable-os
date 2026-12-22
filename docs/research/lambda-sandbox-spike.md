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

## The run with a function per client (2026-12-15)

Three runs in the owner's account, on a throwaway configuration outside this repository (a
t4g.small box, the sandbox VPC with no route out, a function per test client, a recycler role that
retires warm environments before each cold batch). The first two found faults in the harness: the
host's STS client found no credentials, and the checks' vitest wrote `node_modules/.vite-temp` on
a read-only file system. The third ran clean: 200 samples a measure, 8 at once, arm64 with 1024 MB
unless named.

| Measure | median | p95 |
| --- | --- | --- |
| Tool call, one `ops` call, warm | 19 ms | 24 ms |
| Tool call, cold (init p95 245 ms) | 711 ms | 768 ms |
| Tool call, cold, arm64 2048 MB / 512 MB / x86 1024 MB | 544 / 1055 / 693 ms | 595 / 1148 / 737 ms |
| Automation, commit to first step finished, warm / cold | 18 / 639 ms | 24 / 755 ms |
| Code Mode, five `ops` calls, warm / cold | 25 / 416 ms | 32 / 449 ms |
| Manifest evaluation of new source, warm / cold | 20 / 759 ms | 24 / 803 ms |
| Type checker, warm (peak 599 MB) | 1600 ms | 2598 ms |
| Type checker, cold (peak 408 MB) | 6540 ms | 6849 ms |
| All 18 packs installed on a fresh client | 1139 ms | 1243 ms |
| 20 tool calls at once, no warm environment (whole) | 772 ms | 943 ms |
| 20 tool calls at once, second burst (each) | 30 ms | 35 ms |
| Checks function, a whole check run of a pack (peak 321 MB) | 1438 ms | 2381 ms |
| Checks function, invocation to its first request at the door | 12 ms | 16 ms |

**Against decision 7: pass.** A warm tool call adds 24 ms at p95 (limit 100 ms), a cold one 768 ms
(limit 1.5 s), and a record-change automation's first step finishes in 755 ms cold (limit 5 s).

**Isolation.** 1,100 runs over two and then four client functions: no run on another client's
function, no environment serving two clients, no marker of another client seen. Within one
client's function a warm environment shows the previous run's module scope and `/tmp` (expected;
stage 69 runs each in a new process), and the previous run's token was refused at the door all 38
times it was tried. An idle environment was cold again after 1 minute every time (up to 60).
Stopping an invocation: the host stops waiting, the run goes on in its environment, and the next
call is cold.

**Criterion 3, from inside the sandbox function and the checks function:** a public address, a
public name, AWS endpoints by name and with the role, `fetch` narrowed and not, the box's public
and private listeners, Postgres and the other fleet's door all failed; the own door refused no
token (401), an ended run's token (403) and another run's id (403), and answered the run's own
token. **Criterion 10:** the box's role was refused invoking the other fleet's function and
getting, changing or creating a function.

**The type checker** is over the spec's 3 s mark cold (6.8 s at p95), which would move it into a
worker thread of the host's worker process. It stays in the function: it peaks at 400 to 600 MB,
and the box has about 400 MB left with two fleets idle (stage 70 step 1), so on the box it would
risk the fleets themselves. Warm it is 2.6 s at p95, and a cold start falls on the builder's
check of new code, where a person waits on a whole build anyway.
