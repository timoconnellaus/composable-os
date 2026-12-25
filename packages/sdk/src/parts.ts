// Declared parts (stage 78 step 5, ADR 1130): a manifest's `parts` hold what a pack declares that
// exists only sometimes, on beside the packs a part `needs` or when the product switches it on.
// This file is the one place that says what a part adds to a manifest:
//
// - `mergeParts` merges parts' contents into the manifest, recording where each merged entry came
//   from so an issue the contract check finds in it is reported at the part (`parts.<name>…`);
// - `partIssues` checks the parts' own shape: names, `needs`, `switchable`, and that nothing a
//   part adds is declared twice;
// - `partIsOn` and `resolveParts` decide which parts are on for an install and merge them: the
//   host stores that as the extension's live manifest, so everything that reads it (tools, views,
//   screens, permissions, the reconciler's fields) sees only what is on.
//
// An automation's `onlyWith` (ADR 0812) is the same idea for one automation: it stays as written,
// read as a one-item part that needs those packs (`waitingPacks`).
import type { AutomationSpec } from "./automation.ts";
import type { ExtensionSpec } from "./contract.ts";
import type { DocumentNode } from "./document.ts";
import {
  CORE_OBJECT_NAMES,
  EXTENSION_ID_RE,
  type ExtensionManifest,
  MAX_PART_NEEDS,
  PART_NAME_RE,
  type PartManifest,
} from "./manifest.ts";

/** A copy of plain JSON (manifests are), so a merge never changes what it was given. */
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** What decides whether a part is on: the packs installed and on, and the product's features. */
export interface PartsState {
  /** Whether the pack `id` is installed and on (`core_extensions.status = 'active'`). */
  active: (id: string) => boolean;
  /** The switchable parts the product turns on for this pack (`Product.features[packId]`). */
  features: readonly string[];
}

/** Whether `part` (named `name`) is on: every pack it needs is on, and the product lists it if it is switchable. */
export function partIsOn(name: string, part: PartManifest, state: PartsState): boolean {
  if (!(part.needs ?? []).every((id) => state.active(id))) return false;
  return part.switchable !== true || state.features.includes(name);
}

/** The parts of `manifest` that are on in `state`, in declaration order. */
export function partsOn(manifest: ExtensionManifest, state: PartsState): string[] {
  return Object.entries(manifest.parts ?? {})
    .filter(([name, part]) => partIsOn(name, part, state))
    .map(([name]) => name);
}

/**
 * Every pack a part of `manifest` or one of its automations (`onlyWith`) waits for: installing,
 * disabling or enabling one of these re-checks and reconciles it (stage 78 step 5).
 */
export function waitingPacks(manifest: {
  parts?: Record<string, { needs?: readonly string[] }>;
  automations?: Record<string, { onlyWith?: readonly string[] }>;
}): string[] {
  return [
    ...new Set([
      ...Object.values(manifest.parts ?? {}).flatMap((p) => p.needs ?? []),
      ...Object.values(manifest.automations ?? {}).flatMap((a) => a.onlyWith ?? []),
    ]),
  ].sort();
}

/** The live manifest: `manifest` with the parts that are on in `state` merged in. */
export function resolveParts(
  manifest: ExtensionManifest,
  state: PartsState,
): { manifest: ExtensionManifest; on: string[] } {
  const on = partsOn(manifest, state);
  return { manifest: mergeParts(manifest, on).manifest, on };
}

/** Every part on: what a release carries (its contract and roles file) and the check reads. */
export function withAllParts(manifest: ExtensionManifest): ExtensionManifest {
  return mergeParts(manifest, Object.keys(manifest.parts ?? {})).manifest;
}

/**
 * What a release says of each pack's parts (`roles.json`'s `parts`, for stage 91's product check):
 * name, label, `needs` and `switchable`. Empty when it declares none.
 */
export function partsSummary(
  manifest: Pick<ExtensionManifest, "parts">,
): Record<string, { label: string; needs?: string[]; switchable?: true }> {
  return Object.fromEntries(
    Object.entries(manifest.parts ?? {}).map(([name, part]) => [
      name,
      {
        label: part.label,
        ...(part.needs?.length ? { needs: [...part.needs] } : {}),
        ...(part.switchable ? { switchable: true as const } : {}),
      },
    ]),
  );
}

/** Where a merged entry came from: its path in the merged manifest and in the part. */
export interface PartOrigin {
  part: string;
  /** The entry's path in the merged manifest (`tools.waitlist`, `objects.course.fields.x`). */
  merged: string;
  /** Its path as written (`parts.waitlist.tools.waitlist`). */
  declared: string;
}

