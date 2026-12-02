// MCP tools generated from the operations registry (ADR 0021): curated operations become their
// own tools, everything else MCP may reach goes through describe_operations / call_operation,
// and operations marked `mcp: { expose: false }` are invisible and uncallable. Every reviewable
// (non-read) call takes a required `reason`, stored on the pending action when it is queued.

import {
  type AnyOperation,
  builderCall,
  coreRegistry,
  errorForLog,
  type FieldDefinition,
  type HeldPackRole,
  type InvocationContext,
  invokeByName,
  listObjects,
  listOperations,
  notABuilderTool,
  PendingApprovalError,
  type Permission,
  packRoleReaches,
  refreshSchemaRegistry,
  resolveExtensionOperation,
  roleHasPermission,
  toOperationError,
  UnknownOperationError,
  ValidationError,
} from "@composable-os/core";
import type { CrmDb } from "@composable-os/db";
import { host } from "@composable-os/hosts/active";
import { productName } from "@composable-os/product";
import { McpServer, type StandardSchemaWithJSON } from "@modelcontextprotocol/server";
import { z } from "zod";

/** The server's name: the product's id. */
export const SERVER_NAME = host.id;
export const SCHEMA_RESOURCE_URI = "crm://schema";

/** The server's instructions, with the deployment's product name (read when a server is built). */
export const serverInstructions =
  () => `This server is ${productName(host)}, built on Composable OS: people, organisations, their activities (notes, emails, calls, meetings) and tasks.

- Search before you create. Use search_global (or person_get / organisation_get) to find a record first; emails and domains are unique, so creating a duplicate fails with a conflict.
- Always give a reason. Every tool that changes data takes a required "reason": one sentence a person reviewing the change will read. Make it specific ("Logged the call Ada described in her email of 3 Nov").
- Some changes need approval. Depending on the org's approval policy, a write may come back as {"status": "pending_approval", ...} instead of applying. It is NOT done: it waits in a change set for a person to approve it in the Approvals inbox. Say so plainly to the user. Until it is decided, your own reads in this session show it as if applied, and a created record has a provisional id (per_pending_…) you can link activities and tasks to. Check progress with approval_status; once applied, its bindings give the real ids.
- Group a task with changeset_begin (give it a title) and changeset_commit when done, so the reviewer sees one coherent change set.
- Analysis: query_sql runs read-only SQL (one SELECT or WITH) over the rec_* views (rec_person, rec_organisation, rec_affiliation, rec_activity, rec_activity_link, rec_task, rec_task_link, rec_record_tag, rec_user). Read the crm://schema resource for objects, fields and operations.
- Code Mode: the code tool runs a short ES module that calls operations through import { ops } from "codemode:ops", as you and under the same approval rules. Use it for work that needs many calls or some logic; for many records use one *Many operation (one reviewable change), not a loop.
- Extensions reshape it with code: new objects, fields on people and organisations, formula fields, views and tools. Write the files with extension_write (index.ts default-exports defineExtension({...}) from @composable-os/sdk; extension_read id "deals" shows a complete one), run extension_check and fix every issue, then extension_propose. Nothing is installed until a person approves the proposal in the Approvals inbox. Authoring needs the admin scope.
- Automations (defineAutomation in an extension) do exactly what the user asked, no more. Add no condition, filter, recipient, assignee or step they did not ask for: no "only open deals", no assignTo when they named no assignee, the admins when they said admins (not a manager). The shipped automations (e.g. in "deals") show the API, not what to build: copy their shape, not their conditions or recipients. If something you need is unspecified, ask, or pick the plainest reading and say what you assumed. Recipients: "admins" (a plain string) is every admin; { field: "owner" } is the user in a user field of the trigger record; { managerOf: "owner" } is that user's manager; { userId } is one user. Declare every write, notification and wait: the host writes the summary approvers read from those declarations, and extension_propose returns it (impact.triggers[].summary). Check it covers each thing asked (trigger, timing, records, links, recipients) and adds nothing, and restate each of them in your reply.
- The curated tools cover common work. For anything else, describe_operations lists every operation you may call with its input schema, and call_operation runs one by name.`;

