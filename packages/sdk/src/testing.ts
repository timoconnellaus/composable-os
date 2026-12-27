// @composable-os/sdk/testing: unit-test an extension locally with in-memory host modules.
//
//   const host = createTestHost(extension, { records: { organisation: [{ id: "org_1", name: "Acme" }] } });
//   expect(host.issues).toEqual([]);
//   const out = await host.runTool("scoreOrganisation", { organisationId: "org_1" });
//   expect(host.calls).toContainEqual({ operation: "record.get", input: { ... } });
//
// The in-memory `ops` module enforces the extension's declared permissions with the host's rules
// (`checkGrant`) and implements the generic record operations over an in-memory store. Pass
// `operations` to fake anything else.
//
// Automations run in memory too, start to finish, without the Workflow:
//
//   const run = await host.runAutomation("wonOnboarding", { record: { object: "deals.deal", id: "d1" } });
//   expect(run.steps.map((s) => s.name)).toEqual(["createTasks", "notifyOwner", "wait", "notifyManager"]);
//   expect(run.notifications[0]?.userIds).toEqual(["usr_owner"]);
//
// `step.do` runs its function, `step.sleep` and `step.waitForEvent` return at once (recorded with
// how long they would wait; pass `events` for waitForEvent payloads), and every step name is held
// to the automation's declarations like the host does. Writes and notifications a step did not
// declare are listed in `undeclared`.
import {
  type AutomationContext,
  type AutomationEvent,
  type AutomationStepApi,
  type AutomationTestStep,
  durationMs,
  type NotificationSendInput,
  notificationInput,
} from "./automation.ts";
import { DEFAULT_WAIT_TIMEOUT, NOTIFY_OPERATION } from "./automation-check.ts";
import { type AiModule, type Extension, GATEKEEPER_MODULES, type StartedBy } from "./contract.ts";
import { validateDocument } from "./document.ts";
import {
  type DocumentRuleSpec,
  documentRuleApplies,
  documentRuleFaults,
} from "./document-rules.ts";
import type { ExtensionManifest, ManifestIssue, ValidateOptions } from "./manifest.ts";
import { CORE_OBJECT_NAMES, toManifest, validateManifest } from "./manifest.ts";
import { applyGlossary, glossaryInForce } from "./messages.ts";
import { automationOf, mergeParts } from "./parts.ts";
import { checkGrant } from "./permissions.ts";
import { documentMaxBytesOf, documentSchemaOf } from "./rich-text.ts";
import type { RoutineSendInput, RoutineSendResult } from "./routine-mail.ts";
import {
  buildContext,
  type RawHostModules,
  type RunResponse,
  runExtension,
  type Together,
} from "./runtime.ts";
import { guardedStateTools } from "./states.ts";

type Values = Record<string, unknown> & { id: string };
type OperationFake = (input: Record<string, unknown>) => unknown;

export interface TestHostOptions {
  /** Seed records by object name (`organisation`, `example.project`). */
  records?: Record<string, Values[]>;
  /** Fakes for operations the harness does not implement, by name. */
  operations?: Record<string, OperationFake>;
  /**
   * False runs the pack as the sandbox does, where `ctx.together` is refused (ADR 2601). By default
   * it works, as for a pack in the host's process: a unit undone puts the records and
   * notifications back, and nothing a fake of `operations` keeps itself.
   */
  together?: boolean;
  /** Fakes for the AI module. Default: deterministic stand-ins. */
  ai?: Partial<AiModule>;
  /** Passed to validateManifest. */
  validate?: ValidateOptions;
  /**
   * The declared parts on in this host (stage 78 step 5), by name. Default every part, so a
   * pack's tests reach every tool; name some to test the pack with the others off.
   */
  parts?: readonly string[];
  /**
   * Users `notification.send` resolves (`{ role: "admin" }`, `managerOf`). Default one admin,
   * `usr_admin`.
   */
  users?: { id: string; role: "admin" | "member" | "viewer" }[];
  /**
   * Fakes for the gatekeepers the extension declares in `permissions.modules`, by name: what a
   * session method returns for `call(connectionId, resource, method, ...args)`. Every call is
   * recorded in `gatekeeperCalls`. A declared gatekeeper with no fake answers `{ status: "pending" }`
   * (a person would approve it), with one connection per declared automation connection.
   */
  gatekeepers?: Record<
    string,
    (call: { connectionId: string; resource: string; method: string; args: unknown[] }) => unknown
  >;
  /**
   * What `ctx.routineMail.send` answers (ADR 0590). Every call is recorded in `routineSends`;
   * with no fake each answers one email sent. The host decides who it goes to and what it says,
   * so a pack's test checks which kind, record, message and values it asked for.
   */
  routineMail?: (send: RoutineSendInput) => RoutineSendResult | Promise<RoutineSendResult>;
  /**
   * Whether this host is a test environment (local development, a staging client: ADR 1332).
   * Default true; false refuses every `testOnly` tool, as a live host does.
   */
  testEnvironment?: boolean;
}

/** Who at a staff account calls a tool in `runTool` (ADR 1332); default `human`. */
export type TestActor = "human" | "assistant" | "mcp" | "automation" | "extension";

/** A routine email an automation asked the host to send (`ctx.routineMail.send`). */
export interface RoutineSend extends RoutineSendInput {
  /** The step it was asked in. */
  step: string | null;
}

/** A call a tool or automation made through `ctx.gatekeeper(name).call(...)`. */
export interface GatekeeperCall {
  gatekeeper: string;
  connectionId: string;
  resource: string;
  method: string;
  args: unknown[];
  /** The step it was made in (null: outside a step, or a tool). */
  step: string | null;
}

/** A notification the in-memory `notification.send` delivered. */
export interface SentNotification extends Omit<NotificationSendInput, "type" | "dedupeKey"> {
  type: string;
  dedupeKey: string | null;
  /** Resolved, deduplicated recipients. */
  userIds: string[];
  notes: string[];
  /** The step that sent it (null: outside a step). */
  step: string | null;
}

export interface AutomationRunOptions {
  /** The trigger record, from the seeded `records`. */
  record?: { object: string; id: string };
  change?: AutomationEvent["change"];
  period?: string;
  manual?: AutomationEvent["manual"];
  approval?: AutomationEvent["approval"];
  /** A `signal` trigger's signal: `record` is then the Person it happened to. */
  signal?: AutomationEvent["signal"];
  /** waitForEvent payloads by step name. Default null (the wait timed out). */
  events?: Record<string, unknown>;
  runId?: string;
  /** `event.test`. Default false: the run writes to the in-memory store. */
  test?: boolean;
  /** `event.originalRunId`: the run a retry's chain began with (ADR 0574). */
  originalRunId?: string;
  /**
   * How many times a `do` step that throws is run again, as the host's Workflow retries a step
   * (the steps before it are not run again). Default 0: a throw fails the run.
   */
  retries?: number;
}

