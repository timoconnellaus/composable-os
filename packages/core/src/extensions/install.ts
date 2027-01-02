// Checking and installing extensions (ADR 0025). `checkExtension` is `extension.check`;
// `installExtension` is the one path that makes a version live, used by extension.install,
// extension.rollback and (stage 3b) extension.approve. Both run inside an operation handler: the
// install's DDL, state rows and audit commit in the operation's single batch.

import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import {
  type ExtensionManifest,
  GATEKEEPER_MODULES,
  isDocumentType,
  type ManifestIssue,
  type PartsState,
  resolveParts,
  type TieredPack,
  tierIssues,
  tierOf,
  validateManifest,
  waitingPacks,
} from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { sameJson } from "../ai/sorted-json.ts";
import { allowanceHostIssues } from "../allowance/check.ts";
import { automationSyncStatements } from "../automations/registry.ts";
import { generationWrite } from "../content/cache.ts";
import { calendarEntryHostIssues } from "../customers/calendar-entry-check.ts";
import { dashboardSpecSchema } from "../dashboards/spec.ts";
import { ConfigError, ConflictError, ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { gatekeeperNotOffered } from "../integrations/catalogue.ts";
import { notifyStatements } from "../notifications/send.ts";
import type { HandlerContext } from "../operation.ts";
import { schemaObjectNames } from "../operations/query.ts";
import { type RolePack, rolePartProblems } from "../pack-roles.ts";
import { CORE_PERMISSION_NAMESPACES } from "../principals.ts";
import { inProductWords } from "../product.ts";
import { followsHostIssues } from "../records/follows.ts";
import { noPublishedMediaWrite, republishedMediaWrites } from "../records/publish.ts";
import { routineMailAvailableNotice } from "../routine-mail/index.ts";
import { todayItemSqlIssues } from "../today/declaration.ts";
import { hasAccessSourceKind } from "../visibility/access.ts";
// The host's own kinds of access source register themselves when loaded: loaded here too, so the
// install check (and `cos ext check`, which bundles it alone) knows them (ADR 0488).
import "../subscriptions/access.ts";
import type { EvaluateResult, ExtensionHost, SourceIssue } from "./host.ts";
import { CORE_TARGETS, isCoreTarget } from "./naming.ts";
import {
  planReconcile,
  type ReconcileIssue,
  type ReconcilePlan,
  type SchemaChange,
} from "./reconciler.ts";
import { buildRegistry, coreFormulaFields, loadSchemaState, type SchemaState } from "./schema.ts";

/** One problem `extension.check` found, in a shape a model can act on. */
export interface CheckIssue {
  /** Which check found it. */
  stage: "typecheck" | "contract" | "formula" | "reconcile";
  code: string;
  /** Where: a file path for source issues, a manifest path otherwise. */
  path: string;
  message: string;
  suggestion?: string;
  span?: { start: number; end: number };
}

export interface CheckResult {
  ok: boolean;
  issues: CheckIssue[];
  manifest: ExtensionManifest | null;
  /** The dry-run reconcile: DDL in order and the schema changes it makes. */
  plan: { ddl: string[]; changes: SchemaChange[] } | null;
}

export function requireHost(ctx: HandlerContext): ExtensionHost {
  if (!ctx.extensionHost) {
    throw new ConfigError("The extension runtime is not available to this caller");
  }
  return ctx.extensionHost;
}

function fromSource(issue: SourceIssue): CheckIssue {
  return { stage: "typecheck", code: issue.code, path: issue.path, message: issue.message };
}

function fromManifest(issue: ManifestIssue): CheckIssue {
  return {
    stage: issue.code === "contract" ? "contract" : "formula",
    code: issue.code,
    path: issue.path,
    message: issue.message,
    ...(issue.span ? { span: issue.span } : {}),
  };
}

function fromReconcile(issue: ReconcileIssue): CheckIssue {
  return {
    stage: issue.code === "formula" ? "formula" : "reconcile",
    code: issue.code,
    path: issue.path,
    message: issue.message,
    ...(issue.suggestion ? { suggestion: issue.suggestion } : {}),
  };
}

/**
 * Validates an evaluated manifest for extension `id` and dry-runs its reconcile. Pure apart from
 * reading state.
 */
export async function checkManifest(
  db: Kysely<CoreDatabase>,
  id: string,
  rawManifest: unknown,
  now: string,
  options: CheckOptions = {},
): Promise<{
  issues: CheckIssue[];
  /** What is live: the declaration with the parts that are on merged in (stage 78 step 5). */
  manifest: ExtensionManifest | null;
  /** The manifest as declared, parts and all. */
  declared: ExtensionManifest | null;
  /** The declared parts that are on. */
  on: string[];
  plan: ReconcilePlan | null;
}> {
  const knownObjects = [
    ...listObjects()
      .map((o) => o.name)
      .filter((name) => name.includes(".") && !name.startsWith(`${id}.`)),
    ...(options.knownObjects ?? []),
  ];
  const active = options.active ?? (await activeExtensions(db, options.installed));
  const { manifest: declared, issues } = validateManifest(rawManifest, {
    knownObjects,
    packs: [...active],
    reservedIds: CORE_PERMISSION_NAMESPACES,
    baseFields: (object) => (isCoreTarget(object) ? coreFormulaFields(object) : {}),
  });
  // Declared parts (stage 78 step 5, ADR 1130): what is checked from here on, reconciled and
  // stored is the declaration with the parts that are on merged in.
  const state: PartsState = {
    active: (pack) => active.has(pack),
    features:
      options.features === "all"
        ? Object.entries(declared?.parts ?? {})
            .filter(([, part]) => part.switchable)
            .map(([name]) => name)
        : (options.features ?? []),
  };
  const resolved = declared ? resolveParts(declared, state) : null;
  const manifest = resolved?.manifest ?? null;
  const on = resolved?.on ?? [];
  const all = issues.map(fromManifest);
  // Shipped dashboards (ADR 0103) must be valid dashboard specs; their SQL runs through the
  // query.sql guards when shown (the views it reads may not exist until this install).
  for (const [name, dashboard] of Object.entries(manifest?.dashboards ?? {})) {
    const parsed = dashboardSpecSchema.safeParse(dashboard);
    if (!parsed.success) {
      for (const issue of parsed.error.issues.slice(0, 10)) {
        all.push({
          stage: "contract",
          code: "contract",
          path: `dashboards.${name}.${issue.path.join(".")}`,
          message: issue.message,
        });
      }
    }
  }
  // A Today item's SQL follows the widget rules (stage 60, ADR 0870): checked here, where the SQL
  // guards are, against what is installed and the views this install creates.
  if (manifest?.todayItems && Object.keys(manifest.todayItems).length) {
    for (const issue of todayItemSqlIssues(manifest, await schemaObjectNames(db))) {
      all.push({ stage: "contract", code: "contract", path: issue.path, message: issue.message });
    }
  }
  // Who an extension opens the host to is never AI-configurable (ADR 0402): a runtime extension,
  // written in the workspace, may not open a tool or show an object to anyone but staff.
  if (manifest && options.source === "runtime") all.push(...outsideDeclarations(manifest));
  // A gatekeeper module the host does not offer (stage 73 step 7): its calls would all be
  // refused, so the extension is told now, at its check and install.
  if (manifest && options.offeredGatekeepers) {
    all.push(...(await unofferedModules(manifest, options.offeredGatekeepers)));
  }
  // A field read with another object's declaration (`readWith`, ADR 0402 amended 2026-12-22)
  // needs that object installed with the declaration it names, and a signedIn on an object with
  // its own customer reads only what customer.read lists, which a field another extension adds
  // never is: each would make every customer read of the object fail, so it is refused here.
  if (manifest) all.push(...readWithIssues(manifest));
  // The extensions it requires must be installed and on (stage 42, ADR 0478): Programs
  // needs Bookings. A missing one is named, never assumed, and named first: without it, what the
  // extension names of it is unknown too.
  const raw = (rawManifest as { requires?: unknown } | null)?.requires;
  const required = Array.isArray(raw)
    ? raw.filter((r): r is string => typeof r === "string").slice(0, 10)
    : [];
  if (required.length) {
    const present = new Set(
      (
        await db
          .selectFrom("core_extensions")
          .select("id")
          .where("id", "in", required)
          .where("status", "=", "active")
          .execute()
      ).map((r) => r.id),
    );
    for (const id of options.installed ?? []) present.add(id);
    required.forEach((id, i) => {
      if (!present.has(id)) {
        all.unshift({
          stage: "contract",
          code: "contract",
          path: `requires.${i}`,
          message: `This extension requires the ${id} extension, which is not installed and on here`,
        });
      }
    });
  }
  // The tier rule (ADR 0980, stage 78 step 4): a general pack requires no domain pack and names a
  // domain pack's object only inside a part that needs it. Against what is installed and on here,
  // and the packs `cos ext check` installed beside it. Read on the declaration, where a part
  // that needs the domain pack is still a part (stage 78 step 5), not on what is live.
  if (declared && tierOf(declared) === "general") {
    for (const issue of tierIssues(declared, await tieredPacks(db, options.beside ?? []))) {
      all.push({ stage: "contract", code: "contract", path: issue.path, message: issue.message });
    }
  }
  // An allowance declaration against what is installed (ADR 0494): another extension's spender
  // must let this holder pay, and fields one relation away must exist with the right type.
  if (manifest) {
    for (const issue of allowanceHostIssues(manifest)) {
      all.push({ stage: "contract", code: "contract", path: issue.path, message: issue.message });
    }
  }
  // A calendar entry's paths into another extension's objects (ADR 0891): each field on the way
  // one the customer reads.
  if (manifest) {
    for (const issue of calendarEntryHostIssues(manifest)) {
      all.push({ stage: "contract", code: "contract", path: issue.path, message: issue.message });
    }
  }
  // A cascade across extensions against what is installed (ADR 0841): the parent's states, and
  // on an upgrade of the parent's extension, what the installed followers follow.
  if (manifest) {
    for (const issue of followsHostIssues(manifest)) {
      all.push({ stage: "contract", code: "contract", path: issue.path, message: issue.message });
    }
  }
  // A source of access of a kind the host does not provide gives no one access (ADR 0477).
  for (const [name, object] of Object.entries(manifest?.objects ?? {})) {
    (object.access?.sources ?? []).forEach((source, i) => {
      if ("kind" in source && source.kind !== undefined && !hasAccessSourceKind(source.kind)) {
        all.push({
          stage: "contract",
          code: "contract",
          path: `objects.${name}.access.sources.${i}.kind`,
          message: `The host provides no source of access of kind "${source.kind}"`,
        });
      }
    });
  }
  if (manifest && manifest.id !== id) {
    all.push({
      stage: "contract",
      code: "contract",
      path: "id",
      message: `The extension declares id "${manifest.id}" but is installed as "${id}"`,
    });
  }
  // Its roles with the packs beside it (ADR 0990, review of #571): one label, one role, and no
  // part whose tools reach what another part of the same role limits. Against what is installed
  // and on here, and the packs `cos ext check` found beside it.
  if (manifest && Object.keys(manifest.roles ?? {}).length && options.source !== "runtime") {
    all.push(...(await roleIssues(db, manifest, options.peers ?? [])));
  }
  if (!manifest || all.length) return { issues: all, manifest, declared, on, plan: null };
  const plan = await planReconcile(db, manifest, {
    now,
    ...(options.current ? { current: options.current } : {}),
  });
  return { issues: plan.issues.map(fromReconcile), manifest, declared, on, plan };
}

/** The extensions installed and on, and `also` (those `cos ext check` installed before it). */
async function activeExtensions(
  db: Kysely<CoreDatabase>,
  also: readonly string[] = [],
): Promise<Set<string>> {
  const rows = await db
    .selectFrom("core_extensions")
    .select("id")
    .where("status", "=", "active")
    .execute();
  return new Set([...rows.map((r) => r.id), ...also]);
}

/** What kind of extension is being checked. `runtime`: written in the workspace, by AI or by hand. */
export interface CheckOptions {
  source?: "shipped" | "runtime";
  /**
   * Extensions to count as installed for `requires` (stage 42): the ones `cos ext check` has
   * reconciled into its local database before this one. A deployment's check reads
   * core_extensions.
   */
  installed?: readonly string[];
  /**
   * Packs beside it, with their tiers and objects, for the tier rule (ADR 0980), as well as the
   * installed ones: `cos ext check` passes the ones it installed before this one.
   */
  beside?: readonly TieredPack[];
  /**
   * Packs beside it to check its roles with (ADR 0990), as well as the installed ones:
   * `cos ext check` passes its sibling packs that declare roles.
   */
  peers?: readonly RolePack[];
  /**
   * The switchable parts the product turns on for it (stage 78 step 5), or `all`: `cos ext
   * check` checks every part whose packs are beside it. Default none.
   */
  features?: readonly string[] | "all";
  /**
   * The extensions installed and on, when the caller knows them better than the table: a pack
   * installed or disabled earlier in the same batch. Default core_extensions and `installed`.
   */
  active?: ReadonlySet<string>;
  /** Objects known beside the registry's: those of a pack installed earlier in the same batch. */
  knownObjects?: readonly string[];
  /** The schema state to plan from, when an earlier plan in the same batch changes it. */
  current?: SchemaState;
  /**
   * The gatekeepers offered here (stage 73 step 7, `IntegrationRuntime.availableVendors`), read
   * only when the manifest declares a gatekeeper module: one it declares that is not offered is
   * an issue. Absent: not checked (`cos ext check`, which has no host).
   */
  offeredGatekeepers?: () => Promise<readonly string[]>;
}

/** Declared `codemode:<gatekeeper>` modules the host does not offer (stage 73 step 7). */
async function unofferedModules(
  manifest: ExtensionManifest,
  offered: () => Promise<readonly string[]>,
): Promise<CheckIssue[]> {
  const declared = manifest.permissions.modules
    .map((module, i) => ({ module: String(module), i }))
    .filter(({ module }) => (GATEKEEPER_MODULES as readonly string[]).includes(module));
  if (!declared.length) return [];
  const available = new Set(await offered());
  return declared
    .filter(({ module }) => !available.has(module))
    .map(({ module, i }) => ({
      stage: "contract" as const,
      code: "not_offered",
      path: `permissions.modules.${i}`,
      message: `${gatekeeperNotOffered(module)}. Remove "${module}" from permissions.modules.`,
    }));
}

/** The gatekeepers `ctx`'s host offers, when it has an integration runtime (stage 73 step 7). */
function offeredBy(ctx: HandlerContext): CheckOptions["offeredGatekeepers"] {
  const integrations = ctx.integrations;
  return integrations ? () => integrations.availableVendors() : undefined;
}

/** The installed, active extensions' tiers and objects, and `beside` (which wins on an id). */
async function tieredPacks(
  db: Kysely<CoreDatabase>,
  beside: readonly TieredPack[],
): Promise<TieredPack[]> {
  const rows = await db
    .selectFrom("core_extensions")
    .select(["id", "manifest"])
    .where("status", "=", "active")
    .execute();
  const packs = new Map<string, TieredPack>();
  for (const row of rows) {
    try {
      const parsed = jsonColumn(row.manifest) as { objects?: Record<string, unknown> };
      packs.set(row.id, {
        id: row.id,
        tier: tierOf(parsed),
        objects: Object.keys(parsed.objects ?? {}),
      });
    } catch {
      // A manifest that does not parse declares no tier.
    }
  }
  for (const pack of beside) packs.set(pack.id, pack);
  return [...packs.values()];
}

/** The pack's roles against the installed, active, shipped packs and `peers` (rolePartProblems). */
async function roleIssues(
  db: Kysely<CoreDatabase>,
  manifest: ExtensionManifest,
  peers: readonly RolePack[],
): Promise<CheckIssue[]> {
  const rows = await db
    .selectFrom("core_extensions")
    .select(["id", "manifest"])
    .where("status", "=", "active")
    .where("source", "=", "shipped")
    .where("id", "<>", manifest.id)
    .execute();
  const installed = rows.flatMap((row): RolePack[] => {
    try {
      const parsed = jsonColumn(row.manifest) as RolePack;
      return parsed.roles ? [{ ...parsed, id: row.id }] : [];
    } catch {
      return [];
    }
  });
  const others = new Map<string, RolePack>();
  for (const pack of [...installed, ...peers])
    if (pack.id !== manifest.id) others.set(pack.id, pack);
  return rolePartProblems([manifest, ...others.values()])
    .filter((p) => p.pack === manifest.id)
    .map((p) => ({
      stage: "contract" as const,
      code: "contract",
      path: p.path,
      message: p.message,
    }));
}

/**
 * The shared inbox's operations: `inbox.*`, `conversation.*`, `message.*` (ADR 0740) and
 * `savedReply.*` (ADR 0749).
 */
const INBOX_OPERATION = /^(?:inbox|conversation|message|savedReply)\./;

/** Issues for everything in `manifest` that opens the host to customers or the public. */
/** What a field's `readWith` names that the object it joins does not hold up. */
function readWithIssues(manifest: ExtensionManifest): CheckIssue[] {
  const issues: CheckIssue[] = [];
  for (const [target, fields] of Object.entries(manifest.fields ?? {})) {
    for (const [local, field] of Object.entries(fields)) {
      if (!field.readWith?.length) continue;
      const path = `fields.${target}.${local}.readWith`;
      const object = getObject(target);
      if (!object) continue; // Not installed here: the contract's knownObjects names it.
      for (const key of field.readWith) {
        if (!object[key]) {
          issues.push({
            stage: "contract",
            code: "contract",
            path,
            message: `${target} declares no ${key}: nothing reads this field with it`,
          });
        } else if (key === "signedIn" && object.customer) {
          issues.push({
            stage: "contract",
            code: "contract",
            path,
            message: `${target} declares a customer, whose customer.read cannot list a field another extension adds: read it with customerVia, or not at all`,
          });
        }
      }
    }
  }
  return issues;
}

function outsideDeclarations(manifest: ExtensionManifest): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const why =
    "Only a shipped extension, or one in the org's own repository, can do that: it is a " +
    "reviewed change. Remove it, or move the extension out of the workspace.";
  // Another extension's tool runs with that extension's own permissions (ADR 0478): calling one
  // is a reviewed change, so code written in the app may not list one.
  manifest.permissions.operations.forEach((operation, i) => {
    if (operation.startsWith("x.")) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `permissions.operations.${i}`,
        message: `A runtime extension cannot call another extension's tool (${operation}). ${why}`,
      });
    }
    // The shared inbox holds people's messages (health and family matters arrive there) and staff
    // notes (stage 36, ADR 0740): only reviewed pack code reads or works it.
    if (INBOX_OPERATION.test(operation)) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `permissions.operations.${i}`,
        message: `A runtime extension cannot read or work the shared inbox (${operation}). ${why}`,
      });
    }
    // A restricted value is read by reviewed pack code only (stage 54, ADR 0811).
    if (operation === "record.readRestricted") {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `permissions.operations.${i}`,
        message: `A runtime extension cannot read restricted fields (${operation}). ${why}`,
      });
    }
    // A customer's acceptance of a record, on the business's phone or the office's record of their
    // word (stage 39 step 4, ADR 0753): only reviewed pack code starts or records one.
    if (operation === "agreement.record.handover" || operation === "agreement.record.office") {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `permissions.operations.${i}`,
        message: `A runtime extension cannot ask for or record a customer's acceptance (${operation}). ${why}`,
      });
    }
    // Which card reached which step lines up texts nobody presses Send on (stage 103, ADR
    // 1370): only reviewed pack code says so.
    if (operation === "followUp.start" || operation === "followUp.stop") {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `permissions.operations.${i}`,
        message: `A runtime extension cannot start or stop follow-ups (${operation}). ${why}`,
      });
    }
    // A health mark is health information (stage 44, ADR 0643): only reviewed pack code asks.
    if (
      operation === "agreement.listHealthNotes" ||
      operation === "care.listMarks" ||
      operation === "person.careOnList"
    ) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `permissions.operations.${i}`,
        message: `A runtime extension cannot read health notes or care details (${operation}). ${why}`,
      });
    }
    // Who owes money and whose birthday it is, beside the names on a list (stage 173, ADR 2334).
    if (operation === "person.listMarks") {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `permissions.operations.${i}`,
        message: `A runtime extension cannot read the marks on a list (${operation}). ${why}`,
      });
    }
  });
  for (const [name, tool] of Object.entries(manifest.tools)) {
    const open = (tool.audiences ?? []).filter((audience) => audience !== "staff");
    if (open.length || tool.customerFields) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `tools.${name}.audiences`,
        message: `A runtime extension cannot open a tool to ${open.join(" or ") || "customer"} callers. ${why}`,
      });
    }
  }
  // Following another extension's record puts this extension's moves in that extension's batch,
  // where a refusal fails its move (ADR 0841): a reviewed change, like calling its tools.
  for (const [name, object] of Object.entries(manifest.objects)) {
    const f = object.states?.follows;
    const to = f ? object.fields[f.relation]?.to : undefined;
    if (to?.includes(".") && !to.startsWith(`${manifest.id}.`)) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.states.follows`,
        message: `A runtime extension cannot follow another extension's ${to}. ${why}`,
      });
    }
  }
  // A role changes what a staff account may do, and a tool's permission is what a role holds
  // (ADR 0436): identity and access are not something code written in the app may declare.
  for (const [name, tool] of Object.entries(manifest.tools)) {
    if (tool.permission) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `tools.${name}.permission`,
        message: `A runtime extension cannot declare a permission for a staff role. ${why}`,
      });
    }
  }
  // Who may call a tool beyond its role and grants (ADR 0652) is access too: a tool open to every
  // staff account, pack roles included, or one held to a core permission.
  for (const [name, tool] of Object.entries(manifest.tools)) {
    if (tool.anyStaff || tool.corePermission !== undefined) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `tools.${name}.${tool.anyStaff ? "anyStaff" : "corePermission"}`,
        message: `A runtime extension cannot open a tool to every staff account or hold it to a core permission. ${why}`,
      });
    }
  }
  // What the host keeps of a tool's answer is the audit trail's (ADR 0628): only reviewed pack
  // code may keep part of it out.
  for (const [name, tool] of Object.entries(manifest.tools)) {
    if (tool.redactResult?.length) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `tools.${name}.redactResult`,
        message: `A runtime extension cannot keep a tool's answer out of the audit log. ${why}`,
      });
    }
  }
  if (manifest.grantable?.length) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: "grantable",
      message: `A runtime extension cannot declare a permission an admin grants. ${why}`,
    });
  }
  // Who holds a restricted tool, and who rosters other people (ADRs 0625 and 0626), are access:
  // not something code written in the app may declare.
  if (manifest.restricted?.length) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: "restricted",
      message: `A runtime extension cannot declare a restricted permission. ${why}`,
    });
  }
  if (manifest.staffing) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: "staffing",
      message: `A runtime extension cannot declare who rosters other people. ${why}`,
    });
  }
  // A screen is code built into the admin (stage 47, ADR 0660): only a shipped pack's blocks,
  // reviewed in the repository, are. An extension written in the app never ships UI (ADR 0005).
  if (manifest.screens && Object.keys(manifest.screens).length) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: "screens",
      message: `A runtime extension cannot declare screens: only a shipped pack's blocks are built into the admin. ${why}`,
    });
  }
  // Today's items are shown to the business's owner and staff as the host's numbers (stage 60, ADR
  // 0870): only a shipped pack's, reviewed in the repository, are.
  if (manifest.todayItems && Object.keys(manifest.todayItems).length) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: "todayItems",
      message: `A runtime extension cannot declare Today items: only a shipped pack's numbers are on Today. ${why}`,
    });
  }
  // A section of My account is a shipped pack's blocks in the client's app and a host read over
  // its customers' records (stage 48, ADR 0710): reviewed in the repository, never app-written.
  if (manifest.portal && Object.keys(manifest.portal).length) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: "portal",
      message: `A runtime extension cannot declare sections of My account: only a shipped pack's blocks are. ${why}`,
    });
  }
  // Routine mail goes to members without a person's approval (ADR 0590): only a shipped
  // extension's declaration may say what it says, so code written in the app declares none and
  // gets no module to send it.
  for (const name of Object.keys(manifest.routineMail ?? {})) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: `routineMail.${name}`,
      message: `A runtime extension cannot declare routine mail. ${why}`,
    });
  }
  // A journey signal is recorded by the host in every write's batch and starts journeys that mail
  // members (stage 53, ADR 0802): only a shipped extension's reviewed declaration says what is one.
  for (const name of Object.keys(manifest.journeySignals ?? {})) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: `journeySignals.${name}`,
      message: `A runtime extension cannot declare journey signals. ${why}`,
    });
  }
  // A message blank says what of a record may be put in a message to a person (ADR 1471): only a
  // shipped extension's reviewed declaration says what one is.
  for (const name of Object.keys(manifest.messageBlanks ?? {})) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: `messageBlanks.${name}`,
      message: `A runtime extension cannot declare message blanks. ${why}`,
    });
  }
  // A measure is read in every rule's query by the host (stage 82, ADR 1020): only a shipped
  // pack's reviewed declaration says what one is. (A counted signal is a journey signal, above.)
  for (const name of Object.keys(manifest.measures ?? {})) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: `measures.${name}`,
      message: `A runtime extension cannot declare measures. ${why}`,
    });
  }
  manifest.permissions.modules.forEach((module, i) => {
    if (module === "routine-mail") {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `permissions.modules.${i}`,
        message: `A runtime extension cannot send routine mail. ${why}`,
      });
    }
  });
  for (const name of Object.keys(manifest.roles ?? {})) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: `roles.${name}`,
      message: `A runtime extension cannot declare a staff role. ${why}`,
    });
  }
  // A device role is standing authority on the business's own device (ADR 0781): identity and
  // access, so only a shipped pack's reviewed declaration says what one may do.
  for (const name of Object.keys(manifest.deviceRoles ?? {})) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: `deviceRoles.${name}`,
      message: `A runtime extension cannot declare a device role. ${why}`,
    });
  }
  // A screen view (ADR 1032) says what a TV on the wall may read as the business's own device:
  // a reviewed declaration, as a device role is.
  for (const name of Object.keys(manifest.screenViews ?? {})) {
    issues.push({
      stage: "contract",
      code: "outside_audience",
      path: `screenViews.${name}`,
      message: `A runtime extension cannot declare a screen view. ${why}`,
    });
  }
  // A field added to another extension's object that customers read with it (ADR 0402, amended
  // 2026-12-22): a reviewed change, as the declaration it joins is.
  for (const [target, fields] of Object.entries(manifest.fields ?? {})) {
    for (const [local, field] of Object.entries(fields)) {
      if (field.readWith?.length) {
        issues.push({
          stage: "contract",
          code: "outside_audience",
          path: `fields.${target}.${local}.readWith`,
          message: `A runtime extension cannot make a field of ${target} readable by customers. ${why}`,
        });
      }
    }
  }
  for (const [name, object] of Object.entries(manifest.objects)) {
    // Live topics (ADR 1030) say who hears that a record changed: a reviewed declaration, as a
    // device role is, never code written in the app.
    if (object.live?.length) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.live`,
        message: `A runtime extension cannot declare live fields. ${why}`,
      });
    }
    if (object.customer) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.customer`,
        message: `A runtime extension cannot make ${name} visible to customers. ${why}`,
      });
    }
    // Records the public may read (ADR 0438): a reviewed change, as a customer is.
    if (object.public) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.public`,
        message: `A runtime extension cannot make ${name} readable by the public. ${why}`,
      });
    }
    // Fields a customer reads through their own records (ADR 0439): a reviewed change too.
    if (object.customerVia) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.customerVia`,
        message: `A runtime extension cannot make ${name} readable by customers through their own records. ${why}`,
      });
    }
    // Who holds access to a record (ADR 0477): what a customer reads of it, a reviewed change too.
    if (object.access) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.access`,
        message: `A runtime extension cannot declare who holds access to ${name}. ${why}`,
      });
    }
    // Records every signed-in customer may read (ADR 0447): a reviewed change, as a customer is.
    if (object.signedIn) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.signedIn`,
        message: `A runtime extension cannot make ${name} readable by signed-in customers. ${why}`,
      });
    }
    // Selling to the public opens order.start to its records (ADR 0435): a reviewed change too.
    if (object.sellable) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.sellable`,
        message: `A runtime extension cannot make ${name} something customers and the public can buy. ${why}`,
      });
    }
    // Stock is sold to customers and the public from a ledger the host keeps (ADR 0680): a
    // reviewed change, as sellable is.
    if (object.stock) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.stock`,
        message: `A runtime extension cannot give ${name} stock the host sells from. ${why}`,
      });
    }
    // A state moving stock writes the host's ledger (ADR 0681): a reviewed change, as stock is.
    if (object.stockMoves) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.stockMoves`,
        message: `A runtime extension cannot make ${name}'s states move stock. ${why}`,
      });
    }
    // What a customer's private calendar feed shows (ADR 0891): a reviewed change, as what a
    // customer reads is.
    if (object.calendarEntry) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.calendarEntry`,
        message: `A runtime extension cannot put ${name} in customers' calendar feeds. ${why}`,
      });
    }
    // What people read of each other's (ADR 2090): a reviewed change, as what a customer reads is.
    if (object.circle) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.circle`,
        message: `A runtime extension cannot let customers read each other's ${name} records. ${why}`,
      });
    }
    // What a person did counted for others to see (ADR 2440): a reviewed change too.
    if (object.tally) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.tally`,
        message: `A runtime extension cannot show customers how others in ${name} are doing. ${why}`,
      });
    }
    // What a customer is given of a record they may not read (ADR 2141): a reviewed change too.
    if (object.gives) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.gives`,
        message: `A runtime extension cannot give customers what ${name} keeps for them. ${why}`,
      });
    }
    // Who may be booked, and staff's way past a refusal (ADR 2060): a reviewed change.
    if (object.personRules) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.personRules`,
        message: `A runtime extension cannot say that ${name} books a person. ${why}`,
      });
    }
    // What missing something costs, and who it stops (ADR 2240): a reviewed change.
    if (object.cancelRule) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.cancelRule`,
        message: `A runtime extension cannot charge people for missing ${name}. ${why}`,
      });
    }
    // Who works when feeds pay, and claims staff accounts' time (ADR 0621): a reviewed change.
    if (object.staffed) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.staffed`,
        message: `A runtime extension cannot declare ${name} a shift staff work. ${why}`,
      });
    }
    // Time recorded against a record feeds pay and is a staff record (ADR 0850): a reviewed change.
    if (object.workedOn) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.workedOn`,
        message: `A runtime extension cannot declare ${name} something staff record their time against. ${why}`,
      });
    }
    // Lines an invoice takes write invoices and bill customers (ADR 0757): a reviewed change.
    if (object.billable) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.billable`,
        message: `A runtime extension cannot declare ${name} lines an invoice takes. ${why}`,
      });
    }
    // A customer's acceptance written on a record, and its lines approved to bill (ADR 1850).
    if (object.quoted) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.quoted`,
        message: `A runtime extension cannot declare what a customer accepting a quote changes on ${name}. ${why}`,
      });
    }
    // Who looks after whom opens a pack role's reach to a Person's records (ADRs 0831, 0889).
    if (object.team) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.team`,
        message: `A runtime extension cannot declare who on the staff looks after the People ${name} is about. ${why}`,
      });
    }
    // Which staff read a customer's records is access (ADR 2030).
    if (object.customer?.private !== undefined) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.customer.private`,
        message: `A runtime extension cannot declare who on the staff reads ${name}. ${why}`,
      });
    }
    // The public-write door (ADR 0720): what the public may create is a reviewed change.
    if (object.intake) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.intake`,
        message: `A runtime extension cannot open ${name} to the public's answers. ${why}`,
      });
    }
    // Who ticks what is a staff record, read by the person and rosterers only (ADR 0650).
    if (object.checklists) {
      issues.push({
        stage: "contract",
        code: "outside_audience",
        path: `objects.${name}.checklists`,
        message: `A runtime extension cannot give ${name} a checklist staff tick off. ${why}`,
      });
    }
  }
  return issues;
}

