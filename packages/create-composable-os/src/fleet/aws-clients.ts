// `cos client …`, `cos fleet rollback`, `cos fleet status` and `cos fleet check` on AWS (stage 70 step 5, ADR 0618 on
// AWS): the client commands' code is unchanged (clients.ts, settings.ts); what they reach is.
//
// - **The registry** is the fleet's Postgres on the box, which `cos` cannot connect to: each
//   statement is one SSM command to the operator process serving there (`boxRegistry`), the only
//   process that writes it.
// - **The operator's actions** (`op`) go the same way (`boxOperatorActions`); a client's
//   migrations are the running release's own files on the box, named, never sent. The registry's
//   session row keeps one command at a time, as it kept the operator's Worker (session.ts).
// - **The release** is the one `/<name>/release` names, verified as a deploy verifies it (the
//   same release flags): its packs, its migrations' names and its sandbox package.
// - **Hostnames** go through CloudFront (aws-edge.ts); **sender domains** through SES: a client
//   sends from `<client>.<mail domain>` (the fleet's identity, contract 3's `mail`) from its add,
//   and from its own domain once SES has seen that domain's DKIM records (stage 71 step 5).
// - **Each client's sandbox function** is made by `add` and deleted by `remove` (stage 69
//   decision 13).
//
// What the commands cannot do here they refuse: an export downloaded to this machine
// (`export --out`) and `import`, which carry a client's files through the operator's Worker; an
// export into the fleet's bucket (`export`, and `remove`'s) works.
import { type ClientId, canonicalSenderDomain } from "@composable-os/db/registry";
import {
  addSenderDomain,
  listSenderDomains,
  removeSenderDomain,
  unverifySenderDomain,
  verifySenderDomain,
} from "@composable-os/db/registry-senders";
import { readClient } from "@composable-os/db/registry-writes";
import {
  type AwsFleetContext,
  BoxOperatorError,
  boundaryPassed,
  boxOperatorActions,
  boxRegistry,
  bytesText,
  checkFleetBoundary,
  FleetDeployError,
  type FleetState,
  fleetStatus,
  identityRecords,
  type OpenFleet,
  openFleet,
  placeClientSandbox,
  type ReleaseBundle,
  removeClientSandbox,
  rollbackFleet,
  SesClient,
} from "@composable-os/release";
import {
  CliError,
  type Deps,
  type Flags,
  productOf,
  releaseSource,
  str,
  verified,
} from "../main.ts";
import { awsContextOf } from "./aws.ts";
import { awsEdge, clientDomainTarget } from "./aws-edge.ts";
import {
  confirmFor,
  type FleetContext,
  FleetError,
  packCatalogue,
  REACHABLE_WAIT_MS,
} from "./clients.ts";
import { dohTxt, reachable } from "./hostnames.ts";
import type { Operator } from "./operator-client.ts";
import { bundlePostgresMigrations } from "./run.ts";
import { lazyOperator } from "./session.ts";

/** What an AWS client command has beside the shared context. */
export interface AwsFleet {
  context: AwsFleetContext;
  fleet: OpenFleet;
  bundle: ReleaseBundle;
  /** The fleet's mail domain (contract 3), null when it sends none, undefined on contract 2. */
  mailDomain: string | null | undefined;
}

function environmentOf(flags: Flags): "live" | "staging" {
  const env = str(flags, "env") ?? "live";
  if (env !== "live" && env !== "staging") throw new CliError("--env is live or staging");
  return env;
}

const NOT_HERE = (what: string) =>
  `${what} is not offered on AWS yet: a client's files would go through this machine, and on AWS they stay in the fleet's bucket (stage 70 step 5)`;

/** The operator's actions over SSM, for the shared client commands. */
function boxOperator(fleet: OpenFleet, migrations: readonly string[]): Operator {
  const actions = boxOperatorActions(fleet.operator, migrations);
  return {
    op: (action, body) => actions.op(action, body),
    putFile: async () => {
      throw new FleetError(NOT_HERE("cos client import"));
    },
    getExport: async () => {
      throw new FleetError(NOT_HERE("An export downloaded to this machine (export --out)"));
    },
  };
}

