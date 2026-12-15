# ADR 0004: Worker topology

Status: accepted, 2026-11-04 (stage 0 architecture interview).

## Decision
- **`ros-app`**: TanStack Start UI and server functions, plus `/mcp` with its OAuth server.
- **`ros-runner`**: the extension workspace DO, Worker Loader, Workflows, and Queue consumers for record-change events.
- **Gatekeeper Workers**: one per external service, reached by `GATEKEEPER_*` service bindings (Cloudflare OS convention).

`app` → `runner` and `runner` → gatekeepers are linked by service bindings. D1 is bound to both `app` and `runner`.

## Consequences
- Untrusted extension execution, retries and cron are isolated from the user-facing Worker.
- The bundle and Deploy button must provision several Workers. Release tooling handles that (ADR 0012).

## Amended 2026-12-10 (stage 67, ADR 1101): Postgres, not D1

Neither Worker binds D1. Both `app` and `runner` bind one Hyperdrive configuration, `HYPERDRIVE`, to
the deployment's Postgres (on a fleet the operator's Worker and cos-front too), and are placed in
the database's region. The topology is unchanged.

## Amended 2026-12-15 (stage 68, ADR 1311): processes, not Workers

The host no longer runs as Workers. It is one Node image run as processes by role
([ADR 1311](1311-the-host-on-node.md)): `web` serves the app, `/mcp` and the API, `worker` runs the
schedules, the jobs and the workflow engine, and `connections` is reserved for stage 73. The runner
is code both hold and call as a function: there is no service binding between `app` and `runner`,
and nothing of the runner is deployed apart. Extension code runs through the Sandbox port (the local
sandbox in development, a Lambda function from stage 69). The gatekeepers stay Workers, reached
only through `gatekeeperFetch`, which the Node host answers "not configured" until stage 73 makes
them modules of the `connections` process. `HYPERDRIVE` is now each process's own Postgres pool.