/**
 * The check itself, given what evaluating the source returned: source issues (typecheck, imports,
 * syntax) as they are, otherwise contract, formulas, automations and the dry-run reconcile against
 * `db`. `extension.check` calls it with the sandbox's evaluation and the deployment's database;
 * `cos ext check` calls it with its own evaluation and an empty local database (ADR 0405). The
 * field registry must be current for `db` (`refreshSchemaRegistry`).
 */
export async function checkEvaluated(
  db: Kysely<CoreDatabase>,
  id: string,
  evaluated: EvaluateResult,
  now: string,
  options: CheckOptions = {},
): Promise<CheckResult> {
  if (!evaluated.ok) {
    return { ok: false, issues: evaluated.issues.map(fromSource), manifest: null, plan: null };
  }
  const { issues, manifest, plan } = await checkManifest(db, id, evaluated.manifest, now, {
    ...options,
    // Unless told, the switchable parts this deployment turned on for it (stage 78 step 5).
    features: options.features ?? (await storedFeatures(db, id)),
  });
  return {
    ok: issues.length === 0,
    issues,
    manifest,
    plan: plan ? { ddl: plan.ddl, changes: plan.changes } : null,
  };
}

/** The switchable parts the product turned on for an installed extension (stage 78 step 5). */
async function storedFeatures(db: Kysely<CoreDatabase>, id: string): Promise<string[]> {
  const row = await db
    .selectFrom("core_extensions")
    .select("features")
    .where("id", "=", id)
    .executeTakeFirst();
  return jsonList(row?.features);
}