/** MCP tool names allow letters, digits, `_` and `-`: `person.create` → `person_create`. */
export function toolName(operation: string): string {
  return operation.replace(/\./g, "_");
}

/** The MCP tool a curated operation is listed as (`code.run` is the `code` tool). */
export function curatedToolName(op: AnyOperation): string {
  return op.mcp?.toolName ?? toolName(op.name);
}

/** Core operations MCP can see at all (curated tools come from these). */
export function coreMcpOperations(): AnyOperation[] {
  return coreRegistry.list().filter((op) => op.mcp?.expose !== false);
}

/** Operations MCP can see: core ones plus installed extension tools (`x.<ext>.<tool>`). */
export async function mcpOperations(db: CrmDb): Promise<AnyOperation[]> {
  return (await listOperations(db.query)).filter((op) => op.mcp?.expose !== false);
}

export async function mcpOperation(name: string, db: CrmDb): Promise<AnyOperation | undefined> {
  const op = coreRegistry.get(name) ?? (await resolveExtensionOperation(db.query, name));
  return op && op.mcp?.expose !== false ? op : undefined;
}

export function requiresReason(op: AnyOperation): boolean {
  return op.risk !== "read" && (!op.bookkeeping || op.mcp?.requireReason === true);
}

const REASON_SCHEMA = {
  type: "string",
  minLength: 1,
  maxLength: 1000,
  description:
    "Why you are making this change, in one sentence for the person who may review it. Required.",
};

type JsonSchema = Record<string, unknown>;

/**
 * Converted schemas, kept per operation. /mcp builds a new MCP server for every request
 * (stateless transport). Without this cache, every request re-ran z.toJSONSchema over every
 * curated operation, paying CPU each time for a result that changes only with a deploy (core
 * operations) or an extension version (extension tool operations are cached objects).
 */
const inputSchemas = new WeakMap<AnyOperation, JsonSchema>();
/** The same for describe_operations' `includeSchemas`: each operation's input as it is. */
const describedSchemas = new WeakMap<AnyOperation, JsonSchema>();

function describedSchema(op: AnyOperation): JsonSchema {
  let schema = describedSchemas.get(op);
  if (!schema) {
    schema = z.toJSONSchema(op.input, { io: "input", unrepresentable: "any" }) as JsonSchema;
    describedSchemas.set(op, schema);
  }
  return schema;
}

/** The operation's input as JSON Schema, plus a required `reason` for reviewable operations. */
export function toolInputSchema(op: AnyOperation): JsonSchema {
  let schema = inputSchemas.get(op);
  if (!schema) {
    schema = buildToolInputSchema(op);
    inputSchemas.set(op, schema);
  }
  return schema;
}

function buildToolInputSchema(op: AnyOperation): JsonSchema {
  const schema = z.toJSONSchema(op.input, { io: "input", unrepresentable: "any" }) as JsonSchema;
  delete schema.$schema;
  if (!requiresReason(op)) return flattenUnion(schema);
  const withReason = (s: JsonSchema): JsonSchema => ({
    ...s,
    type: "object",
    properties: { ...((s.properties as JsonSchema) ?? {}), reason: REASON_SCHEMA },
    required: [...new Set([...((s.required as string[]) ?? []), "reason"])],
  });
  return withReason(flattenUnion(schema));
}

/**
 * Many MCP clients and model APIs refuse a top-level `anyOf`/`oneOf` in a tool's
 * input schema, so a union of objects (activity.log's note | email | call | meeting) becomes one
 * object: every variant's properties, a property that differs per variant as an `anyOf` of its
 * forms, and only the properties every variant requires as required. The pipeline still
 * validates against the exact union.
 */
