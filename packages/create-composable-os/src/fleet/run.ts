// `cos fleet …` and `cos client …` (stage 66 step 7, ADR 0618; on AWS since stage 70): the
// operator's commands for a host of many clients. `cos fleet install`, `upgrade`, `rollback` and
// `status` are aws.ts and aws-clients.ts over the engine in @composable-os/release (aws/); the
// client commands are clients.ts and settings.ts, reaching the fleet through aws-clients.ts.
//
//   cos fleet install|upgrade|rollback|status --env <live|staging> …
//   cos client add|list|pause|resume|secret|setting|product|sender|hostname|preview|first-admin|
//              export|remove …
import { readFileSync } from "node:fs";
import type { Migration } from "@composable-os/db";
import { splitPostgresStatements } from "@composable-os/db/postgres-files";
import { type ClientId, firstAdminEmail } from "@composable-os/db/registry";
import { readClient, readProductDomains } from "@composable-os/db/registry-writes";
import type { ReleaseBundle } from "@composable-os/release";
import { CliError, type Deps, type Flags, parseArgs, str } from "../main.ts";
import { releasePostgresMigrations } from "../postgres-deployment.ts";
import { fleetInstallAws, fleetUpgradeAws } from "./aws.ts";
import {
  type AwsFleet,
  afterAwsAdd,
  afterAwsRemove,
  awsSenderCommand,
  fleetCheckAws,
  fleetRollbackAws,
  fleetStatusAws,
  ownSenderDomains,
  refuseOnAws,
  withAwsContext,
} from "./aws-clients.ts";
import {
  type AddInput,
  addClient,
  exportClient,
  type FleetContext,
  FleetError,
  hostnameCommand,
  importClient,
  listClientsCommand,
  pauseClient,
  plannedClient,
  previewHostnameCommand,
  removeClient,
  removeSecret,
  resumeClient,
  setSecret,
} from "./clients.ts";
import { productDomainCommand } from "./product-domains.ts";
import {
  addSettingsProblems,
  firstAdminCommand,
  firstAdminTokenCommand,
  firstAdminWaits,
  fleetDomainOf,
  nameSetting,
  pendingStaffHostname,
  productCommand,
  type SetupTokenSource,
  settingCommand,
  setupTokenSource,
} from "./settings.ts";

export const CLIENT_COMMANDS = [
  "add",
  "pause",
  "resume",
  "list",
  "secret",
  "export",
  "import",
  "remove",
  "sender",
  "setting",
  "product",
  "first-admin",
  "first-admin-token",
  "hostname",
  "preview",
] as const;

