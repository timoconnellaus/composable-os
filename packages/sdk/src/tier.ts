// A pack's tier (ADR 0980, ADR 1130 decision 3, stage 78 step 4). A general pack is one a business
// of a different kind would install unchanged; a domain pack serves one kind of business (Programs,
// a gym's). A domain pack may require a general pack; a general pack never requires a domain pack,
// and names a domain pack's object only inside a part that needs that pack (stage 78 step 5; an
// automation's `onlyWith` is such a part, ADR 0812). `cos ext check`, the host's install check and
// the release's test of its packs all read this one function.

/** The tiers a manifest may declare (`tier`). */
export const PACK_TIERS = ["general", "domain"] as const;
export type PackTier = (typeof PACK_TIERS)[number];

/** Another extension, as the tier check needs it: its id, its tier and its objects' local names. */
export interface TieredPack {
  id: string;
  tier?: PackTier;
  /** Its objects' local names (`program`, not `programs.program`). */
  objects: readonly string[];
}

/**
 * Known breaches, each explicit and dated, each removed by the step that ends it. Keyed by the
 * general pack; the value names the domain packs it may still require and name, and why.
 */
export const TIER_EXCEPTIONS: Readonly<
  Record<string, { domain: readonly string[]; since: string; until: string; why: string }>
> = Object.freeze({
  courses: {
    domain: ["programs"],
    since: "2026-12-03",
    until: "stage 78 step 6",
    why: "A session lesson is a Programs session; it becomes a part that needs Programs when declared parts exist (step 5)",
  },
});

export interface TierIssue {
  path: string;
  message: string;
}

/** What a manifest has that the tier check reads; any manifest, raw or validated, fits it. */
interface TierManifest {
  id: string;
  tier?: PackTier;
  requires?: readonly string[];
}

/** The tier a manifest declares, from raw JSON (a stored manifest, a pack beside it); else none. */
export function tierOf(manifest: unknown): PackTier | undefined {
  const tier = (manifest as { tier?: unknown } | null)?.tier;
  return PACK_TIERS.includes(tier as PackTier) ? (tier as PackTier) : undefined;
}

/** Ids of the packs a subtree is inside a part for: a part's `needs`, an automation's `onlyWith`. */
function partNeeds(node: unknown, key: "needs" | "onlyWith"): string[] {
  const ids = (node as Record<string, unknown> | null)?.[key];
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
}

/**
 * Where the manifest names one of `domainObjects` (`programs.program`), as a key or a whole string
 * value, outside a part that needs that object's pack: the first path for each object.
 */
function namedOutsideParts(
  manifest: Record<string, unknown>,
  domainObjects: ReadonlyMap<string, string>,
): Map<string, string> {
  const found = new Map<string, string>();
  const note = (name: string, path: string, within: ReadonlySet<string>) => {
    const pack = domainObjects.get(name);
    if (pack && !within.has(pack) && !found.has(name)) found.set(name, path);
  };
  const walk = (node: unknown, path: string, within: ReadonlySet<string>) => {
    if (typeof node === "string") {
      note(node, path, within);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item, i) => {
        walk(item, `${path}.${i}`, within);
      });
      return;
    }
    if (!node || typeof node !== "object") return;
    for (const [key, value] of Object.entries(node)) {
      const at = path ? `${path}.${key}` : key;
      note(key, at, within);
      walk(value, at, within);
    }
  };
  const none = new Set<string>();
  for (const [key, value] of Object.entries(manifest)) {
    // `requires` is judged on its own; a part's or an automation's contents are inside it.
    if (key === "requires") continue;
    if ((key === "parts" || key === "automations") && value && typeof value === "object") {
      const need = key === "parts" ? "needs" : "onlyWith";
      for (const [name, entry] of Object.entries(value)) {
        const at = `${key}.${name}`;
        note(name, at, none);
        walk(entry, at, new Set(partNeeds(entry, need)));
      }
      continue;
    }
    note(key, key, none);
    walk(value, key, none);
  }
  return found;
}

/**
 * The tier rule for `manifest` against the other extensions it is installed beside: a general pack
 * that requires a domain pack, or names a domain pack's object outside a part that needs it, each
 * with a message naming both. A pack that declares no tier, or the domain tier, is not checked.
 */
export function tierIssues(manifest: unknown, others: readonly TieredPack[]): TierIssue[] {
  const m = manifest as TierManifest | null;
  if (!m || tierOf(m) !== "general") return [];
  const excepted = new Set(TIER_EXCEPTIONS[m.id]?.domain ?? []);
  const domain = new Map<string, TieredPack>();
  for (const pack of others) {
    if (pack.id !== m.id && pack.tier === "domain" && !excepted.has(pack.id)) {
      domain.set(pack.id, pack);
    }
  }
  if (!domain.size) return [];
  const issues: TierIssue[] = [];
  (Array.isArray(m.requires) ? m.requires : []).forEach((id, i) => {
    if (domain.has(id)) {
      issues.push({
        path: `requires.${i}`,
        message: `${m.id} is a general pack and may not require ${id}, a domain pack (ADR 0980): name what it needs of ${id} in a part that needs it`,
      });
    }
  });
  const domainObjects = new Map<string, string>();
  for (const pack of domain.values()) {
    for (const object of pack.objects) domainObjects.set(`${pack.id}.${object}`, pack.id);
  }
  for (const [object, path] of namedOutsideParts(
    manifest as Record<string, unknown>,
    domainObjects,
  )) {
    const pack = domainObjects.get(object) as string;
    issues.push({
      path,
      message: `${m.id} is a general pack and names ${object}, an object of the domain pack ${pack}, outside a part that needs ${pack} (ADR 0980)`,
    });
  }
  return issues;
}