export function flattenUnion(schema: JsonSchema): JsonSchema {
  if (schema.type === "object" && !schema.anyOf && !schema.oneOf) return schema;
  const variants = (schema.anyOf ?? schema.oneOf) as JsonSchema[] | undefined;
  if (!variants?.length) return { ...schema, type: "object" };
  const properties: Record<string, JsonSchema[]> = {};
  for (const variant of variants) {
    for (const [key, value] of Object.entries((variant.properties as JsonSchema) ?? {})) {
      const forms = properties[key] ?? [];
      if (!forms.some((f) => JSON.stringify(f) === JSON.stringify(value))) {
        forms.push(value as JsonSchema);
      }
      properties[key] = forms;
    }
  }
  const sets = variants.map((v) => new Set((v.required as string[]) ?? []));
  const required = [...(sets[0] ?? [])].filter((k) => sets.every((set) => set.has(k)));
  const { anyOf: _a, oneOf: _o, $schema: _s, ...rest } = schema;
  return {
    ...rest,
    type: "object",
    properties: Object.fromEntries(
      Object.entries(properties).map(([key, forms]) => {
        if (forms.length === 1) return [key, forms[0]];
        // Discriminators (`type: { const: "note" }` per variant) become one enum.
        const consts = forms.map((f) => f.const);
        if (consts.every((c) => typeof c === "string"))
          return [key, { type: "string", enum: consts }];
        return [key, { anyOf: forms }];
      }),
    ),
    required,
  };
}

/**
 * A Standard Schema the MCP SDK can advertise and "validate". It passes any object through:
 * the pipeline validates against the operation's zod schema and returns typed errors, which
 * read better to a model than SDK-level schema failures.
 */
type Args = Record<string, unknown>;

function passthroughSchema(json: JsonSchema): StandardSchemaWithJSON<Args, Args> {
  return {
    "~standard": {
      version: 1 as const,
      vendor: "composable-os",
      validate: (value: unknown) =>
        value && typeof value === "object" && !Array.isArray(value)
          ? { value: value as Args }
          : { issues: [{ message: "Expected an object of arguments" }] },
      jsonSchema: { input: () => json, output: () => json },
      types: undefined as unknown as { input: Args; output: Args },
    },
  };
}

export interface McpCaller {
  /** The invocation context for this request (actor mcp, user, origin, scopes). */
  context: InvocationContext;
  /**
   * The account's pack role (ADR 0436), read when the request was authenticated. While one is
   * held only the tools it could allow are listed; the pipeline still decides every call.
   */
  packRole?: HeldPackRole | null;
  /** Counts one write against the per-token limit; throws RateLimitedError when over. */
  consumeWrite(): Promise<void>;
  /**
   * The builder's turn (stage 87, ADR 1090): only reads and builder tools are listed and callable,
   * and a builder tool's call is recorded as a change in the business's draft (its `reason` the
   * change's plain words) instead of being applied.
   */
  build?: BuilderCalls;
}

/** How the builder's MCP server records a change (BuilderAgent, `build.change`). */
export interface BuilderCalls {
  change(
    operation: string,
    input: Record<string, unknown>,
    words: string | undefined,
  ): Promise<unknown>;
}

/** The operation `name` as the builder may call it: a read or a builder tool, else refused. */
function builderOperation(name: string): AnyOperation {
  const op = coreRegistry.get(name);
  if (!op || !builderCall(op)) throw notABuilderTool(name);
  return op;
}

/** Every operation the builder may call: the reads MCP shows, and every builder tool. */
async function builderOperations(db: CrmDb): Promise<AnyOperation[]> {
  const reads = (await mcpOperations(db)).filter((op) => builderCall(op) === "read");
  const tools = coreRegistry.list().filter((op) => builderCall(op) === "change");
  return [...reads, ...tools];
}

type ToolResult = {
  content: { type: "text"; text: string }[];
  isError?: boolean;
};