export const FLEET_USAGE = `cos fleet: a host of many clients on AWS (stage 70, docs/deploying-to-aws.md)
  cos fleet install --env <live|staging> --domain <d> --callback-hostname <h> [--version x.y.z]
                 [--region <r>] (default AWS_REGION, else ap-southeast-2)
                 the fleet <host id>-<env> on its box, from /<name>/deployment (the module's);
                 its keys and secrets made once into /<name>/secret/; AWS keys from the
                 environment (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN)
  cos fleet upgrade --env <e> [--version x.y.z] [--again] [--region <r>]
                 a newer release on the box: images, sandbox functions, migrations, restart,
                 the smoke check through CloudFront; --again deploys the running version again;
                 a release with a breaking migration stops the processes before it migrates
  cos fleet rollback --env <e> [--yes]   the release before restarted (the database not rewound;
                 refused across a breaking migration)
  cos fleet status --env <e>     the release, the box's processes, each client's sandbox
                 version, whether a rollback is possible, the newest backup
  cos fleet check --env <e> [--client <id>] [--no-conformance]
                 the sandbox's boundary, from the fleet's worker on the box: from inside a
                 client's sandbox function and the checks function, nothing out but the door,
                 and the door only with the run's token; the host role invokes its own
                 functions only and reads, changes or creates none; the conformance suite through
                 the client's function. PASS or FAIL each; exits 1 on any failure
  cos fleet product-domain list | set <product> <domain> | remove <domain>   [--env <e>]
                 the domain a product's customers share (ADR 1820): each new client of the
                 product gets <id>.<domain>, and <id>-desk.<domain> for its TV. set makes it the
                 product's current one and prints how to move each client to it; the one before
                 stays until removed, which is refused while a client is still on it
cos client: the clients of a fleet (each takes --env <live|staging>, default live). Each reaches
  the registry and the operator process through SSM on the box, with the same release flags as
  the deploy (the release the fleet runs). Not on AWS: export --out, import.
  cos client add <id> --product <gym|crm> [--add <pack>]… [--name <name>]
                 [--tier standard|bespoke] [--repository o/r] [--location oc] [--staff-hostname h]
                 [--desk | --desk-hostname h] [--web-hostname h] [--preview-hostname h]
                 [--setting NAME=VALUE]… [--dry-run]
                 the client runs the product and what it adds; its packs are derived from both;
                 its sandbox function <prefix>-<id> made and published, and its sender
                 <id>.<mail domain> added verified (a fleet whose deployment names its mail).
                 --staff-hostname on the client's own domain (admin.<its domain>): added
                 unverified, its DNS records printed, <id>-admin.<domain> its address until it
                 is verified; --desk then gives desk.<its domain>; no first admin until then.
                 With no --staff-hostname, a client of a product with a domain gets
                 <id>.<product domain> in the same way (--desk: <id>-desk.<product domain>)
  cos client hostname add|verify|remove <id> <hostname> [--surface web|staff|desk] | hostname list <id>
                 a hostname on the client's own domain: its web hostname (the front rules in
                 the web process), or a staff or desk hostname (its address once verified): a
                 CloudFront tenant made, added unverified (its CNAME and TXT printed), verified
                 once its certificate is issued and its TXT names the client
  cos client preview <id> [--preview-hostname h]
                 a client added before stage 87 gets its builder's preview hostname,
                 <id>-preview.<domain>, which add gives every new client
  cos client pause <id> | resume <id> | list
  cos client secret set <id> <NAME> [--value-file <f>] | secret remove <id> <NAME>
  cos client export <id> [--leaving]  to the files bucket, under exports/
  cos client import <id> --from <dir> [--without-secrets] [--staff-hostname h] [--web-hostname h]
                 (no video is re-stamped: one that is not already the client's refuses it)
                 [--product <id>] (needed for an export made before one carried its product: the
                 packs it had beyond the product's become its additions)
  cos client remove <id>          exported, then erased, with its sandbox function and its SES
                 identities
  cos client sender add|verify|unverify|remove <id> <domain>
                 a client's own sender domain: add makes an SES identity tagged with the fleet
                 and prints its DKIM and MAIL FROM records; verify marks it verified once SES
                 has seen them; remove deletes the identity
  cos client setting list <id> | setting set <id> <NAME> <value> | setting unset <id> <NAME>
                 a running client's settings: COS_ADDITIONS (only wider), API_ALLOWED_ORIGINS,
                 NATIVE_REDIRECT_URIS, APPROVAL_EXPIRY_DAYS, COS_CLIENT_NAME,
                 COS_BUILD_MONTHLY_USD (the builder's monthly allowance, US dollars),
                 COS_AI (on or off; unset: the fleet's, off on live and on elsewhere),
                 COS_SIDE_MENU (on or off; unset: off): the staff app's one side menu
  cos client product set <id> <product> [--dry-run] [--yes]
                 moves a client onto a product (stage 81): prints its packs, menu and name before
                 and after and refuses when any differs; the packs it has beyond the product's
                 become its additions; COS_PACKS and COS_PRESET removed in the same write
  cos client first-admin-token --staff-hostname <host>
                 ON YOUR OWN MACHINE, NEVER IN CI (refused there): makes a first admin's setup
                 token, prints the link to send them and the SHA-256 for the next command
  cos client first-admin <id> --email <address> --token-sha256 <sha256> | --print-link
                 who may make the client's first account: only the token's hash is given and kept,
                 nothing printed of it or of the address; --print-link makes one and prints the
                 link, at a terminal only (refused in CI); add takes --admin <email>
                 --admin-token-sha256 <sha256> and --name <name> too
Every command takes --host <id>: a fleet is installed as the hosted product, --host composable.
Every command that removes or overwrites asks for the client's id (or --yes); --dry-run changes nothing.
One cos client command at a time holds the fleet; --take-over takes it from one that was killed.`;

/**
 * A release's Postgres migrations after its baseline (stage 67 step 12: `postgres/migrations/`),
 * what the operator's `migrate` applies to a client's schema on a fleet on Postgres.
 */
export function bundlePostgresMigrations(bundle: ReleaseBundle): Migration[] {
  return releasePostgresMigrations(bundle).map((name) => ({
    name,
    queries: splitPostgresStatements(bundle.postgresFiles.get(`migrations/${name}`) ?? ""),
  }));
}