/** A JSON array of strings from a column, or empty. */
function jsonList(text: unknown): string[] {
  try {
    const value = jsonColumn(text ?? "[]") as unknown;
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/** `extension.check`: typecheck (transpile + imports), contract, formulas, dry-run reconcile. */
export async function checkExtension(
  ctx: HandlerContext,
  input: { id: string; commit: string } | { id: string; files: Record<string, string> },
): Promise<CheckResult> {
  const host = requireHost(ctx);
  // What `extension.check` checks is always workspace source: a runtime extension.
  const offeredGatekeepers = offeredBy(ctx);
  return checkEvaluated(ctx.db, input.id, await host.evaluate(input), ctx.now, {
    source: "runtime",
    ...(offeredGatekeepers ? { offeredGatekeepers } : {}),
  });
}

export interface InstallResult {
  id: string;
  version: string;
  commit: string;
  source: "shipped" | "runtime";
  changes: SchemaChange[];
  /** False when this exact commit was already the installed version (nothing changed). */
  changed: boolean;
  /** The roles accounts already hold that this install adds a part to (ADR 0990). */
  roleJoins: RoleJoin[];
}

/**
 * A role this install adds a part to while accounts hold it (ADR 0990, review of #571): its
 * holders get what the pack's part gives as soon as it is installed, with no admin act. A person
 * installing it confirms each (`extension.install`'s `joins`).
 */
export interface RoleJoin {
  key: string;
  label: string;
  /** Live accounts holding the role, in any pack's spelling. */
  holders: number;
}

/** The roles `manifest` declares that the installed `previous` did not, and accounts hold. */
async function roleJoinsOf(
  db: Kysely<CoreDatabase>,
  manifest: ExtensionManifest,
  previous: { manifest: string; status: string } | undefined,
): Promise<RoleJoin[]> {
  let before: Record<string, unknown> = {};
  try {
    if (previous?.status === "active") {
      before = (jsonColumn(previous.manifest) as { roles?: Record<string, unknown> }).roles ?? {};
    }
  } catch {
    before = {};
  }
  const keys = Object.keys(manifest.roles ?? {}).filter((key) => !Object.hasOwn(before, key));
  if (!keys.length) return [];
  // By pack role, summed here by the role's key (what follows its first "."), which both
  // databases group alike.
  const rows = await db
    .selectFrom("core_user")
    .select("pack_role")
    .select((eb) => eb.fn.countAll<number>().as("holders"))
    .where("kind", "=", "human")
    .where("deactivated_at", "is", null)
    .where("pack_role", "is not", null)
    .groupBy("pack_role")
    .execute();
  const byKey = new Map<string, number>();
  for (const row of rows) {
    const role = row.pack_role ?? "";
    const roleKey = role.slice(role.indexOf(".") + 1);
    byKey.set(roleKey, (byKey.get(roleKey) ?? 0) + Number(row.holders));
  }
  return keys.flatMap((key) => {
    const holders = byKey.get(key) ?? 0;
    const label = inProductWords(manifest.roles?.[key]?.label ?? key);
    return holders > 0 ? [{ key, label, holders }] : [];
  });
}

function firstIssue(issues: CheckIssue[]): string {
  const first = issues[0];
  if (!first) return "";
  const more = issues.length > 1 ? ` (and ${issues.length - 1} more)` : "";
  return `: ${first.path}: ${first.message}${more}`;
}

/** The core_user id of an extension's principal (ADR 0025). */
export function extensionPrincipalId(id: string): string {
  return `extension:${id}`;
}

/**
 * Makes `commit` of extension `id` the live version: evaluates it in the sandbox, checks it,
 * and queues the reconcile DDL, the state rows and the principal on `ctx`'s batch. Throws
 * ValidationError (details.issues: CheckIssue[]) when the check fails. Stage 3b's
 * `extension.approve` calls this with the approved commit.
 */
export async function installExtension(
  ctx: HandlerContext,
  input: {
    id: string;
    commit: string;
    source: "shipped" | "runtime";
    /** Allow a shipped extension to become a runtime one (an approved eject, ADR 0041). */
    eject?: boolean;
    /**
     * A person's install (`extension.install`): the role keys they confirmed this install adds
     * a part to (ADR 0990). Absent: a deploy's own install, which a person already ran.
     */
    confirmedJoins?: readonly string[];
    /**
     * The switchable parts the product turns on for it (stage 78 step 5, stage 91's
     * `Product.features[id]`), as the host passes them. Absent: those it had.
     */
    features?: readonly string[];
  },
): Promise<InstallResult> {
  const host = requireHost(ctx);
  const existing = await ctx.db
    .selectFrom("core_extensions")
    .selectAll()
    .where("id", "=", input.id)
    .executeTakeFirst();
  const ejecting = input.eject && existing?.source === "shipped" && input.source === "runtime";
  if (existing && existing.source !== input.source && !ejecting) {
    throw new ValidationError(
      `${input.id} is already installed as a ${existing.source} extension`,
      { id: input.id },
    );
  }
  const evaluated = await host.evaluate({ id: input.id, commit: input.commit });
  if (!evaluated.ok) {
    const issues = evaluated.issues.map(fromSource);
    throw new ValidationError(`${input.id} failed its check${firstIssue(issues)}`, { issues });
  }
  const features = input.features ? [...input.features] : jsonList(existing?.features);
  const active = await activeExtensions(ctx.db);
  active.add(input.id);
  // A runtime extension is refused a gatekeeper module the host does not offer (stage 73 step
  // 7). A shipped pack is not: what is offered to a business changes with its settings (a sender
  // domain not yet verified), and its calls are refused at the call until then.
  const offeredGatekeepers = input.source === "runtime" ? offeredBy(ctx) : undefined;
  const current = await loadSchemaState(ctx.db);
  const { issues, manifest, declared, on, plan } = await checkManifest(
    ctx.db,
    input.id,
    evaluated.manifest,
    ctx.now,
    {
      source: input.source,
      features,
      active,
      current,
      ...(offeredGatekeepers ? { offeredGatekeepers } : {}),
    },
  );
  if (issues.length || !manifest || !plan) {
    throw new ValidationError(`${input.id} failed its check${firstIssue(issues)}`, { issues });
  }
  const roleJoins = await roleJoinsOf(ctx.db, manifest, existing);
  const unconfirmed = input.confirmedJoins
    ? roleJoins.filter((j) => !input.confirmedJoins?.includes(j.key))
    : [];
  if (unconfirmed.length) {
    throw new ConflictError(
      unconfirmed
        .map(
          (j) =>
            `Installing ${manifest.label ?? input.id} adds its part to the ${j.label} role, which ${j.holders} ${j.holders === 1 ? "account holds" : "accounts hold"}: ${j.holders === 1 ? "it gets" : "they get"} what ${manifest.label ?? input.id} gives a ${j.label.toLowerCase()} as soon as it is installed.`,
        )
        .join(" "),
      { rule: "role_join", joins: unconfirmed },
    );
  }
  const unchanged =
    existing?.commit_oid === input.commit &&
    existing.status === "active" &&
    plan.changes.length === 0 &&
    JSON.stringify(jsonList(existing.features)) === JSON.stringify(features) &&
    JSON.stringify(jsonList(existing.parts_on)) === JSON.stringify(on);
  if (unchanged) {
    return {
      id: input.id,
      version: manifest.version,
      commit: input.commit,
      source: input.source,
      changes: [],
      changed: false,
      roleJoins: [],
    };
  }

  const principal = extensionPrincipalId(input.id);
  const user = await ctx.db
    .selectFrom("core_user")
    .select("id")
    .where("id", "=", principal)
    .executeTakeFirst();
  if (!user) {
    ctx.write(
      ctx.db.insertInto("core_user").values({
        id: principal,
        name: manifest.label ?? input.id,
        email: `${input.id}@extensions.crm.invalid`,
        email_verified: 0,
        image: null,
        created_at: ctx.now,
        updated_at: ctx.now,
        role: "member",
        kind: "extension",
      }),
    );
  }
  ctx.write(...plan.statements);
  const installedBy = ctx.user.id === "system" ? null : ctx.user.id;
  const manifestJson = JSON.stringify(manifest);
  // The declaration is kept beside what is live only when it declares parts (stage 78 step 5).
  const declaredJson =
    declared?.parts && Object.keys(declared.parts).length ? JSON.stringify(declared) : null;
  const partsJson = {
    declared: declaredJson,
    declared_as_written: declaredJson,
    features: JSON.stringify(features),
    parts_on: JSON.stringify(on),
  };
  ctx.write(
    ctx.db
      .insertInto("core_extensions")
      .values({
        id: input.id,
        source: input.source,
        status: "active",
        status_reason: null,
        version: manifest.version,
        commit_oid: input.commit,
        last_good_commit: existing?.last_good_commit ?? null,
        manifest: manifestJson,
        failure_count: 0,
        user_id: principal,
        installed_at: ctx.now,
        installed_by: installedBy,
        updated_at: ctx.now,
        ...partsJson,
      })
      .onConflict((oc) =>
        oc.column("id").doUpdateSet({
          source: input.source,
          status: "active",
          status_reason: null,
          version: manifest.version,
          commit_oid: input.commit,
          manifest: manifestJson,
          failure_count: 0,
          updated_at: ctx.now,
          ...partsJson,
        }),
      ),
    ctx.db
      .insertInto("core_extension_versions")
      .values({
        extension_id: input.id,
        commit_oid: input.commit,
        version: manifest.version,
        manifest: manifestJson,
        installed_at: ctx.now,
        installed_by: installedBy,
      })
      .onConflict((oc) =>
        oc.columns(["extension_id", "commit_oid"]).doUpdateSet({ installed_at: ctx.now }),
      ),
  );
  // Routine mail (ADR 0590, D1): off until a human admin turns it on; the admins are told once.
  if (Object.keys(manifest.routineMail ?? {}).length) {
    ctx.write(
      ...(await routineMailAvailableNotice(ctx.db, input.id, manifest.label ?? input.id, ctx.now)),
    );
  }
  // Records filed under the main location on a host with more than one (ADR 0911): the admins
  // are told which and how many, so they move any that belong elsewhere (location.relocate).
  const filed = plan.changes.filter((c) => c.kind === "fill_main_location");
  if (filed.length) {
    const notice = await notifyStatements(
      ctx.db,
      {
        to: [{ role: "admin" }],
        type: "system.message",
        title: `${manifest.label ?? input.id}: existing records were filed under the main location`,
        body: filed.map((c) => c.detail).join(" "),
        dedupeKey: `location-fill:${input.id}:${input.commit}`,
        source: { actor: "system" },
      },
      ctx.now,
    );
    ctx.write(...notice.statements);
  }
  // The extension's automations join the registry (ADR 0130); enabled flags and pauses persist.
  ctx.write(
    ...automationSyncStatements(ctx.db, {
      extensionId: input.id,
      commit: input.commit,
      automations: manifest.automations ?? {},
      now: ctx.now,
    }),
  );
  if (existing) ctx.write(...(await documentSchemaWrites(ctx, input.id, current, plan.next)));
  // A pack that was not installed and on: the parts of others that wait for it turn on now.
  if (existing?.status !== "active") {
    await reconcileWaiting(ctx, {
      pack: input.id,
      active,
      current: plan.next,
      knownObjects: Object.keys(manifest.objects).map((local) => `${input.id}.${local}`),
    });
  }
  return {
    id: input.id,
    version: manifest.version,
    commit: input.commit,
    source: input.source,
    changes: plan.changes,
    changed: true,
    roleJoins,
  };
}

/**
 * Re-checks and reconciles every installed extension with a declared part that needs `pack`, now
 * that it is installed, enabled or disabled (stage 78 step 5, ADR 1130, amending ADR 0812): a part
 * that turns on is checked in full and its fields, tools, views and the rest go live; one that
 * turns off is hidden, its data kept. Queues the writes on `ctx`'s batch after what is already
 * there, each plan from the state the one before it leaves. Throws ValidationError, naming the
 * extension and its part, when one that turns on does not pass its check: the change that turned
 * it on is refused with it.
 */
export async function reconcileWaiting(
  ctx: HandlerContext,
  input: {
    pack: string;
    /** The extensions installed and on once this change is made. */
    active: ReadonlySet<string>;
    /** The schema state after the change, when it changes it (an install). */
    current?: SchemaState;
    /** Objects the change installs, not yet in the registry. */
    knownObjects?: readonly string[];
    /**
     * `pack` is being enabled: its own parts are resolved again too, since the packs they need may
     * have come or gone while it was off and was passed over here.
     */
    itself?: boolean;
  },
): Promise<void> {
  const rows = await ctx.db
    .selectFrom("core_extensions")
    .select([
      "id",
      "source",
      "commit_oid",
      "declared",
      "declared_as_written",
      "features",
      "parts_on",
    ])
    .where((eb) =>
      input.itself
        ? eb.or([eb("status", "=", "active"), eb("id", "=", input.pack)])
        : eb.and([eb("status", "=", "active"), eb("id", "<>", input.pack)]),
    )
    .where("declared", "is not", null)
    .orderBy("id")
    .execute();
  let current = input.current;
  for (const row of rows) {
    let declared: ExtensionManifest;
    try {
      declared = jsonColumn(
        (row.declared_as_written ?? row.declared) as string,
      ) as ExtensionManifest;
    } catch {
      continue;
    }
    if (row.id !== input.pack && !waitingPacks(declared).includes(input.pack)) continue;
    const features = jsonList(row.features);
    current ??= await loadSchemaState(ctx.db);
    const { issues, manifest, on, plan } = await checkManifest(ctx.db, row.id, declared, ctx.now, {
      source: row.source,
      features,
      active: input.active,
      ...(input.knownObjects ? { knownObjects: input.knownObjects } : {}),
      current,
    });
    const before = jsonList(row.parts_on);
    if (JSON.stringify(on) === JSON.stringify(before)) continue;
    const turned = on.filter((p) => !before.includes(p));
    if (issues.length || !manifest || !plan) {
      throw new ValidationError(
        `${row.id}'s ${turned.length === 1 ? "part" : "parts"} ${turned.join(", ") || "(none)"} ${turned.length === 1 ? "turns" : "turn"} on ${row.id === input.pack ? "with it" : `with ${input.pack}`} and ${turned.length === 1 ? "does" : "do"} not pass the check${firstIssue(issues)}`,
        { issues, extension: row.id },
      );
    }
    ctx.write(...plan.statements);
    ctx.write(
      ctx.db
        .updateTable("core_extensions")
        .set({
          manifest: JSON.stringify(manifest),
          parts_on: JSON.stringify(on),
          updated_at: ctx.now,
        })
        .where("id", "=", row.id),
      ...automationSyncStatements(ctx.db, {
        extensionId: row.id,
        commit: row.commit_oid,
        automations: manifest.automations ?? {},
        now: ctx.now,
      }),
    );
    ctx.write(...(await documentSchemaWrites(ctx, row.id, current, plan.next)));
    current = plan.next;
  }
}

/**
 * What follows a change to the schema of `id`'s published documents, `current` being the schema
 * before it and `next` after: a part that adds a kind to them (`documentVariants`) turning on or
 * off, or a version of the extension that adds, changes or drops one. The answers cached for the
 * public are of the documents as they were, so they are not read again; and what is published
 * already is read again for the media it shows now.
 */
async function documentSchemaWrites(
  ctx: HandlerContext,
  id: string,
  current: SchemaState,
  next: SchemaState,
) {
  const changed = next.objects.filter(
    (o) =>
      o.extensionId === id &&
      publishedDocuments(next, o.name) !== null &&
      // Never installed before: nothing of it is published.
      current.objects.some((was) => was.name === o.name) &&
      !sameJson(publishedDocuments(current, o.name), publishedDocuments(next, o.name)),
  );
  // Published before and keeping no versions now: what they showed is not shown any more.
  const ended = current.objects.filter(
    (o) =>
      o.extensionId === id &&
      publishedDocuments(current, o.name) !== null &&
      publishedDocuments(next, o.name) === null,
  );
  if (!changed.length && !ended.length) return [];
  const registry = buildRegistry(next);
  return [
    ...ended.map((o) => noPublishedMediaWrite(o.name)),
    ...[...changed, ...ended].map((o) => generationWrite(o.name, ctx.now)),
    ...(await republishedMediaWrites(
      ctx.db,
      changed.flatMap((o) => registry.get(o.name) ?? []),
    )),
  ];
}

/** The document fields a version of `name` keeps, with their schemas; null: it has no versions. */
function publishedDocuments(state: SchemaState, name: string): Record<string, unknown> | null {
  const object = state.objects.find((o) => o.name === name && o.status === "active");
  const content = object?.definition.publishable?.content;
  if (!object || !content) return null;
  return Object.fromEntries(
    state.fields
      .filter(
        (f) =>
          f.object === name &&
          f.extensionId === object.extensionId &&
          f.status === "active" &&
          isDocumentType(f.type) &&
          content.includes(f.localName),
      )
      .map((f) => [f.name, [f.type, f.definition.schema]]),
  );
}

export { CORE_TARGETS };