/** Runs `body` with the fleet on AWS as the client commands reach it. */
export async function withAwsContext(
  command: string,
  flags: Flags,
  deps: Deps,
  body: (ctx: FleetContext, aws: AwsFleet) => Promise<number>,
): Promise<number> {
  const environment = environmentOf(flags);
  const product = productOf(flags, deps);
  const name = `${product.id}-${environment}`;
  const context = awsContextOf(flags, deps);
  let fleet: OpenFleet;
  try {
    fleet = await openFleet(context, name);
  } catch (error) {
    if (error instanceof FleetDeployError) throw new CliError(error.message);
    throw error;
  }
  // The release the box runs, from the same place a deploy takes it (its flags), verified.
  const { bundle } = await verified(
    releaseSource(flags, deps, product),
    fleet.record.version,
    deps,
  );
  if (bundle.manifest.version !== fleet.record.version) {
    throw new CliError(
      `${name} runs ${fleet.record.version}, and the release found is ${bundle.manifest.version}`,
    );
  }
  const migrations = bundlePostgresMigrations(bundle);
  const registry = boxRegistry(fleet.operator);
  const operator = lazyOperator(
    registry,
    async () => ({
      ...boxOperator(
        fleet,
        migrations.map((m) => m.name),
      ),
      close: async () => {},
    }),
    { command, ...(flags["take-over"] ? { takeOver: true } : {}) },
  );
  const state: FleetState = {
    environment,
    callbackHostname: fleet.settings.callbackHostname,
    domain: fleet.settings.domain,
    secretsPublicKey: fleet.settings.secretsPublicKey,
    clientDomains: fleet.deployment.cloudfront.clients !== null,
  };
  const needsEdge = command === "client hostname" || command === "client add";
  const target =
    needsEdge && fleet.deployment.cloudfront.clients
      ? await clientDomainTarget(context.api, fleet.deployment)
      : null;
  const edge = awsEdge({
    api: context.api,
    name,
    deployment: fleet.deployment,
    target,
    ...(context.pollMs !== undefined ? { pollMs: context.pollMs } : {}),
  });
  try {
    return await body(
      {
        registry,
        operator,
        fleet: state,
        edge,
        txt: dohTxt(deps.fetch ?? fetch),
        ...(flags["no-wait"]
          ? {}
          : {
              reach: (hostname: string) =>
                reachable(hostname, {
                  ...(deps.fetch ? { fetch: deps.fetch } : {}),
                  timeoutMs: REACHABLE_WAIT_MS,
                }),
            }),
        migrations,
        packs: packCatalogue(bundle.clientFiles),
        io: deps.io,
        yes: Boolean(flags.yes),
        dryRun: Boolean(flags["dry-run"]),
      },
      {
        context,
        fleet,
        bundle,
        mailDomain:
          fleet.deployment.mail === undefined ? undefined : (fleet.deployment.mail?.domain ?? null),
      },
    );
  } catch (error) {
    if (error instanceof BoxOperatorError || error instanceof FleetDeployError) {
      throw new FleetError(error.message);
    }
    throw error;
  } finally {
    await operator.close().catch(() => {});
  }
}

/** A client's sender domain on the fleet's mail domain: `<client>.<mail domain>`. */
export function fleetSenderDomain(client: string, mailDomain: string): string {
  return `${client}.${mailDomain}`;
}

/**
 * After `cos client add` on AWS: the client's sandbox function (none when the release carries no
 * sandbox package, which is said), then its sender domain on the fleet's mail domain, verified
 * (SES lets the fleet's verified identity send from its subdomains, so it needs no record).
 */