/** A problem `mergeParts` met: a part names a document union that is not there. */
export interface PartMergeIssue {
  path: string;
  message: string;
}

/** The local name of one of `manifest`'s own objects that `target` names, or null. */
function ownObject(manifest: ExtensionManifest, target: string): string | null {
  const local = target.startsWith(`${manifest.id}.`)
    ? target.slice(manifest.id.length + 1)
    : target;
  return !local.includes(".") && Object.hasOwn(manifest.objects, local) ? local : null;
}

const KEYED = [
  "tools",
  "views",
  "recordTabs",
  "recordPanels",
  "dashboards",
  "automations",
  "screens",
  "todayItems",
  "portal",
] as const;
const LISTS = ["grantable", "restricted"] as const;
const PERMISSION_LISTS = ["read", "write", "operations"] as const;

/**
 * `manifest` with the parts named in `names` merged in (the order given), and where each merged
 * entry came from. A name that is not a part is ignored. Pure: `manifest` is not changed.
 */
export function mergeParts(
  manifest: ExtensionManifest,
  names: readonly string[],
): { manifest: ExtensionManifest; origins: PartOrigin[]; issues: PartMergeIssue[] } {
  const m = clone(manifest) as ExtensionManifest;
  const origins: PartOrigin[] = [];
  const issues: PartMergeIssue[] = [];
  const record = (part: string, merged: string, declared: string) =>
    origins.push({ part, merged, declared: `parts.${part}.${declared}` });
  const appendTo = (
    part: string,
    list: string[],
    items: readonly string[],
    merged: string,
    declared: string,
  ) => {
    items.forEach((item, i) => {
      if (list.includes(item)) return;
      record(part, `${merged}.${list.length}`, `${declared}.${i}`);
      list.push(item);
    });
  };
  for (const name of names) {
    const part = manifest.parts?.[name];
    if (!part) continue;
    // Fields: on one of its own objects, into that object's fields; else into `fields`.
    for (const [target, fields] of Object.entries(part.fields ?? {})) {
      const local = ownObject(m, target);
      for (const [field, spec] of Object.entries(fields)) {
        if (local) {
          const object = m.objects[local];
          if (!object) continue;
          // Its own object's declaration cannot list a field that is there only while the part is
          // on, so the field names the declaration (`readWith`) and joins it here, with the part.
          const { readWith, ...own } = clone(spec);
          object.fields[field] = own;
          record(name, `objects.${local}.fields.${field}`, `fields.${target}.${field}`);
          for (const key of readWith ?? []) {
            const read = object[key]?.read;
            if (!read) {
              issues.push({
                path: `parts.${name}.fields.${target}.${field}.readWith`,
                message: `${local} declares no ${key}: a field joins only a declaration its object has`,
              });
              continue;
            }
            appendTo(
              name,
              read,
              [field],
              `objects.${local}.${key}.read`,
              `fields.${target}.${field}.readWith`,
            );
          }
        } else {
          m.fields[target] = { ...(m.fields[target] ?? {}), [field]: clone(spec) };
          record(name, `fields.${target}.${field}`, `fields.${target}.${field}`);
        }
      }
    }
    for (const key of PERMISSION_LISTS) {
      appendTo(
        name,
        m.permissions[key],
        part.permissions?.[key] ?? [],
        `permissions.${key}`,
        `permissions.${key}`,
      );
    }
    for (const key of LISTS) {
      if (!part[key]?.length) continue;
      const list = [...(m[key] ?? [])];
      appendTo(name, list, part[key] ?? [], key, key);
      m[key] = list;
    }
    for (const [permission, label] of Object.entries(part.grantableLabels ?? {})) {
      m.grantableLabels = { ...(m.grantableLabels ?? {}), [permission]: label };
      record(name, `grantableLabels.${permission}`, `grantableLabels.${permission}`);
    }
    for (const [key, role] of Object.entries(part.roles ?? {})) {
      const base = m.roles[key];
      if (base) {
        appendTo(
          name,
          base.permissions,
          role.permissions ?? [],
          `roles.${key}.permissions`,
          `roles.${key}.permissions`,
        );
        appendTo(name, base.read, role.read ?? [], `roles.${key}.read`, `roles.${key}.read`);
      } else {
        m.roles[key] = {
          permissions: [],
          read: [],
          ...clone(role),
        } as ExtensionManifest["roles"][string];
        record(name, `roles.${key}`, `roles.${key}`);
      }
    }
    for (const key of KEYED) {
      const entries = Object.entries(part[key] ?? {});
      if (!entries.length) continue;
      const into = { ...((m[key] as Record<string, unknown> | undefined) ?? {}) };
      for (const [entry, value] of entries) {
        into[entry] = clone(value);
        record(name, `${key}.${entry}`, `${key}.${entry}`);
      }
      (m as Record<string, unknown>)[key] = into;
    }
    for (const [ref, unions] of Object.entries(part.documentVariants ?? {})) {
      const [local, field] = ref.split(".");
      const at = `parts.${name}.documentVariants.${ref}`;
      const spec = local && field ? m.objects[local]?.fields[field] : undefined;
      if (spec?.type !== "document" || !spec.schema) {
        issues.push({
          path: at,
          message: `"${ref}" must be a document field of one of this pack's objects (<object>.<field>)`,
        });
        continue;
      }
      for (const [path, variants] of Object.entries(unions)) {
        const union = unionAt(spec.schema as unknown as DocumentShape, path);
        if (!union) {
          issues.push({
            path: `${at}.${path}`,
            message: `"${path}" is not a union of ${ref}'s schema: name its fields from the root, through arrays`,
          });
          continue;
        }
        for (const [variant, node] of Object.entries(variants)) {
          if (Object.hasOwn(union.variants, variant)) {
            issues.push({
              path: `${at}.${path}.${variant}`,
              message: `The union at "${path}" already has a variant "${variant}"`,
            });
            continue;
          }
          union.variants[variant] = clone(node) as unknown as DocumentNode;
        }
      }
      record(name, `objects.${local}.fields.${field}.schema`, `documentVariants.${ref}`);
    }
  }
  return { manifest: m, origins, issues };
}