function settingsOf(flags: Flags): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of (flags.setting as string[] | undefined) ?? []) {
    const match = /^([A-Z][A-Z0-9_]*)=(.*)$/s.exec(entry);
    if (!match) throw new CliError("--setting expects NAME=VALUE");
    out[match[1] as string] = match[2] as string;
  }
  return out;
}

async function secretValue(flags: Flags, deps: Deps, name: string): Promise<string> {
  const file = str(flags, "value-file");
  const value = file
    ? readFileSync(file, "utf8").replace(/\r?\n$/, "")
    : deps.io.interactive
      ? await deps.io.ask(`${name}`, { secret: true })
      : "";
  if (!value) throw new CliError(`${name}: give the value with --value-file <f> or at the prompt`);
  deps.redactor.add(value);
  return value;
}

/** The first admin `cos client add --admin` names, and where its setup token comes from. */
interface FirstAdminPlan {
  email: string;
  source: SetupTokenSource;
}

/** What `cos client add` was given, as `addClient` takes it. */
function addInputOf(id: string, flags: Flags): AddInput {
  return {
    id,
    ...(str(flags, "tier") ? { tier: str(flags, "tier") as "standard" | "bespoke" } : {}),
    ...(str(flags, "repository") ? { repository: str(flags, "repository") as string } : {}),
    ...(str(flags, "location") ? { locationHint: str(flags, "location") as string } : {}),
    ...(str(flags, "staff-hostname")
      ? { staffHostname: str(flags, "staff-hostname") as string }
      : {}),
    ...(str(flags, "web-hostname") ? { webHostname: str(flags, "web-hostname") as string } : {}),
    ...(flags.desk ? { desk: true } : {}),
    ...(str(flags, "desk-hostname") ? { deskHostname: str(flags, "desk-hostname") as string } : {}),
    ...(str(flags, "preview-hostname")
      ? { previewHostname: str(flags, "preview-hostname") as string }
      : {}),
    settings: settingsOf(flags),
  };
}

/**
 * `cos client add`'s own flags, before anything is written: `--product` (`COS_PRODUCT`) and each
 * `--add` (`COS_ADDITIONS`; stage 81), `--name` as the client's `COS_CLIENT_NAME` (`--label` read
 * for one release), `--admin` an address with its token's SHA-256
 * (`--admin-token-sha256`, or `--print-link` at a terminal), and each setting as `cos client
 * setting` checks it (the hostnames it is added with; packs against the release's catalogue).
 */
async function prepareAdd(
  ctx: FleetContext,
  id: string | undefined,
  flags: Flags,
  deps: Deps,
): Promise<FirstAdminPlan | null> {
  const given = (flags.setting as string[] | undefined) ?? [];
  // The client's own name: --name (--label, its name before stage 81 step 3, still read once).
  const label = str(flags, "label");
  if (label !== undefined) {
    deps.io.err("--label is now --name: --label is still read for this release only.");
  }
  const name = str(flags, "name") ?? label;
  if (name !== undefined) {
    const setting = nameSetting(name, str(flags, "name") !== undefined ? "--name" : "--label");
    given.push(`COS_CLIENT_NAME=${setting.COS_CLIENT_NAME}`);
  }
  // Its product (stage 81, ADR 1002) and what it adds to it.
  const product = str(flags, "product");
  if (product !== undefined) given.push(`COS_PRODUCT=${product}`);
  const adds = (flags.add as string[] | undefined) ?? [];
  if (adds.length) given.push(`COS_ADDITIONS=${adds.join(",")}`);
  flags.setting = given;
  // The hostnames it will be added with (`plannedClient`): those cos-app will serve for it (a staff
  // hostname on its own or its product's domain has the fleet's one beside it until it is
  // verified), and its web hostname.
  const domains = await readProductDomains(ctx.registry);
  const planned = plannedClient(ctx, addInputOf(id ?? "", flags), domains).hostnames;
  const ownHostnames = planned.map((h) => h.hostname);
  const appHostnames = planned.filter((h) => h.surface !== "web").map((h) => h.hostname);
  const problems = addSettingsProblems(settingsOf(flags), ctx.packs, {
    ownHostnames,
    appHostnames,
    fleetDomain: fleetDomainOf(ctx),
    productDomains: domains.map((d) => d.domain),
  });
  if (problems.length) throw new CliError(problems.join("; "));
  const admin = str(flags, "admin");
  if (admin === undefined) return null;
  if (!firstAdminEmail(admin)) throw new CliError("--admin: the first admin's email address");
  return {
    email: admin,
    source: setupTokenSource(
      str(flags, "admin-token-sha256"),
      Boolean(flags["print-link"]),
      deps.env,
      "--admin-token-sha256",
    ),
  };
}

