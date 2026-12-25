// `cos fleet product-domain` (stage 133, ADR 1820): the domains whose names a product's customers
// share, `<client id>.<domain>` each. A setting of the fleet in its registry, so a change of domain
// is this command and a move of each client, never a release.
import {
  isUnder,
  productHostname,
  productHostnameProblem,
  productSenderProblem,
  registrableDomain,
  sameDomainTree,
} from "@composable-os/db/registry";
import {
  listSenderDomains,
  SHARED_MAIL_DOMAINS,
  SHARED_SUFFIXES,
} from "@composable-os/db/registry-senders";
import {
  listClients,
  listHostnames,
  readClientSettings,
  readProductDomains,
  removeProductDomain,
  setProductDomain,
} from "@composable-os/db/registry-writes";
import {
  canonicalDomain,
  confirmFor,
  type FleetContext,
  FleetError,
  releaseProductContext,
} from "./clients.ts";

const USAGE = "cos fleet product-domain list | set <product> <domain> | remove <domain>";

/** Every client with its product, hostnames and sender domains. */
async function everyClient(ctx: FleetContext) {
  const senders = await listSenderDomains(ctx.registry);
  const out = [];
  for (const { id } of await listClients(ctx.registry)) {
    out.push({
      id,
      product: (await readClientSettings(ctx.registry, id)).COS_PRODUCT,
      hostnames: await listHostnames(ctx.registry, id),
      senders: senders.filter((s) => s.client === id).map((s) => s.domain),
    });
  }
  return out;
}

/** Why `domain` cannot be a product's, before the registry's own rows are looked at, or null. */
export function productDomainProblem(
  fleet: { domain: string; callbackHostname: string },
  domain: string,
  mailDomain: string | null,
): string | null {
  if (registrableDomain(domain) !== domain || SHARED_SUFFIXES.has(domain)) {
    return `${domain} is not a domain of its own (gymproduct.example): customers' addresses go directly below it`;
  }
  if (SHARED_MAIL_DOMAINS.has(domain)) return `${domain} is a shared mail domain`;
  for (const ours of [fleet.domain, fleet.callbackHostname]) {
    const own = registrableDomain(canonicalDomain(ours) ?? ours);
    if (sameDomainTree(domain, own)) return `${domain} is the fleet's own domain`;
  }
  // The fleet's mail is sent from <id>.<mail domain>, which under a product's domain must be the
  // client's own name there.
  if (mailDomain && mailDomain !== domain && isUnder(mailDomain, domain)) {
    return `the fleet's mail domain ${mailDomain} is below ${domain}, where only customers' own names go`;
  }
  return null;
}

/** `cos fleet product-domain list | set <product> <domain> | remove <domain>`. */
export async function productDomainCommand(
  ctx: FleetContext,
  verb: string | undefined,
  first: string | undefined,
  second: string | undefined,
  options: { mailDomain?: string | null } = {},
): Promise<number> {
  const known = await readProductDomains(ctx.registry);
  const clients = await everyClient(ctx);
  const on = (domain: string) =>
    clients.filter(
      (c) =>
        c.hostnames.some((h) => isUnder(h.hostname, domain)) ||
        c.senders.some((s) => isUnder(s, domain)),
    );
  if (verb === "list" && !first) {
    if (!known.length) ctx.io.out("No product has a domain: clients are on the fleet's domain.");
    for (const d of known) {
      const ids = on(d.domain).map((c) => c.id);
      ctx.io.out(
        `  ${d.product}  ${d.domain}  ${d.current ? "current" : "older"}, ${ids.length ? ids.join(", ") : "no clients"}`,
      );
    }
    return 0;
  }
  if (verb === "set" && first && second) {
    const domain = canonicalDomain(second);
    if (!domain) throw new FleetError(`${second} is not a domain`);
    const products = releaseProductContext(ctx.packs).products;
    if (!products?.includes(first)) {
      throw new FleetError(
        `${first} is not a product of this release (${products?.join(", ") || "none"})`,
      );
    }
    const problem = productDomainProblem(ctx.fleet, domain, options.mailDomain ?? null);
    if (problem) throw new FleetError(`Cannot set ${domain}: ${problem}`);
    const row = known.find((d) => d.domain === domain);
    if (row && row.product !== first) {
      throw new FleetError(`Cannot set ${domain}: it is the ${row.product} product's`);
    }
    // What the registry's rules would refuse, named.
    const contradicted = clients.flatMap((c) => [
      ...c.hostnames.map((h) => productHostnameProblem(h.hostname, c.id, h.surface, [domain])),
      ...c.senders.map((s) => productSenderProblem(s, c.id, [domain])),
      ...(c.product !== first && c.hostnames.some((h) => isUnder(h.hostname, domain))
        ? [`${c.id} is on it and runs ${c.product ?? "no product"}`]
        : []),
    ]);
    const found = contradicted.filter((p): p is string => p !== null);
    if (found.length) throw new FleetError(`Cannot set ${domain}: ${found.join("; ")}`);
    if (ctx.dryRun) {
      ctx.io.out(
        `Would make ${domain} the ${first} product's domain. Nothing was changed (--dry-run).`,
      );
      return 0;
    }
    if (row?.current) ctx.io.out(`${domain} is already the ${first} product's domain.`);
    else {
      await setProductDomain(ctx.registry, first, domain);
      ctx.io.out(`${domain} is the ${first} product's domain: a new client gets <id>.${domain}.`);
    }
    const moves = clients.filter(
      (c) =>
        c.product === first &&
        !c.hostnames.some(
          (h) => h.surface === "staff" && h.verified && isUnder(h.hostname, domain),
        ),
    );
    if (moves.length) {
      ctx.io.out(
        "Clients not on it. Moving one signs its people out, its TVs pair again and its phone app is built again:",
      );
    }
    for (const c of moves) {
      const surfaces = c.hostnames.some((h) => h.surface === "desk")
        ? (["staff", "desk"] as const)
        : (["staff"] as const);
      for (const surface of surfaces) {
        const hostname = productHostname(c.id, domain, surface);
        ctx.io.out(`  cos client hostname add ${c.id} ${hostname} --surface ${surface}`);
        ctx.io.out(`  cos client hostname verify ${c.id} ${hostname}`);
      }
    }
    return 0;
  }
  if (verb === "remove" && first && !second) {
    const domain = canonicalDomain(first);
    const row = known.find((d) => d.domain === domain);
    if (!domain || !row) throw new FleetError(`${first} is no product's domain`);
    const still = on(domain).map((c) => c.id);
    if (still.length) {
      throw new FleetError(
        `Cannot remove ${domain}: ${still.join(", ")} still ${still.length > 1 ? "have" : "has"} a hostname or sender domain under it`,
      );
    }
    if (ctx.dryRun) {
      ctx.io.out(`Would remove ${domain}. Nothing was changed (--dry-run).`);
      return 0;
    }
    await confirmFor(ctx, domain, `This removes ${domain} from the ${row.product} product`);
    await removeProductDomain(ctx.registry, domain);
    ctx.io.out(`Removed ${domain}.`);
    return 0;
  }
  throw new FleetError(USAGE);
}