function text(value: unknown, isError = false): ToolResult {
  return {
    content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }],
    ...(isError ? { isError: true } : {}),
  };
}

/** Runs one operation for an MCP caller and shapes the result, pending result or error. */
export async function callForMcp(
  caller: McpCaller,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  try {
    const op = caller.build ? builderOperation(name) : await mcpOperation(name, caller.context.db);
    if (!op) throw new UnknownOperationError(name);
    const { reason, ...input } = args;
    if (caller.build && op.build) {
      // A change in the draft, never live (ADR 1090): its reason is the line people see.
      await caller.consumeWrite();
      const words = typeof reason === "string" ? reason.trim().slice(0, 300) : undefined;
      return text((await caller.build.change(op.name, input, words || undefined)) ?? null);
    }
    if (requiresReason(op) && (typeof reason !== "string" || !reason.trim())) {
      throw new ValidationError(
        `${op.name} changes data, so it needs a "reason": one sentence for the person who may review it`,
        { field: "reason" },
      );
    }
    if (op.risk !== "read") await caller.consumeWrite();
    const output = await invokeByName(op.name, input, {
      ...caller.context,
      reason: typeof reason === "string" ? reason.trim().slice(0, 1000) : undefined,
    });
    return text(output ?? null);
  } catch (error) {
    if (error instanceof PendingApprovalError) return text(error.pending);
    const typed = toOperationError(error);
    if (typed.code === "internal" || typed.code === "config") {
      console.error(`mcp ${name} failed`, errorForLog(error));
      return text({ error: { code: typed.code, message: typed.message } }, true);
    }
    return text({ error: typed.toJSON() }, true);
  }
}

function allowedFor(
  op: AnyOperation,
  context: InvocationContext,
  packRole?: HeldPackRole | null,
): boolean {
  if (op.actors && !op.actors.includes(context.actor)) return false;
  // A pack role replaces what the account's role grants (ADR 0436).
  if (
    packRole ? !packRoleReaches(packRole, op) : !roleHasPermission(context.user.role, op.permission)
  ) {
    return false;
  }
  return !context.grantedPermissions || context.grantedPermissions.includes(op.permission);
}

/** The crm://schema resource: objects and fields, operations and their risk classes. */
export async function schemaDocument(context: InvocationContext, packRole?: HeldPackRole | null) {
  const operations = (await mcpOperations(context.db)).filter(
    (op) => !packRole || packRoleReaches(packRole, op),
  );
  await refreshSchemaRegistry(context.db.query);
  return {
    objects: listObjects().map((o) => ({
      name: o.name,
      label: o.label,
      view: o.source,
      fields: (o.fields as readonly FieldDefinition[]).map((f) => ({
        name: f.name,
        label: f.label,
        type: f.type,
        ...(f.enumValues ? { values: f.enumValues } : {}),
        filterable: f.filterable,
        sortable: f.sortable,
        ...(f.track ? { track: f.track } : {}),
      })),
    })),
    operations: operations.map((op) => ({
      name: op.name,
      tool: op.mcp?.curated ? curatedToolName(op) : null,
      risk: op.risk,
      permission: op.permission as Permission,
      requiresReason: requiresReason(op),
      allowed: allowedFor(op, context, packRole),
    })),
    riskClasses: {
      read: "never changes anything",
      write: "changes one record",
      "bulk-write": "changes many records in one call",
      destructive: "deletes or merges records",
    },
  };
}

const describeInput = z.object({
  query: z
    .string()
    .max(200)
    .optional()
    .describe("Words to match in operation names and descriptions, e.g. 'merge' or 'tag'"),
  object: z.string().max(64).optional().describe("Only operations on this object, e.g. 'person'"),
  names: z.array(z.string().max(100)).max(50).optional().describe("Exact operation names"),
  includeSchemas: z
    .boolean()
    .default(true)
    .describe("Include each operation's JSON input schema (default true)"),
});