/** After `cos client add`: with `--admin`, the first admin named. */
function afterAdd(ctx: FleetContext, id: string | undefined, plan: FirstAdminPlan | null) {
  return async (code: number): Promise<number> => {
    if (code === 0 && plan && ctx.dryRun) {
      ctx.io.out("  Would name its first admin.");
      return code;
    }
    // A staff hostname on the client's own domain not verified yet (stage 67 step 13): the first
    // admin waits for it, since a passkey is bound to the hostname it is made on.
    const pending = code === 0 && !ctx.dryRun && id ? await pendingStaffHostname(ctx, id) : null;
    if (pending) {
      ctx.io.out(`  No first admin was named yet: ${firstAdminWaits(id as string, pending)}`);
      return code;
    }
    if (code !== 0 || !plan) {
      if (code === 0 && !ctx.dryRun) {
        ctx.io.out(
          "  No first admin was named: nobody can make the client's first account until you run cos client first-admin <id> --email <address> --token-sha256 <sha256>.",
        );
      }
      return code;
    }
    return firstAdminCommand(ctx, id, plan.email, { source: plan.source });
  };
}

/** One `cos client` command, on its fleet's context. */
/** One `cos client` command on an opened fleet (exported for its tests). */
export async function clientCommand(
  ctx: FleetContext,
  command: string | undefined,
  positional: string[],
  flags: Flags,
  deps: Deps,
  aws: AwsFleet,
): Promise<number> {
  // `--label` and `--admin` (stage 66 step 9), and every setting checked, before anything.
  const firstAdmin = command === "add" ? await prepareAdd(ctx, positional[0], flags, deps) : null;
  switch (command) {
    case "add":
      return addClient(ctx, addInputOf(positional[0] as string, flags))
        .then(async (code) => {
          // Its sandbox function and its sender on the fleet's mail domain.
          if (code === 0 && !ctx.dryRun) await afterAwsAdd(ctx, aws, positional[0] as string);
          return code;
        })
        .then(afterAdd(ctx, positional[0], firstAdmin));
    case "preview": {
      const [id] = positional;
      if (!id) throw new CliError("cos client preview <id> [--preview-hostname h]");
      return previewHostnameCommand(ctx, id, str(flags, "preview-hostname"));
    }
    case "hostname": {
      const [verb, id, name] = positional;
      if (!verb || !id) {
        throw new CliError(
          "cos client hostname add|verify|remove <id> <hostname> [--surface web|staff|desk] | list <id>",
        );
      }
      return hostnameCommand(ctx, verb, id, name, {
        adopt: Boolean(flags.adopt),
        ...(str(flags, "surface") !== undefined ? { surface: str(flags, "surface") } : {}),
      });
    }
    case "pause":
      return pauseClient(ctx, positional[0] as string);
    case "resume":
      return resumeClient(ctx, positional[0] as string);
    case "list":
      return listClientsCommand(ctx);
    case "secret": {
      const [verb, id, name] = positional;
      if (!id || !name || (verb !== "set" && verb !== "remove")) {
        throw new CliError("cos client secret set|remove <id> <NAME>");
      }
      return verb === "set"
        ? setSecret(ctx, id, name, ctx.dryRun ? "-" : await secretValue(flags, deps, name))
        : removeSecret(ctx, id, name);
    }
    case "export":
      return exportClient(ctx, {
        id: positional[0] as string,
        ...(str(flags, "out") ? { out: str(flags, "out") as string } : {}),
        leaving: Boolean(flags.leaving),
      });
    case "import": {
      const from = str(flags, "from");
      if (!from) throw new CliError("--from <dir>: the export to import");
      return importClient(ctx, {
        id: positional[0] as string,
        from,
        withoutSecrets: Boolean(flags["without-secrets"]),
        settings: {
          ...settingsOf(flags),
          ...(str(flags, "product") ? { COS_PRODUCT: str(flags, "product") as string } : {}),
        },
        ...(str(flags, "staff-hostname")
          ? { staffHostname: str(flags, "staff-hostname") as string }
          : {}),
        ...(str(flags, "web-hostname")
          ? { webHostname: str(flags, "web-hostname") as string }
          : {}),
      });
    }
    case "remove": {
      const id = positional[0] as string;
      if (ctx.dryRun) return removeClient(ctx, id);
      // Its own sending domains, read while its rows still name them.
      const senders = (await readClient(ctx.registry, id as ClientId))
        ? await ownSenderDomains(ctx, aws, id)
        : [];
      const code = await removeClient(ctx, id);
      if (code === 0) await afterAwsRemove(ctx, aws, id, senders);
      return code;
    }
    case "product": {
      const [verb, id, product] = positional;
      return productCommand(ctx, verb, id, product);
    }
    case "setting": {
      const [verb, id, name, value] = positional;
      return settingCommand(ctx, ctx.packs, verb, id, name, value, {
        showEmail: Boolean(flags["show-email"]),
      });
    }
    case "first-admin":
      return firstAdminCommand(ctx, positional[0], str(flags, "email") ?? positional[1], {
        source: setupTokenSource(
          str(flags, "token-sha256"),
          Boolean(flags["print-link"]),
          deps.env,
          "--token-sha256",
        ),
      });
    case "sender": {
      const [verb, id, domain] = positional;
      if (!verb || !id || !domain) {
        throw new CliError("cos client sender add|verify|unverify|remove <id> <domain>");
      }
      return awsSenderCommand(ctx, aws, verb, id, domain);
    }
    default:
      throw new CliError(FLEET_USAGE);
  }
}