export async function afterAwsAdd(ctx: FleetContext, aws: AwsFleet, id: string): Promise<void> {
  for (const line of await placeClientSandbox(
    aws.context,
    aws.fleet,
    id,
    aws.bundle.sandboxPackage,
  )) {
    ctx.io.out(`  ${line}`);
  }
  if (aws.mailDomain === undefined) {
    ctx.io.out(
      `  sender: none (/${aws.fleet.name}/deployment is contract 2, which names no mail domain: once the module writes contract 3, run cos client sender add ${id} ${id}.<mail domain>)`,
    );
    return;
  }
  if (aws.mailDomain === null) {
    ctx.io.out("  sender: none (the fleet sends no mail: its mail is null)");
    return;
  }
  const domain = fleetSenderDomain(id, aws.mailDomain);
  await addFleetSender(ctx, id, domain);
}

async function addFleetSender(ctx: FleetContext, id: string, domain: string): Promise<void> {
  const had = (await listSenderDomains(ctx.registry, id)).find((d) => d.domain === domain);
  if (!had) await addSenderDomain(ctx.registry, id, domain);
  if (!had?.verified) await verifySenderDomain(ctx.registry, id, domain);
  ctx.io.out(`  sender: ${domain}, verified (the fleet's mail domain)`);
}

/**
 * `cos client sender add|verify|unverify|remove <id> <domain>` on AWS (stage 71 step 5). The
 * client's domain on the fleet's mail domain is added verified, with no identity. Its own domain:
 * `add` makes an SES identity for it, tagged with the fleet, and prints its DKIM and MAIL FROM
 * records; `verify` marks it verified only once SES says it may send; `remove` deletes the
 * identity with the row.
 */
export async function awsSenderCommand(
  ctx: FleetContext,
  aws: AwsFleet,
  verb: string,
  raw: string,
  given: string,
): Promise<number> {
  const id = raw as ClientId;
  if (!(await readClient(ctx.registry, id))) throw new FleetError(`No client ${raw}`);
  if (!["add", "verify", "unverify", "remove"].includes(verb)) {
    throw new FleetError("cos client sender add|verify|unverify|remove <id> <domain>");
  }
  const domain = canonicalSenderDomain(given);
  if (!domain) throw new FleetError(`${given} is not a domain`);
  const fleetDomain = aws.mailDomain ? fleetSenderDomain(id, aws.mailDomain) : null;
  const onMailDomain = aws.mailDomain
    ? domain === aws.mailDomain || domain.endsWith(`.${aws.mailDomain}`)
    : false;
  if (onMailDomain && domain !== fleetDomain) {
    throw new FleetError(
      `${domain} is on the fleet's mail domain ${aws.mailDomain}: ${id} sends there from ${fleetDomain} only`,
    );
  }
  if (ctx.dryRun) {
    ctx.io.out(
      `Would ${verb} the sender domain ${domain} of ${id}. Nothing was changed (--dry-run).`,
    );
    return 0;
  }
  const ses = new SesClient(aws.context.api);
  const fleet = aws.fleet.name;
  if (verb === "add") {
    if (domain === fleetDomain) {
      await addFleetSender(ctx, id, domain);
      return 0;
    }
    // The registry first (its rules refuse another client's domain or tree), then the identity.
    await addSenderDomain(ctx.registry, id, domain, {
      fleetDomain: canonicalSenderDomain(ctx.fleet.domain),
    });
    let identity: Awaited<ReturnType<SesClient["ensureIdentity"]>>;
    try {
      identity = await ses.ensureIdentity(domain, fleet);
    } catch (error) {
      await removeSenderDomain(ctx.registry, id, domain);
      throw new FleetError((error as Error).message);
    }
    ctx.io.out(
      `Added ${domain} to ${id}'s sender domains, unverified. The client adds, at its DNS host:`,
    );
    for (const r of identityRecords(domain, identity.tokens, aws.fleet.deployment.region)) {
      ctx.io.out(`    ${r.type.padEnd(5)} ${r.name}  ${r.value}    (${r.why})`);
    }
    ctx.io.out(`  then: cos client sender verify ${id} ${domain}`);
    return 0;
  }
  const row = (await listSenderDomains(ctx.registry, id)).find((d) => d.domain === domain);
  if (!row) throw new FleetError(`${domain} is not a sender domain of ${id}`);
  if (verb === "verify") {
    if (domain !== fleetDomain) {
      const identity = await ses.getIdentity(domain);
      if (!identity || identity.fleet !== fleet) {
        throw new FleetError(
          `${domain} has no SES identity of ${fleet}: run cos client sender add ${id} ${domain} again`,
        );
      }
      if (!identity.verified) {
        ctx.io.out(
          `${domain} is not verified: SES has not seen its DKIM records (DKIM ${identity.dkim}). Nothing was changed.`,
        );
        for (const r of identityRecords(domain, identity.tokens, aws.fleet.deployment.region)) {
          ctx.io.out(`    ${r.type.padEnd(5)} ${r.name}  ${r.value}    (${r.why})`);
        }
        return 1;
      }
    }
    await verifySenderDomain(ctx.registry, id, domain);
    ctx.io.out(`Verified ${domain} for ${id}: its mail goes from it now.`);
    return 0;
  }
  if (verb === "unverify") {
    await unverifySenderDomain(ctx.registry, id, domain);
    ctx.io.out(`${id} no longer sends from ${domain}.`);
    return 0;
  }
  await confirmFor(ctx, id, `This removes ${domain} from ${id}'s sender domains`);
  await removeSenderDomain(ctx.registry, id, domain);
  ctx.io.out(`Removed ${domain} from ${id}'s sender domains.`);
  if (domain !== fleetDomain) ctx.io.out(`  ${await ses.deleteIdentity(domain, fleet)}`);
  return 0;
}