interface DocumentShape {
  root: DocumentNode;
  defs?: Record<string, DocumentNode>;
}

/** The union at `path` (field names from the root, through arrays and definitions), or null. */
function unionAt(
  schema: DocumentShape,
  path: string,
): { variants: Record<string, DocumentNode> } | null {
  const through = (node: DocumentNode | undefined): DocumentNode | undefined => {
    let at = node;
    for (let i = 0; at && i < 10; i += 1) {
      if (at.type === "array") at = at.of as DocumentNode;
      else if (at.type === "use") at = schema.defs?.[at.def];
      else break;
    }
    return at;
  };
  let node = through(schema.root);
  for (const segment of path.split(".")) {
    if (node?.type !== "object") return null;
    node = through(node.fields[segment] as DocumentNode | undefined);
  }
  return node?.type === "union" ? (node as { variants: Record<string, DocumentNode> }) : null;
}

/**
 * The parts' own shape (beyond the schema): names, `needs` and `switchable`, and that nothing a
 * part adds is already the pack's or another part's. Contents are checked by merging each part
 * and running the contract check over the result (`validateManifest`).
 */
export function partIssues(manifest: ExtensionManifest): PartMergeIssue[] {
  const issues: PartMergeIssue[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  const requires = manifest.requires ?? [];
  /** Who declared each name, by kind: "the pack" or a part. */
  const declared = new Map<string, string>();
  const claim = (kind: string, key: string, by: string, path: string) => {
    const was = declared.get(`${kind}|${key}`);
    if (was) {
      add(
        path,
        `${was === "the pack" ? "The pack" : `Part "${was}"`} already declares ${kind} "${key}": a name is declared once in a pack`,
      );
    } else declared.set(`${kind}|${key}`, by);
  };
  for (const [name, object] of Object.entries(manifest.objects)) {
    for (const field of Object.keys(object.fields))
      claim("the field", `${manifest.id}.${name}.${field}`, "the pack", "");
  }
  for (const [target, fields] of Object.entries(manifest.fields)) {
    for (const field of Object.keys(fields))
      claim("the field", `${target}.${field}`, "the pack", "");
  }
  for (const key of KEYED) {
    for (const entry of Object.keys((manifest[key] as Record<string, unknown> | undefined) ?? {})) {
      claim(KIND[key], entry, "the pack", "");
    }
  }
  for (const role of Object.keys(manifest.roles)) claim("the role", role, "the pack", "");
  for (const [name, part] of Object.entries(manifest.parts ?? {})) {
    const at = `parts.${name}`;
    if (!PART_NAME_RE.test(name)) {
      add(at, `Part name "${name}" must be camelCase letters and digits, starting lowercase`);
    }
    const needs = part.needs ?? [];
    needs.forEach((id, i) => {
      const path = `${at}.needs.${i}`;
      if (!EXTENSION_ID_RE.test(id)) add(path, `"${id}" is not an extension id`);
      else if (id === manifest.id)
        add(path, "A part of a pack is always with it: name other packs");
      else if (requires.includes(id)) {
        add(
          path,
          `The pack requires ${id}, so it is always installed: put this in the pack itself`,
        );
      } else if (needs.indexOf(id) !== i) add(path, `"${id}" is listed twice`);
    });
    if (needs.length > MAX_PART_NEEDS)
      add(`${at}.needs`, `A part needs at most ${MAX_PART_NEEDS} packs`);
    if (!needs.length && part.switchable !== true) {
      add(
        at,
        "A part is on beside the packs it `needs`, or when the product switches it on (`switchable: true`): give it one of them",
      );
    }
    for (const [target, fields] of Object.entries(part.fields ?? {})) {
      const local = ownObject(manifest, target);
      const full = local ? `${manifest.id}.${local}` : target;
      const foreign =
        !local &&
        !target.includes(".") &&
        !(CORE_OBJECT_NAMES as readonly string[]).includes(target);
      if (foreign) {
        add(
          `${at}.fields.${target}`,
          `"${target}" is neither an object of this pack nor <pack>.<object> nor a core object`,
        );
        continue;
      }
      for (const field of Object.keys(fields))
        claim("the field", `${full}.${field}`, name, `${at}.fields.${target}.${field}`);
    }
    for (const key of KEYED) {
      for (const entry of Object.keys(part[key] ?? {}))
        claim(KIND[key], entry, name, `${at}.${key}.${entry}`);
    }
    for (const [key, role] of Object.entries(part.roles ?? {})) {
      if (Object.hasOwn(manifest.roles, key)) {
        const extra = Object.keys(role).filter((k) => k !== "permissions" && k !== "read");
        if (extra.length) {
          add(
            `${at}.roles.${key}`,
            `On the pack's own role "${key}" a part adds only permissions and read, not ${extra.join(", ")}`,
          );
        }
        for (const list of ["permissions", "read"] as const) {
          (role[list] ?? []).forEach((item, i) => {
            if (manifest.roles[key]?.[list].includes(item)) {
              add(
                `${at}.roles.${key}.${list}.${i}`,
                `The role already holds "${item}": remove it here`,
              );
            }
          });
        }
      } else claim("the role", key, name, `${at}.roles.${key}`);
    }
    for (const list of PERMISSION_LISTS) {
      (part.permissions?.[list] ?? []).forEach((item, i) => {
        if (manifest.permissions[list].includes(item)) {
          add(
            `${at}.permissions.${list}.${i}`,
            `The pack's permissions already list "${item}": remove it here`,
          );
        }
      });
    }
    for (const list of LISTS) {
      (part[list] ?? []).forEach((item, i) => {
        if ((manifest[list] ?? []).includes(item)) {
          add(`${at}.${list}.${i}`, `The pack already lists "${item}": remove it here`);
        }
      });
    }
  }
  return issues;
}

const KIND: Record<(typeof KEYED)[number], string> = {
  tools: "the tool",
  views: "the view",
  recordTabs: "the record tab",
  recordPanels: "the record panel",
  dashboards: "the dashboard",
  automations: "the automation",
  screens: "the screen",
  todayItems: "the Today item",
  portal: "the section",
};

/** The path an issue in a merged manifest is reported at: the part's, where it came from one. */
export function declaredPath(origins: readonly PartOrigin[], path: string): string | null {
  let best: PartOrigin | null = null;
  for (const origin of origins) {
    if (path !== origin.merged && !path.startsWith(`${origin.merged}.`)) continue;
    if (!best || origin.merged.length > best.merged.length) best = origin;
  }
  return best ? `${best.declared}${path.slice(best.merged.length)}` : null;
}

/**
 * The tool `name` of a live extension, its own or a part's (the sandbox runs what the host asks
 * for: the host offers a part's tool only while the part is on).
 */
export function toolOf(
  extension: ExtensionSpec,
  name: string,
): ExtensionSpec["tools"] extends Record<string, infer T> | undefined ? T | undefined : never {
  if (extension.tools && Object.hasOwn(extension.tools, name)) return extension.tools[name];
  for (const part of Object.values(extension.parts ?? {})) {
    if (part.tools && Object.hasOwn(part.tools, name)) return part.tools[name];
  }
  return undefined;
}

/** The automation `name` of a live extension, its own or a part's. */
export function automationOf(extension: ExtensionSpec, name: string): AutomationSpec | undefined {
  if (extension.automations && Object.hasOwn(extension.automations, name)) {
    return extension.automations[name] as AutomationSpec;
  }
  for (const part of Object.values(extension.parts ?? {})) {
    if (part.automations && Object.hasOwn(part.automations, name)) {
      return part.automations[name] as AutomationSpec;
    }
  }
  return undefined;
}