/** `cos client <command> <positional…> --flags`: --setting and --add may be given more than once. */
export function clientArgs(argv: string[]): {
  command: string | undefined;
  positional: string[];
  flags: Flags;
} {
  const [command, ...rest] = argv;
  const positional: string[] = [];
  while (rest[0] && !rest[0].startsWith("-")) positional.push(rest.shift() as string);
  const settings: string[] = [];
  const adds: string[] = [];
  const others: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--setting") settings.push(rest[++i] ?? "");
    else if (rest[i]?.startsWith("--setting=")) settings.push((rest[i] as string).slice(10));
    else if (rest[i] === "--add") adds.push(rest[++i] ?? "");
    else if (rest[i]?.startsWith("--add=")) adds.push((rest[i] as string).slice(6));
    else others.push(rest[i] as string);
  }
  const { flags } = parseArgs(["client", ...others]);
  if (settings.length) flags.setting = settings;
  if (adds.length) flags.add = adds;
  return { command, positional, flags };
}

/** `cos client <command>`. */
export async function runClientCommand(argv: string[], deps: Deps): Promise<number> {
  let parsed: ReturnType<typeof clientArgs>;
  try {
    parsed = clientArgs(argv);
  } catch (error) {
    deps.io.err((error as Error).message);
    return 2;
  }
  const { command, positional, flags } = parsed;
  if (flags.help) {
    deps.io.out(FLEET_USAGE);
    return 0;
  }
  try {
    // Offline, on the owner's machine (stage 66 step 9): no registry, no Cloudflare token.
    if (command === "first-admin-token") {
      return firstAdminTokenCommand(deps.io, deps.env, str(flags, "staff-hostname"));
    }
    if (command === "export" || command === "import") refuseOnAws(command, flags);
    return await withAwsContext(`client ${command}`, flags, deps, (ctx, aws) =>
      clientCommand(ctx, command, positional, flags, deps, aws),
    );
  } catch (error) {
    if (error instanceof FleetError || error instanceof CliError || error instanceof Error) {
      deps.io.err(`Error: ${error.message}`);
      return 1;
    }
    throw error;
  }
}

/** `cos fleet <command>`. */
export async function runFleetCommand(argv: string[], deps: Deps): Promise<number> {
  const [command, ...rest] = argv;
  let flags: Flags;
  let positional: string[] = [];
  try {
    if (command === "product-domain") ({ positional, flags } = clientArgs(argv));
    else ({ flags } = parseArgs(["fleet", ...rest]));
  } catch (error) {
    deps.io.err((error as Error).message);
    return 2;
  }
  if (flags.help || !command) {
    deps.io.out(FLEET_USAGE);
    return command ? 0 : 2;
  }
  try {
    if (command === "install") return await fleetInstallAws(flags, deps);
    if (command === "upgrade") return await fleetUpgradeAws(flags, deps);
    if (command === "rollback") return await fleetRollbackAws(flags, deps);
    if (command === "status") return await fleetStatusAws(flags, deps);
    if (command === "check") return await fleetCheckAws(flags, deps);
    if (command === "product-domain") {
      const [verb, first, second] = positional;
      return await withAwsContext("fleet product-domain", flags, deps, (ctx, aws) =>
        productDomainCommand(ctx, verb, first, second, { mailDomain: aws.mailDomain ?? null }),
      );
    }
    deps.io.err(FLEET_USAGE);
    return 2;
  } catch (error) {
    deps.io.err(`Error: ${(error as Error).message}`);
    return 1;
  }
}