/**
 * The parts of a client on AWS that are not in the fleet's database, read before `cos client
 * remove` (its rows go with it): its own sending domains' SES identities.
 */
export async function ownSenderDomains(
  ctx: FleetContext,
  aws: AwsFleet,
  id: string,
): Promise<string[]> {
  const fleetDomain = aws.mailDomain ? fleetSenderDomain(id, aws.mailDomain) : null;
  return (await listSenderDomains(ctx.registry, id))
    .map((d) => d.domain)
    .filter((d) => d !== fleetDomain);
}

/** After `cos client remove` on AWS: its sandbox function and its own domains' identities. */
export async function afterAwsRemove(
  ctx: FleetContext,
  aws: AwsFleet,
  id: string,
  senders: string[],
): Promise<void> {
  for (const line of await removeClientSandbox(aws.context, aws.fleet, id)) {
    ctx.io.out(`  ${line}`);
  }
  const ses = new SesClient(aws.context.api);
  for (const domain of senders) ctx.io.out(`  ${await ses.deleteIdentity(domain, aws.fleet.name)}`);
}

/** `cos client export` and `import` on AWS: an export stays in the fleet's bucket. */
export function refuseOnAws(command: string, flags: Flags): void {
  if (command === "import") throw new CliError(NOT_HERE("cos client import"));
  if (command === "export" && str(flags, "out")) {
    throw new CliError(NOT_HERE("An export downloaded to this machine (export --out)"));
  }
}

/** `cos fleet rollback --env <e>`. */
export async function fleetRollbackAws(flags: Flags, deps: Deps): Promise<number> {
  const environment = environmentOf(flags);
  const name = `${productOf(flags, deps).id}-${environment}`;
  const context = awsContextOf(flags, deps);
  if (!flags.yes && deps.io.interactive) {
    const answer = await deps.io.ask(
      `This restarts ${name} on the release before the running one; the database is not rewound. Type ${name} to go on`,
    );
    if (answer.trim() !== name) throw new CliError("Nothing was changed.");
  } else if (!flags.yes) {
    throw new CliError(
      `cos fleet rollback asks for --yes when it cannot ask (it restarts ${name})`,
    );
  }
  try {
    const done = await rollbackFleet(context, name);
    deps.io.out(`Done: ${name} runs ${done.to} again (it ran ${done.from}).`);
    deps.io.out(`  health ${done.smoke}`);
    return 0;
  } catch (error) {
    if (error instanceof FleetDeployError) throw new CliError(error.message);
    throw error;
  }
}