const callInput = z.object({
  name: z
    .string()
    .min(1)
    .max(100)
    .describe("Operation name from describe_operations, e.g. person.merge"),
  input: z.record(z.string(), z.unknown()).default({}).describe("The operation's input"),
  reason: z
    .string()
    .max(1000)
    .optional()
    .describe("Required for operations that change data: why, in one sentence for the reviewer"),
});

/** Builds the MCP server for one request. */
export function createCrmMcpServer(caller: McpCaller, version: string): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, title: `${productName(host)}`, version },
    { instructions: serverInstructions() },
  );

  // A tool the caller's actor can never call is not listed: an external client sees no agent tools.
  // An account with a pack role is shown only what the role could allow (ADR 0436).
  const listed = (o: AnyOperation) =>
    o.mcp?.curated &&
    (!caller.build || builderCall(o) === "read") &&
    (!o.actors || o.actors.includes(caller.context.actor)) &&
    (!caller.packRole || packRoleReaches(caller.packRole, o));
  for (const op of coreMcpOperations().filter(listed)) {
    const reviewable = requiresReason(op);
    server.registerTool(
      curatedToolName(op),
      {
        title: op.mcp?.title ?? op.name,
        description:
          op.description +
          (reviewable
            ? " Requires a reason. Depending on the approval policy it may be queued for approval instead of applied: check for status 'pending_approval'."
            : ""),
        inputSchema: passthroughSchema(toolInputSchema(op)),
        annotations: {
          readOnlyHint: op.risk === "read",
          destructiveHint: op.risk === "destructive" || op.risk === "bulk-write",
          idempotentHint: op.risk === "read" || Boolean(op.mcp?.idempotent),
          openWorldHint: false,
        },
      },
      async (args) => callForMcp(caller, op.name, args),
    );
  }

  server.registerTool(
    "describe_operations",
    {
      title: "Describe operations",
      description:
        "List the operations you can call with call_operation, with their descriptions, " +
        "risk classes, whether they need a reason, whether your role and this connection's " +
        "scopes allow them, and their JSON input schemas. Filter with query, object or names. " +
        "Read-only.",
      inputSchema: describeInput,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      const words = (args.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
      const ops = (
        caller.build
          ? await builderOperations(caller.context.db)
          : await mcpOperations(caller.context.db)
      ).filter((op) => {
        if (caller.packRole && !packRoleReaches(caller.packRole, op)) return false;
        if (args.names && !args.names.includes(op.name)) return false;
        if (args.object && !op.name.startsWith(`${args.object}.`)) return false;
        const hay = `${op.name} ${op.description}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      });
      return text({
        operations: ops.map((op) => ({
          name: op.name,
          tool: op.mcp?.curated ? curatedToolName(op) : null,
          description: op.description,
          risk: op.risk,
          permission: op.permission,
          requiresReason: requiresReason(op),
          allowed: allowedFor(op, caller.context, caller.packRole),
          ...(args.includeSchemas ? { inputSchema: describedSchema(op) } : {}),
        })),
      });
    },
  );

  server.registerTool(
    "call_operation",
    {
      title: "Call an operation",
      description:
        "Run any operation listed by describe_operations, by name, with its input. It goes " +
        "through the same permissions, approval policy and audit as the dedicated tools. " +
        "Operations that change data need a reason, and may come back as 'pending_approval' " +
        "instead of applying.",
      inputSchema: callInput,
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    async (args) =>
      callForMcp(caller, args.name, {
        ...(args.input ?? {}),
        ...(args.reason !== undefined ? { reason: args.reason } : {}),
      }),
  );

  server.registerResource(
    "schema",
    SCHEMA_RESOURCE_URI,
    {
      title: `${productName(host)} schema`,
      description:
        "Objects and their fields, and the operations you can call with their risk classes.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(await schemaDocument(caller.context, caller.packRole), null, 2),
        },
      ],
    }),
  );

  return server;
}