export interface AutomationRunResult {
  /** False when the declared conditions did not match the trigger record (nothing ran). */
  matched: boolean;
  /** What `run` returned. */
  value: unknown;
  /** Set when `run` threw (a step failed, or an undeclared step name). */
  error: { code: string; message: string } | null;
  /** Every step in the order it ran; waits carry `skippedMs`. */
  steps: (AutomationTestStep & { calls: TestHost["calls"] })[];
  /** Record writes the run made (operation, object, the created or changed id). */
  writes: { step: string | null; operation: string; object: string | null; id: string | null }[];
  notifications: SentNotification[];
  /** Effects no declaration covers, e.g. "step notifyOwner wrote task (not in its writes)". */
  undeclared: string[];
}

/** Thrown into `run` when it uses a step name it did not declare (the host refuses it too). */
export class AutomationStepError extends Error {
  override name = "AutomationStepError";
  readonly code = "undeclared_step";
}

export class ExtensionToolError extends Error {
  override name = "ExtensionToolError";
  constructor(
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export interface TestHost {
  manifest: ExtensionManifest;
  /** Contract and formula issues (`extension.check` minus typecheck and dry-run reconcile). */
  issues: ManifestIssue[];
  /**
   * Runs a tool like the host does: input and output validated, ctx from in-memory modules.
   * `caller` is who started it (`ctx.caller`, ADR 0436); default the staff user `usr_admin`.
   */
  runTool<T = unknown>(
    tool: string,
    input: unknown,
    options?: { caller?: StartedBy; actor?: TestActor },
  ): Promise<T>;
  /**
   * What the last `runTool` watched (`ctx.live.watch`, ADR 1030), `[object, field, value]` each,
   * checked as the host checks them: the tool declares `live: true` and the field is in the
   * object's `live`.
   */
  watched: [string, string, string][];
  /** Every codemode:ops call, in order (allowed or refused). */
  calls: { operation: string; input: unknown; allowed: boolean }[];
  logs: { level: string; message: string; data: unknown }[];
  storage: Map<string, unknown>;
  records: Map<string, Map<string, Values>>;
  /** Every notification sent through the in-memory `notification.send`. */
  notifications: SentNotification[];
  /** Every call through a gatekeeper module, in order. */
  gatekeeperCalls: GatekeeperCall[];
  /** Every routine email asked for, in order (ADR 0590). */
  routineSends: RoutineSend[];
  /**
   * Runs automation `name` in memory, start to finish: conditions checked on the trigger
   * record, waits skipped (and recorded), steps held to the declarations.
   */
  runAutomation(name: string, options?: AutomationRunOptions): Promise<AutomationRunResult>;
  /**
   * Publishes a record of a publishable object as a person would (`record.publish`, which no
   * tool may call): its content fields become the next version, which `record.version` reads.
   * Refused outside the object's `publishable.publishIn` states. Returns the version's number.
   */
  publish(object: string, id: string): number;
  /**
   * A record file a person uploaded (`POST /api/files`, ADR 0834), waiting to be attached: what a
   * file field's value names. `by` is the uploader (default `usr_admin`). Written into a file field
   * by a tool that person called, the host attaches it to the record; anyone else's, one attached
   * already, or an unknown id is refused, as the host refuses them. Returns its id.
   * With `members`, a member's file instead (`POST /api/v1/photos`, ADR 2100), for a field that
   * declares the same `members`; `by: "customer"` is the customer a tool runs for.
   */
  upload(options?: {
    by?: string;
    members?: "shared" | "private";
    type?: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  }): string;
  /** Every record file uploaded here, by id: whose, and the record and field it is attached to. */
  files: Map<string, TestRecordFile>;
}

/** A record file in the test host (`upload`), and what it is attached to. */
export interface TestRecordFile {
  id: string;
  uploadedBy: string;
  type: string;
  /** What a member's file is for; none on a record file. */
  members?: "shared" | "private";
  attached: { object: string; id: string; field: string } | null;
}

/** Reads whose last word is not a read's verb (`agreement.person`: a Person's agreements). */
const NAMED_READS: ReadonlySet<string> = new Set(["agreement.person"]);

function riskOf(operation: string): string {
  if (NAMED_READS.has(operation)) return "read";
  const verb = operation.split(".").at(-1) ?? "";
  if (
    /^(get|list|search|listForRecord|listMine|sql|global|count|unreadCount|version|versions)$/.test(
      verb,
    )
  )
    return "read";
  if (verb === "createMany") return "bulk-write";
  if (/^(delete|erase|merge|deleteMany)$/.test(verb)) return "destructive";
  return "write";
}

function objectOf(operation: string, input: Record<string, unknown>): string | null {
  // As the host's operationObject: record.* and my.* name their object in the input.
  if (
    operation.startsWith("record.") ||
    operation.startsWith("my.") ||
    operation.startsWith("party.") ||
    operation.startsWith("recurring.") ||
    operation.startsWith("misses.") ||
    operation === "state.resolve"
  )
    return typeof input.object === "string" ? input.object : null;
  const prefix = operation.split(".")[0] ?? "";
  return (CORE_OBJECT_NAMES as readonly string[]).includes(prefix) ? prefix : null;
}

let sequence = 0;

export function createTestHost(extension: Extension, options: TestHostOptions = {}): TestHost {
  const options_ = options;
  const { manifest: validated, issues } = validateManifest(toManifest(extension), options.validate);
  const declared = validated ?? toManifest(extension);
  // The live manifest, as the host stores it: the parts on merged in (every part by default).
  const manifest = mergeParts(
    declared,
    options.parts ?? Object.keys(declared.parts ?? {}),
  ).manifest;
  /** Refuses a tool or automation of a part that is off here, as the host never offers one. */
  const offPart = (kind: "tools" | "automations", name: string) => {
    if (Object.hasOwn(manifest[kind], name)) return;
    const part = Object.entries(declared.parts ?? {}).find(
      ([, p]) => p[kind] && Object.hasOwn(p[kind], name),
    );
    if (part) {
      throw new ExtensionToolError(
        kind === "tools" ? "unknown_tool" : "unknown_automation",
        `${name} is in the part "${part[0]}", which is off in this test host (options.parts)`,
      );
    }
  };
  const records = new Map<string, Map<string, Values>>();
  for (const [object, rows] of Object.entries(options.records ?? {})) {
    records.set(object, new Map(rows.map((row) => [row.id, { ...row }])));
  }
  const table = (object: string) => {
    let rows = records.get(object);
    if (!rows) {
      rows = new Map();
      records.set(object, rows);
    }
    return rows;
  };
  const calls: TestHost["calls"] = [];
  const watched: TestHost["watched"] = [];
  const logs: TestHost["logs"] = [];
  const storage = new Map<string, unknown>();
  const versions = new Map<
    string,
    { version: number; publishedAt: string; values: Record<string, unknown> }[]
  >();
  /** A person publishing a record (ADR 0446): its `publishable.content` becomes a version. */
  const publish = (object: string, id: string) => {
    const local = object.startsWith(`${manifest.id}.`) ? object.slice(manifest.id.length + 1) : "";
    const content = manifest.objects[local]?.publishable?.content;
    if (!content) throw new ExtensionToolError("invalid_input", `${object} is not publishable`);
    const row = table(object).get(id);
    if (!row) throw new ExtensionToolError("not_found", `No ${object} with id ${id}`);
    // Only in the states the object lists (ADR 0810), as the host refuses.
    const spec = manifest.objects[local];
    const stateField = spec?.states?.field;
    const publishIn = spec?.publishable?.publishIn;
    if (publishIn && stateField && !publishIn.includes(String(row[stateField] ?? ""))) {
      throw new ExtensionToolError(
        "invalid_input",
        `${object} ${id} is ${String(row[stateField] ?? "in no state")}: it is published only when ${publishIn.join(" or ")}`,
      );
    }
    // What goes live keeps the content's publish rules (ADR 1340). The host checks its write rules
    // here too; a record a test seeds stands for one written before them (a class program dated by
    // weekday), which a test publishes as one published then, so here they are checked on writes.
    checkRules(object, row, new Set(), "publish");
    const list = versions.get(`${object}|${id}`) ?? [];
    const version = list.length + 1;
    list.push({
      version,
      publishedAt: new Date().toISOString(),
      values: structuredClone(Object.fromEntries(content.map((f) => [f, row[f] ?? null]))),
    });
    versions.set(`${object}|${id}`, list);
    row.publishedVersion = version;
    return version;
  };

  // Records are stored flat ({ id, ...values }) and returned in the host's record shape.
  const titleOf = (object: string, row: Values): string | null => {
    const local = object.startsWith(`${manifest.id}.`)
      ? object.slice(manifest.id.length + 1)
      : null;
    const field = local ? manifest.objects[local]?.titleField : undefined;
    const title = field ? row[field] : (row.name ?? row.displayName ?? row.title);
    return title == null ? null : String(title);
  };
  const shape = (object: string, row: Values) => {
    const { id, ...values } = row;
    return { object, id, title: titleOf(object, row), values, createdAt: null, updatedAt: null };
  };
  const matches = (row: Values, filter: unknown): boolean => {
    if (!filter || typeof filter !== "object") return true;
    const f = filter as {
      and?: unknown[];
      or?: unknown[];
      field?: string;
      op?: string;
      value?: unknown;
    };
    if (f.and) return f.and.every((child) => matches(row, child));
    if (f.or) return f.or.some((child) => matches(row, child));
    const value = f.field ? row[f.field] : undefined;
    switch (f.op) {
      case "eq":
        return value === f.value;
      case "neq":
        return value !== f.value;
      case "is_null":
        return value == null;
      case "is_not_null":
        return value != null;
      case "in":
        return Array.isArray(f.value) && f.value.includes(value);
      case "not_in":
        return Array.isArray(f.value) && !f.value.includes(value);
      case "lt":
        return value != null && (value as never) < (f.value as never);
      case "lte":
        return value != null && (value as never) <= (f.value as never);
      case "gt":
        return value != null && (value as never) > (f.value as never);
      case "gte":
        return value != null && (value as never) >= (f.value as never);
      case "contains":
        return String(value ?? "").includes(String(f.value));
      case "not_contains":
        return !String(value ?? "").includes(String(f.value));
      case "starts_with":
        return String(value ?? "").startsWith(String(f.value));
      case "ends_with":
        return String(value ?? "").endsWith(String(f.value));
      default:
        throw new ExtensionToolError(
          "unsupported",
          `The test host does not fake filter op ${f.op}`,
        );
    }
  };
  // A document field's value is checked against its schema, as the host checks it (ADR 0445).
  const checkDocuments = (object: string, values: Record<string, unknown>) => {
    const local = object.startsWith(`${manifest.id}.`) ? object.slice(manifest.id.length + 1) : "";
    for (const [name, field] of Object.entries(manifest.objects[local]?.fields ?? {})) {
      const schema = documentSchemaOf(field);
      if (!schema || values[name] === undefined || values[name] === null) continue;
      const maxBytes = documentMaxBytesOf(field);
      const result = validateDocument(
        schema,
        values[name],
        maxBytes === undefined ? {} : { maxBytes },
      );
      if (!result.ok) {
        const first = result.issues[0];
        throw new ExtensionToolError(
          "invalid_input",
          `Invalid value for ${object}.${name}: ${[name, ...(first?.path ?? [])].join(".")}: ${first?.message}`,
          { field: name, issues: result.issues },
        );
      }
    }
  };
  /**
   * The facts the host keeps for an object with stages (ADR 0100): `status` mirrors the type of
   * the stage the record is in, and `closedDate` is set on entering a won or lost stage and
   * cleared on reopening.
   */
  const staged = (object: string, row: Values, before: Values | null): Values => {
    const local = object.startsWith(`${manifest.id}.`) ? object.slice(manifest.id.length + 1) : "";
    const stages = manifest.objects[local]?.stages;
    const to = stages ? manifest.objects[local]?.fields[stages.field]?.to : undefined;
    const stageId = stages ? row[stages.field] : null;
    if (!stages || !to || typeof stageId !== "string") return row;
    const type = String(table(to).get(stageId)?.[stages.stage.type] ?? "open");
    const next = { ...row };
    if (stages.status) next[stages.status] = type;
    if (stages.closedDate && (!before || before[stages.field] !== stageId)) {
      if (type === "open") next[stages.closedDate] = null;
      else if (!next[stages.closedDate]) next[stages.closedDate] = new Date().toISOString();
    }
    return next;
  };
  // A document field's declared rules (ADR 1340), as the host checks them: a write rule when the
  // document or its `when` field is written (`written` null: a create); a publish rule at publish.
  const checkRules = (
    object: string,
    values: Record<string, unknown>,
    written: ReadonlySet<string> | null,
    on: "write" | "publish",
  ) => {
    const local = object.startsWith(`${manifest.id}.`) ? object.slice(manifest.id.length + 1) : "";
    for (const [name, field] of Object.entries(manifest.objects[local]?.fields ?? {})) {
      const rules = (field as { rules?: readonly DocumentRuleSpec[] }).rules;
      const schema = documentSchemaOf(field);
      if (!rules?.length || !schema) continue;
      const due = rules.filter(
        (rule) =>
          rule.on === on &&
          (on === "publish" ||
            written === null ||
            written.has(name) ||
            (rule.when !== undefined && written.has(rule.when.field))) &&
          documentRuleApplies(rule, values),
      );
      const faults = documentRuleFaults(schema, due, values[name]);
      const first = faults[0];
      if (!first) continue;
      throw new ExtensionToolError(
        "invalid_input",
        `${[name, ...first.path].join(".")}: ${first.message}`,
        { reason: "document_rule", field: name, rule: first.rule, path: first.path, faults },
      );
    }
  };
  // Record files (ADR 0834, amended 2026-12-16): a file field's value is the caller's own upload,
  // waiting, attached in the write; a new value replaces the old file, which is deleted.
  const files = new Map<string, TestRecordFile>();
  let runningUser: string | null = null;
  let runningActor: string | null = null;
  const fileFieldsOf = (object: string): string[] => {
    const local = object.startsWith(`${manifest.id}.`) ? object.slice(manifest.id.length + 1) : "";
    return Object.entries(manifest.objects[local]?.fields ?? {})
      .filter(([, field]) => field.type === "file")
      .map(([name]) => name);
  };
  const checkFiles = (object: string, values: Record<string, unknown>, before?: Values) => {
    for (const name of fileFieldsOf(object)) {
      const value = values[name];
      if (value === undefined || value === null || value === before?.[name]) continue;
      // A person attaches what they uploaded; no AI actor attaches it for them (ADR 0834).
      if (runningActor !== "human") {
        throw new ExtensionToolError(
          "forbidden",
          `${object}.${name}: only a person, or a tool a person called, attaches a file`,
          { field: name, rule: "file_person" },
        );
      }
      const file = typeof value === "string" ? files.get(value) : undefined;
      const local = object.slice(manifest.id.length + 1);
      const members = manifest.objects[local]?.fields[name]?.members;
      if (!file || file.attached || file.uploadedBy !== runningUser || file.members !== members) {
        throw new ExtensionToolError(
          "invalid_input",
          `${object}.${name}: no file of yours waiting to be attached: upload it again`,
          { field: name, rule: "file_not_found" },
        );
      }
    }
  };
  const attachFiles = (object: string, row: Values, before?: Values) => {
    for (const name of fileFieldsOf(object)) {
      const now = row[name] ?? null;
      const was = before?.[name] ?? null;
      if (now === was) continue;
      if (typeof was === "string") files.delete(was);
      const file = typeof now === "string" ? files.get(now) : undefined;
      if (file) file.attached = { object, id: row.id, field: name };
    }
  };
  const create = (object: string, values: Record<string, unknown>) => {
    checkDocuments(object, values);
    checkRules(object, values, null, "write");
    checkFiles(object, values);
    sequence += 1;
    const id = `rec_test${sequence}`;
    // A record with a state machine starts in its initial state, as the host makes it.
    const local = object.startsWith(`${manifest.id}.`) ? object.slice(manifest.id.length + 1) : "";
    const states = manifest.objects[local]?.states;
    const initial =
      states && values[states.field] == null ? { [states.field]: states.initial } : {};
    const row = staged(object, { ...initial, ...values, id }, null);
    table(object).set(id, row);
    attachFiles(object, row);
    return row;
  };
  /** The tool `runTool` is running: the Trash rule lets its own leaving tools through. */
  let runningTool: string | null = null;
  const builtIn: Record<string, OperationFake> = {
    "record.create": (input) => {
      const object = String(input.object);
      return shape(object, create(object, input.values as Record<string, unknown>));
    },
    "record.createMany": (input) => {
      const object = String(input.object);
      const rows = (input.records as Record<string, unknown>[]).map((values) => {
        checkDocuments(object, values);
        return values;
      });
      return { ids: rows.map((values) => create(object, values).id) };
    },
    // Versions a person published (`host.publish`), ADR 0446.
    "record.version": (input) => {
      const list = versions.get(`${input.object}|${input.id}`) ?? [];
      const found =
        input.version === undefined
          ? list.at(-1)
          : list.find((v) => v.version === Number(input.version));
      if (!found) {
        throw new ExtensionToolError("not_found", `No published version of ${input.id}`);
      }
      return {
        version: found.version,
        current: found === list.at(-1),
        publishedAt: found.publishedAt,
        publishedBy: "usr_admin",
        note: null,
        bytes: JSON.stringify(found.values).length,
        values: structuredClone(found.values),
      };
    },
    "record.get": (input) => {
      const object = String(input.object);
      const row = table(object).get(String(input.id));
      if (!row) throw new ExtensionToolError("not_found", `No ${object} with id ${input.id}`);
      return shape(object, row);
    },
    "record.update": (input) => {
      const object = String(input.object);
      const rows = table(object);
      const row = rows.get(String(input.id));
      if (!row) throw new ExtensionToolError("not_found", `No ${object} with id ${input.id}`);
      if (typeof input.from === "string") {
        // `from` (ADR 0437): move only out of this state, refused as the host refuses it.
        const local = object.startsWith(`${manifest.id}.`)
          ? object.slice(manifest.id.length + 1)
          : "";
        const spec = manifest.objects[local];
        const field = spec?.states?.field ?? spec?.stages?.field;
        const values = input.values as Record<string, unknown>;
        if (!field || values[field] === undefined || values[field] === input.from) {
          throw new ExtensionToolError(
            "invalid_input",
            `With "from", the write must move ${field}`,
          );
        }
        if (row[field] !== input.from) {
          throw new ExtensionToolError("conflict", `${object} is no longer ${input.from}`, {
            reason: "not_in_position",
            field,
            from: input.from,
            current: row[field] ?? null,
          });
        }
      }
      // The relation a guarded record holds another by (`states.holds`, ADR 0863) changes by no
      // one while it is guarded, the pack's own code included, as in the host. (`lockedIn`, ADR
      // 0865, binds everyone but the pack's own code and the host: every write here is the pack's.)
      {
        const local = object.startsWith(`${manifest.id}.`)
          ? object.slice(manifest.id.length + 1)
          : "";
        const spec = manifest.objects[local];
        const held = spec?.states?.holds;
        const values = input.values as Record<string, unknown>;
        if (
          spec?.states &&
          held &&
          Object.hasOwn(values, held) &&
          (values[held] ?? null) !== (row[held] ?? null) &&
          guardedStateTools(spec, row[spec.states.field]) !== null
        ) {
          throw new ExtensionToolError(
            "invalid_input",
            `${object}.${held} does not change while it is ${String(row[spec.states.field])}`,
            { field: held, rule: "field_locked" },
          );
        }
      }
      if (input.unchangedSince !== undefined) {
        // `unchangedSince` (ADR 0865): this host keeps no `updatedAt`, so it cannot judge one.
        throw new Error("The test host keeps no updatedAt: test unchangedSince on a real host");
      }
      if (typeof input.while === "string") {
        // `while` (ADR 0865): write only while the record is still in this state.
        const local = object.startsWith(`${manifest.id}.`)
          ? object.slice(manifest.id.length + 1)
          : "";
        const field = manifest.objects[local]?.states?.field;
        if (!field || row[field] !== input.while) {
          throw new ExtensionToolError("conflict", `${object} is no longer ${input.while}`, {
            reason: "not_in_position",
            while: input.while,
            current: field ? (row[field] ?? null) : null,
          });
        }
      }
      checkDocuments(object, input.values as Record<string, unknown>);
      checkFiles(object, input.values as Record<string, unknown>, row);
      const next = staged(
        object,
        { ...row, ...(input.values as Record<string, unknown>), id: row.id },
        row,
      );
      checkRules(object, next, new Set(Object.keys(input.values as object)), "write");
      rows.set(row.id, next);
      attachFiles(object, next, row);
      return shape(object, next);
    },
    "record.delete": (input) => {
      // The Trash held to the moves (ADR 0863), as the host holds it for a tool: a record in a
      // state only tools leave, or one an open record holds, goes only from inside a leaving tool.
      const object = String(input.object);
      const row = table(object).get(String(input.id));
      const local = object.startsWith(`${manifest.id}.`)
        ? object.slice(manifest.id.length + 1)
        : "";
      const spec = manifest.objects[local];
      const mayLeave = (tools: readonly string[] | null) =>
        tools === null || (runningTool !== null && tools.includes(runningTool));
      if (row && spec?.states && !mayLeave(guardedStateTools(spec, row[spec.states.field]))) {
        throw new ExtensionToolError(
          "forbidden",
          `${object} cannot be put in the Trash in its state`,
          {
            rule: "state_trash",
          },
        );
      }
      for (const [name, holder] of Object.entries(manifest.objects)) {
        const held = holder.states?.holds;
        const states = holder.states;
        if (!held || !states || holder.fields[held]?.to !== object) continue;
        for (const other of table(`${manifest.id}.${name}`).values()) {
          if (other[held] !== input.id) continue;
          if (!mayLeave(guardedStateTools(holder, other[states.field]))) {
            throw new ExtensionToolError("forbidden", `${object} is held by an open ${name}`, {
              rule: "state_trash",
              reason: "held",
            });
          }
        }
      }
      table(object).delete(String(input.id));
      return { id: input.id };
    },
    "record.list": (input) => {
      const object = String(input.object);
      const found = [...table(object).values()].filter((row) => matches(row, input.filter));
      // A page at a time where the caller asks for one, as the real host answers.
      const from = typeof input.cursor === "string" ? Number(input.cursor) : 0;
      const to = typeof input.limit === "number" ? from + input.limit : found.length;
      return {
        items: found.slice(from, to).map((row) => shape(object, row)),
        nextCursor: to < found.length ? String(to) : null,
      };
    },
  };
  for (const object of CORE_OBJECT_NAMES) {
    builtIn[`${object}.get`] = (input) => builtIn["record.get"]?.({ ...input, object });
  }

  // Tasks, in the task operations' shape (status, assignee, links).
  const taskShape = (row: Values) => ({
    title: null,
    notes: null,
    dueAt: null,
    status: "open",
    assigneeId: null,
    links: [],
    ...row,
  });
  const requireTask = (id: unknown) => {
    const row = table("task").get(String(id));
    if (!row) throw new ExtensionToolError("not_found", `No task with id ${id}`);
    return row;
  };
  Object.assign(builtIn, {
    "task.create": (input: Record<string, unknown>) => {
      sequence += 1;
      const row: Values = {
        status: "open",
        assigneeId: null,
        links: [],
        ...input,
        id: `tsk_test${sequence}`,
      };
      table("task").set(row.id, row);
      return taskShape(row);
    },
    "task.get": (input: Record<string, unknown>) => taskShape(requireTask(input.id)),
    "task.update": (input: Record<string, unknown>) => {
      const row = { ...requireTask(input.id), ...input } as Values;
      table("task").set(row.id, row);
      return taskShape(row);
    },
    "task.complete": (input: Record<string, unknown>) => {
      const row = { ...requireTask(input.id), status: "done" } as Values;
      table("task").set(row.id, row);
      return taskShape(row);
    },
    "task.list": (input: Record<string, unknown>) => {
      const linked = (row: Values, filter: unknown): boolean => {
        const f = filter as { and?: unknown[]; field?: string; value?: unknown } | undefined;
        if (f?.and) return f.and.every((child) => linked(row, child));
        if (f?.field !== "linkedRecordId") return matches(row, f);
        return (row.links as { id: string }[]).some((link) => link.id === f.value);
      };
      return {
        items: [...table("task").values()]
          .filter((row) => linked(row, input.filter))
          .map(taskShape),
        nextCursor: null,
      };
    },
  });

  // Parties (ADR 1141), in the party operations' shape, kept in `records.get("party")`. A role is
  // checked against this extension's own objects' `parties`; another pack's object is taken as
  // declaring whatever role a test uses.
  const partyRoles = (object: string): readonly { value: string; label: string }[] | null => {
    if (!object.startsWith(`${manifest.id}.`)) return null;
    const own = manifest.objects[object.slice(manifest.id.length + 1)];
    if (!own?.parties) {
      throw new ExtensionToolError("invalid_input", `${object} declares no parties`);
    }
    return own.parties.roles;
  };
  const partyShape = (row: Values) => ({
    recordTitle: null,
    personId: null,
    organisationId: null,
    name: null,
    note: null,
    addedBy: "usr_admin",
    ...row,
    roleLabel: String(row.role),
  });
  Object.assign(builtIn, {
    "party.add": (input: Record<string, unknown>) => {
      const object = String(input.object);
      const roles = partyRoles(object);
      if (roles && !roles.some((r) => r.value === input.role)) {
        throw new ExtensionToolError("invalid_input", `"${input.role}" is not a role on ${object}`);
      }
      if ((input.personId === undefined) === (input.organisationId === undefined)) {
        throw new ExtensionToolError("invalid_input", "Give a personId or an organisationId");
      }
      const who = input.personId ?? input.organisationId;
      const taken = [...table("party").values()].some(
        (p) =>
          p.object === object &&
          p.recordId === input.recordId &&
          (p.personId ?? p.organisationId) === who &&
          p.role === input.role,
      );
      if (taken) throw new ExtensionToolError("conflict", "Already a party in that role");
      sequence += 1;
      const row: Values = {
        id: `pty_test${sequence}`,
        object,
        recordId: String(input.recordId),
        personId: input.personId ?? null,
        organisationId: input.organisationId ?? null,
        role: String(input.role),
        note: input.note ?? null,
        createdAt: new Date().toISOString(),
      };
      table("party").set(row.id, row);
      return partyShape(row);
    },
    "party.remove": (input: Record<string, unknown>) => {
      if (!table("party").delete(String(input.id))) {
        throw new ExtensionToolError("not_found", `No party with id ${input.id}`);
      }
      return { id: input.id, removed: true };
    },
    "party.list": (input: Record<string, unknown>) => ({
      items: [...table("party").values()]
        .filter((p) =>
          input.personId !== undefined
            ? p.personId === input.personId
            : input.organisationId !== undefined
              ? p.organisationId === input.organisationId
              : p.object === input.object && p.recordId === input.recordId,
        )
        .map(partyShape),
    }),
  });

  // notification.send: resolves recipients like the host (managerOf → the admins, with a note,
  // since users have no manager field) and keeps one notification per (user, dedupeKey).
  const users = options.users ?? [{ id: "usr_admin", role: "admin" as const }];
  const notifications: SentNotification[] = [];
  const delivered = new Set<string>();
  let currentStep: string | null = null;
  let observer:
    | ((operation: string, input: Record<string, unknown>, value: unknown) => void)
    | null = null;
  builtIn[NOTIFY_OPERATION] = (input) => {
    const notes: string[] = [];
    const admins = users.filter((u) => u.role === "admin").map((u) => u.id);
    const ids: string[] = [];
    for (const to of input.to as Record<string, unknown>[]) {
      if (typeof to.userId === "string") ids.push(to.userId);
      else if (to.role === "admin") ids.push(...admins);
      else if (typeof to.managerOf === "string") {
        notes.push("Users have no manager field: sent to the admins instead");
        ids.push(...admins);
      } else if (typeof to.field === "string") {
        const ref = to.record as { object: string; id: string };
        const value = table(ref.object).get(ref.id)?.[to.field];
        if (typeof value === "string" && value) ids.push(value);
        else notes.push(`${ref.object} ${ref.id} has no ${to.field}`);
      }
    }
    const key = typeof input.dedupeKey === "string" ? input.dedupeKey : null;
    const userIds = [...new Set(ids)].filter((id) => !key || !delivered.has(`${id}\n${key}`));
    for (const id of userIds) if (key) delivered.add(`${id}\n${key}`);
    const { dedupeKey: _key, type, ...rest } = input as unknown as NotificationSendInput;
    notifications.push({
      ...rest,
      type: String(type ?? "system.message"),
      dedupeKey: key,
      userIds,
      notes,
      step: currentStep,
    });
    return { sent: userIds.length, userIds, notes };
  };

  const has = (name: string) => manifest.permissions.modules.includes(name as never);
  const raw: RawHostModules = {};
  if (has("ops")) {
    raw.ops = {
      call: async (operation, input) => {
        const name = String(operation);
        // As the real host: words the extension writes are filled with the product's (ADR 1400).
        const body = applyGlossary((input ?? {}) as Record<string, unknown>, glossaryInForce());
        const decision = checkGrant(manifest.id, manifest.permissions, {
          operation: name,
          risk: riskOf(name),
          object: objectOf(name, body),
        });
        calls.push({ operation: name, input: body, allowed: decision.ok });
        if (!decision.ok)
          return { ok: false, error: { code: "forbidden", message: decision.reason } };
        const fake = options.operations?.[name] ?? builtIn[name];
        if (!fake) {
          return {
            ok: false,
            error: { code: "unknown_operation", message: `No fake for ${name}` },
          };
        }
        try {
          const value = structuredClone(await fake(body));
          observer?.(name, body, value);
          return { ok: true, value };
        } catch (error) {
          const e = error as { code?: string; message?: string; details?: unknown };
          // As the real host: a refusal's details (its rule) reach the tool, as OpsCallError's.
          return {
            ok: false,
            error: {
              code: e.code ?? "internal",
              message: e.message ?? String(error),
              ...(e.code && e.code !== "internal" && e.details !== undefined
                ? { details: e.details }
                : {}),
            },
          };
        }
      },
    };
  }
  if (raw.ops && options.together !== false) {
    // One unit, as the host in whose process a proved pack runs (ADR 2601): a write that failed,
    // or code that threw, puts back every record and drops what else its calls made.
    const one = raw.ops.call;
    const together: Together = async (work) => {
      const before = structuredClone(records);
      const sent = notifications.length;
      const keys = new Set(delivered);
      let failed: { code: string; message: string; details?: unknown } | undefined;
      const finished = await work(async (operation, input) => {
        const reply = (await one(operation, input)) as RunResponse;
        if (!reply.ok && riskOf(String(operation)) !== "read") failed ??= reply.error;
        return reply;
      });
      if (finished && !failed) return { ok: true, value: null };
      records.clear();
      for (const [object, rows] of before) records.set(object, rows);
      notifications.length = sent;
      delivered.clear();
      for (const key of keys) delivered.add(key);
      return { ok: false, error: failed ?? { code: "forbidden", message: "Nothing was saved" } };
    };
    raw.ops.together = together as (...args: unknown[]) => Promise<unknown>;
  }
  if (has("storage")) {
    raw.storage = {
      get: async (key) => storage.get(String(key)) ?? null,
      set: async (key, value) => {
        storage.set(String(key), structuredClone(value));
      },
      del: async (key) => {
        storage.delete(String(key));
      },
      list: async (prefix) =>
        [...storage]
          .filter(([key]) => key.startsWith(String(prefix ?? "")))
          .map(([key, value]) => ({ key, value })),
    };
  }
  if (has("log")) {
    raw.log = {
      write: async (level, message, data) => {
        logs.push({
          level: String(level),
          message: applyGlossary(String(message), glossaryInForce()),
          data,
        });
      },
    };
  }
  const gatekeeperCalls: GatekeeperCall[] = [];
  for (const name of manifest.permissions.modules) {
    if (!(GATEKEEPER_MODULES as readonly string[]).includes(name)) continue;
    const declared = Object.values(manifest.automations).flatMap((a) =>
      (a.connections ?? []).filter((c) => c.gatekeeper === name).map((c) => c.id),
    );
    (raw as Record<string, unknown>)[name] = {
      connections: async () =>
        [...new Set(declared.length ? declared : ["default"])].map((id) => ({
          id,
          title: id,
          resources: [{ key: `${id}-resource`, bindingName: "RESOURCE", tsType: "unknown" }],
        })),
      call: async (connectionId: unknown, resource: unknown, method: unknown, args: unknown) => {
        const call = {
          connectionId: String(connectionId),
          resource: String(resource),
          method: String(method),
          args: (args as unknown[]) ?? [],
        };
        gatekeeperCalls.push({ gatekeeper: name, ...call, step: currentStep });
        try {
          const fake = options.gatekeepers?.[name];
          const value = fake ? await fake(call) : { status: "pending" };
          return { ok: true, value: { value: structuredClone(value), pending: [], applied: [] } };
        } catch (error) {
          const e = error as { code?: string; message?: string };
          return {
            ok: false,
            error: { code: e.code ?? "internal", message: e.message ?? String(error) },
          };
        }
      },
      types: async () => "",
    };
  }
  const routineSends: RoutineSend[] = [];
  if (has("routine-mail")) {
    raw["routine-mail"] = {
      send: async (input) => {
        const send = structuredClone(input) as RoutineSendInput;
        routineSends.push({ ...send, step: currentStep });
        try {
          const value = options.routineMail
            ? await options.routineMail(send)
            : { sent: 1, held: 0, off: false, none: false };
          return { ok: true, value };
        } catch (error) {
          const e = error as { code?: string; message?: string };
          return {
            ok: false,
            error: { code: e.code ?? "internal", message: e.message ?? String(error) },
          };
        }
      },
    };
  }
  if (has("ai")) {
    const ai: AiModule = {
      summarise: async (text) => String(text).slice(0, 100),
      extract: async (_text, fields) =>
        Object.fromEntries(Object.keys(fields).map((k) => [k, null])),
      classify: async (_text, labels) => ({ label: labels[0] ?? "" }),
      ...options.ai,
    };
    raw.ai = {
      summarise: (text, opts) => ai.summarise(String(text), opts as never),
      extract: (text, fields) => ai.extract(String(text), fields as Record<string, string>),
      classify: (text, labels) => ai.classify(String(text), labels as string[]),
    };
  }

  async function runAutomation(
    name: string,
    run: AutomationRunOptions = {},
  ): Promise<AutomationRunResult> {
    offPart("automations", name);
    const automation = automationOf(extension, name);
    if (!automation) {
      throw new ExtensionToolError("unknown_automation", `No automation named ${name}`);
    }
    const declared = new Map(automation.steps.map((step) => [step.name, step]));
    const result: AutomationRunResult = {
      matched: true,
      value: null,
      error: null,
      steps: [],
      writes: [],
      notifications: [],
      undeclared: [],
    };
    let row: Values | undefined;
    if (run.record) {
      row = records.get(run.record.object)?.get(run.record.id);
      if (!row) {
        throw new ExtensionToolError(
          "not_found",
          `Seed ${run.record.object} ${run.record.id} in records to use it as the trigger record`,
        );
      }
    }
    if (automation.conditions && row && !matches(row, automation.conditions)) {
      result.matched = false;
      return result;
    }
    const event: AutomationEvent = {
      automation: `${manifest.id}.${name}`,
      runId: run.runId ?? "arn_TEST",
      ...(run.originalRunId ? { originalRunId: run.originalRunId } : {}),
      trigger: automation.trigger.type,
      ...(run.record && row
        ? {
            record: {
              object: run.record.object,
              id: run.record.id,
              data: Object.fromEntries(Object.entries(row).filter(([key]) => key !== "id")),
              title: titleOf(run.record.object, row),
            },
          }
        : {}),
      ...(run.change ? { change: run.change } : {}),
      ...(run.period ? { period: run.period } : {}),
      ...(run.manual ? { manual: run.manual } : {}),
      ...(run.approval ? { approval: run.approval } : {}),
      ...(run.signal ? { signal: run.signal } : {}),
      test: run.test ?? false,
    };

    const ran = new Set<string>();
    const claim = (stepName: string, kind: "do" | "sleep" | "waitForEvent") => {
      const step = declared.get(stepName);
      if (!step || (step.kind ?? "do") !== kind) {
        throw new AutomationStepError(
          `step.${kind}("${stepName}") is not a declared ${kind} step of ${name}; declare it in steps`,
        );
      }
      if (ran.has(stepName)) {
        throw new AutomationStepError(`Step ${stepName} already ran; each step runs once per run`);
      }
      ran.add(stepName);
      return step;
    };
    const declaredWrites = (stepName: string | null) => {
      const step = stepName ? declared.get(stepName) : undefined;
      return step && (step.kind ?? "do") === "do"
        ? ((step as { writes?: { object: string }[] }).writes ?? []).map((w) => w.object)
        : [];
    };
    /** The further operations a step declares (`calls`): one that writes no record is declared there. */
    const declaredCalls = (stepName: string | null) => {
      const step = stepName ? declared.get(stepName) : undefined;
      return (step as { calls?: readonly string[] } | undefined)?.calls ?? [];
    };
    const declaresNotify = (stepName: string | null) => {
      const step = stepName ? declared.get(stepName) : undefined;
      return Boolean((step as { notifies?: unknown[] } | undefined)?.notifies?.length);
    };
    const where = (stepName: string | null) =>
      stepName ? `step ${stepName}` : "run (outside a step)";
    const notificationsBefore = notifications.length;
    observer = (operation, input, value) => {
      if (operation === NOTIFY_OPERATION) {
        if (!declaresNotify(currentStep)) {
          result.undeclared.push(`${where(currentStep)} sent a notification (not in its notifies)`);
        }
        return;
      }
      if (riskOf(operation) === "read") return;
      const object = objectOf(operation, input);
      const id =
        value && typeof value === "object" && "id" in value
          ? String((value as { id: unknown }).id)
          : null;
      result.writes.push({ step: currentStep, operation, object, id });
      const declaredHere = object
        ? declaredWrites(currentStep).includes(object)
        : declaredCalls(currentStep).includes(operation);
      if (!declaredHere) {
        result.undeclared.push(
          `${where(currentStep)} called ${operation}${object ? ` on ${object}` : ""} (not in its ${object ? "writes" : "calls"})`,
        );
      }
    };

    const pending: Promise<unknown>[] = [];
    const base = buildContext(extension, raw, pending);
    const notifyCounts = new Map<string, number>();
    const ctx: AutomationContext = {
      ...base,
      async notify(to, message) {
        const key = currentStep ?? "run";
        const n = (notifyCounts.get(key) ?? 0) + 1;
        notifyCounts.set(key, n);
        const input = notificationInput(event, to, message, `${key}:${n}`);
        const sent = await base.ops.call<{ sent: number }>(NOTIFY_OPERATION, input);
        return { sent: sent.sent };
      },
    };
    const stepApi: AutomationStepApi = {
      async do<T>(stepName: string, a: unknown, b?: unknown): Promise<T> {
        const fn = (typeof a === "function" ? a : b) as () => Promise<T> | T;
        const step = claim(stepName, "do");
        if (typeof a === "object" && a !== null) {
          const intent = a as { writes?: { object: string }[] };
          const allowed = declaredWrites(step.name);
          for (const write of intent.writes ?? []) {
            if (!allowed.includes(write.object)) {
              throw new AutomationStepError(
                `step.do("${stepName}") says it writes ${write.object}, but its declaration does not`,
              );
            }
          }
        }
        const first = calls.length;
        currentStep = stepName;
        try {
          let value!: T;
          for (let attempt = 0; ; attempt++) {
            try {
              value = await fn();
              break;
            } catch (error) {
              if (attempt >= (run.retries ?? 0)) throw error;
            }
          }
          result.steps.push({
            name: stepName,
            kind: "do",
            value: value === undefined ? null : structuredClone(value),
            calls: calls.slice(first),
          });
          return value;
        } finally {
          currentStep = null;
        }
      },
      async sleep(stepName, duration) {
        claim(stepName, "sleep");
        result.steps.push({
          name: stepName,
          kind: "sleep",
          skippedMs: durationMs(duration),
          calls: [],
        });
      },
      async waitForEvent<T>(stepName: string): Promise<T | null> {
        const step = claim(stepName, "waitForEvent") as { timeout?: number | string };
        const value = (run.events?.[stepName] ?? null) as T | null;
        result.steps.push({
          name: stepName,
          kind: "waitForEvent",
          value,
          skippedMs: durationMs((step.timeout ?? DEFAULT_WAIT_TIMEOUT) as never),
          calls: [],
        });
        return value;
      },
    };
    try {
      const value = await automation.run(event, stepApi, ctx);
      result.value = value === undefined ? null : structuredClone(value);
    } catch (error) {
      const e = error as { code?: unknown; message?: unknown };
      result.error = {
        code: typeof e.code === "string" ? e.code : "automation_error",
        message: typeof e.message === "string" ? e.message : String(error),
      };
    } finally {
      observer = null;
      currentStep = null;
      await Promise.all(pending);
    }
    result.notifications = notifications.slice(notificationsBefore);
    return result;
  }

  return {
    manifest,
    issues,
    calls,
    logs,
    storage,
    records,
    notifications,
    gatekeeperCalls,
    routineSends,
    runAutomation,
    publish,
    watched,
    files,
    upload(options = {}) {
      sequence += 1;
      const id = `${options.members ? "mfl" : "fil"}_test${sequence}`;
      files.set(id, {
        id,
        uploadedBy: options.by ?? "usr_admin",
        type: options.type ?? "image/jpeg",
        ...(options.members ? { members: options.members } : {}),
        attached: null,
      });
      return id;
    },
    async runTool<T>(
      tool: string,
      input: unknown,
      options: { caller?: StartedBy; actor?: TestActor } = {},
    ): Promise<T> {
      const actor = options.actor ?? "human";
      const given = options.caller ?? { kind: "staff", userId: "usr_admin", name: "Admin" };
      // Who at the account asked, as the host passes it (ADR 1332); none for code.
      const caller: StartedBy =
        given.kind === "staff" &&
        given.actor === undefined &&
        actor !== "automation" &&
        actor !== "extension"
          ? { ...given, actor }
          : given;
      offPart("tools", tool);
      const declared = manifest.tools[tool];
      // As the host refuses them, before the tool runs: a person's own tool (ADR 0512) called by
      // anyone else, and a test environment's tool on a live host (ADR 1332).
      if (declared?.humanOnly && caller.kind === "staff" && actor !== "human") {
        throw new ExtensionToolError(
          "forbidden",
          `${tool} is a person's own: ${actor} may not call it`,
          {
            rule: "human_only",
          },
        );
      }
      if (declared?.testOnly && options_.testEnvironment === false) {
        throw new ExtensionToolError(
          "forbidden",
          `${tool} runs only on a test environment, not on a live one`,
          { rule: "test_environment_only" },
        );
      }
      const once = async (): Promise<T> => {
        runningTool = tool;
        // A tool's record writes are its caller's account's (the host's `user`): whose upload a
        // file field may attach.
        runningUser =
          caller.kind === "staff" ? caller.userId : caller.kind === "customer" ? "customer" : null;
        runningActor =
          caller.kind === "staff"
            ? (caller.actor ?? "human")
            : caller.kind === "customer"
              ? "human"
              : null;
        const response = await runExtension(
          extension,
          { kind: "tool", tool, input, caller },
          raw,
        ).finally(() => {
          runningTool = null;
          runningUser = null;
          runningActor = null;
        });
        if (!response.ok) {
          throw new ExtensionToolError(
            response.error.code,
            response.error.message,
            response.error.details,
          );
        }
        // As the host does (ADR 1030): a live read's watches name declared live fields only.
        watched.length = 0;
        for (const [object, field, value] of response.watched ?? []) {
          const problem = liveWatchProblem(manifest, tool, object, field);
          if (problem) throw new ExtensionToolError("invalid_output", problem);
          watched.push([object, field, value]);
        }
        return response.value as T;
      };
      // A read the host waits on (ADR 1332): run again until the answer has something or the
      // time is up, as the host does.
      const waits = declared?.waits && declared.risk === "read" ? declared.waits : undefined;
      if (!waits) return once();
      const asked = (input as { waitSeconds?: unknown } | null)?.waitSeconds;
      const seconds = Math.min(
        waits.maxSeconds,
        typeof asked === "number" && Number.isFinite(asked) ? Math.max(0, asked) : waits.maxSeconds,
      );
      const until = Date.now() + seconds * 1000;
      for (;;) {
        const value = await once();
        const left = until - Date.now();
        const v =
          value && typeof value === "object"
            ? (value as Record<string, unknown>)[waits.until]
            : undefined;
        const empty =
          v === undefined || v === null || v === false || (Array.isArray(v) && v.length === 0);
        if (!empty || left <= 0) return value;
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(left, waits.everySeconds * 1000)),
        );
      }
    },
  };
}

/**
 * Why a live watch is refused (ADR 1030), or null: the tool must declare `live: true`, and the
 * field must be one the object declares in `live`. Another extension's object is the host's to
 * judge (its manifest is not here).
 */
function liveWatchProblem(
  manifest: ExtensionManifest,
  tool: string,
  object: string,
  field: string,
): string | null {
  if (!manifest.tools[tool]?.live) {
    return `${tool} watched ${object}.${field} but does not declare live: true`;
  }
  if (!object.startsWith(`${manifest.id}.`)) return null;
  const declared = manifest.objects[object.slice(manifest.id.length + 1)]?.live ?? [];
  return declared.includes(field)
    ? null
    : `${tool} watched ${object}.${field}, which ${object} does not declare in live`;
}