/** `cos fleet status --env <e>`: reads only. */
export async function fleetStatusAws(flags: Flags, deps: Deps): Promise<number> {
  const environment = environmentOf(flags);
  const name = `${productOf(flags, deps).id}-${environment}`;
  let status: Awaited<ReturnType<typeof fleetStatus>>;
  try {
    status = await fleetStatus(awsContextOf(flags, deps), name);
  } catch (error) {
    if (error instanceof FleetDeployError) throw new CliError(error.message);
    throw error;
  }
  const out = (line: string) => deps.io.out(line);
  out(`${name} (${status.region})`);
  const release = status.release;
  out(
    release
      ? `  release ${release.version} since ${release.at}${release.previous ? `, before it ${release.previous.version}` : ""}${release.breaking?.length ? `; breaking migrations ${release.breaking.join(", ")}` : ""}`
      : "  release: none (not installed)",
  );
  if (release) {
    const sandbox = Object.entries(release.sandbox);
    out(
      `  sandbox functions: ${sandbox.length ? sandbox.map(([c, v]) => `${c} v${v}`).join(", ") : "none"}`,
    );
  }
  for (const [unit, state] of Object.entries(status.box.units)) out(`  ${unit} ${state}`);
  for (const [container, state] of Object.entries(status.box.containers)) {
    out(`  container ${container}: ${state}`);
  }
  out(
    `  rollback ${status.box.previous ? "possible (the release before is on the box)" : "not possible (nothing before on the box)"}`,
  );
  const disk = status.box.disk;
  if (disk) {
    out(`  root disk ${bytesText(disk.freeBytes)} free of ${bytesText(disk.totalBytes)}`);
  }
  out(
    status.backups.error
      ? `  backups: not read (${status.backups.error})`
      : `  last base backup ${status.backups.base ?? "none"}; last nightly dump ${status.backups.dump ?? "none"}`,
  );
  out(`  health ${status.health.ok ? "ok" : "FAILING"}: ${status.health.detail}`);
  return status.health.ok ? 0 : 1;
}

/**
 * `cos fleet check --env <e> [--client <id>] [--no-conformance]` (stage 69 step 7): the sandbox's
 * boundary proved from inside the deployed functions, the host role's Lambda permissions and the
 * conformance suite through a client's function, each item PASS or FAIL. Exits 1 on any failure.
 * Reads and changes nothing.
 */
export async function fleetCheckAws(flags: Flags, deps: Deps): Promise<number> {
  const environment = environmentOf(flags);
  const host = productOf(flags, deps).id;
  const name = `${host}-${environment}`;
  const other = `${host}-${environment === "live" ? "staging" : "live"}`;
  const client = str(flags, "client");
  let report: Awaited<ReturnType<typeof checkFleetBoundary>>;
  try {
    report = await checkFleetBoundary(awsContextOf(flags, deps), name, {
      ...(client ? { client } : {}),
      other,
      ...(flags["no-conformance"] ? { conformance: false } : {}),
    });
  } catch (error) {
    if (error instanceof FleetDeployError) throw new CliError(error.message);
    throw error;
  }
  const out = (line: string) => deps.io.out(line);
  out(`${name}: the sandbox's boundary, checked through ${report.client}'s function`);
  for (const note of report.notes) out(`  note: ${note}`);
  let failed = 0;
  for (const section of report.sections) {
    out(`  ${section.name}`);
    for (const item of section.items) {
      const mark = item.skipped ? "SKIP" : item.ok ? "PASS" : "FAIL";
      if (!item.ok && !item.skipped) failed += 1;
      out(`    ${mark} ${item.name}: ${item.detail}`);
    }
  }
  if (!boundaryPassed(report)) {
    deps.io.err(
      `${failed} item${failed === 1 ? "" : "s"} FAILED: the boundary does not hold as stage 69 says`,
    );
    return 1;
  }
  out("Every item held.");
  return 0;
}
