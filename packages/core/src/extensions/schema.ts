// Extension schema state (core_extension_objects / core_extension_fields), the field registry
// built from it, and the rec_* view SQL generated from it (ADR 0023, ADR 0024).
import { type CoreDatabase, catalogue, jsonColumn } from "@composable-os/db";
import {
  type AcknowledgeNotices,
  type AgesManifest,
  type AgesOfManifest,
  type AgreeManifest,
  type AgreementsManifest,
  type AllowanceManifest,
  type BillableManifest,
  type BringManifest,
  type BringOfManifest,
  type CalendarEntryManifest,
  type CancelRuleManifest,
  type CapacityManifest,
  type CertificateManifest,
  type ChecklistsManifest,
  type CircleManifest,
  type ClaimsManifest,
  type CountedManifest,
  type DiscountManifest,
  type DocumentRuleSpec,
  type DocumentSchema,
  documentMaxBytesOf,
  documentPathNode,
  documentSchemaOf,
  type FieldManifest,
  type FieldTypeName,
  type FreeFirstManifest,
  formulaTypeOf,
  type GearManifest,
  type GivesManifest,
  type GuestsManifest,
  type IntakeManifest,
  isDocumentType,
  isRestrictedField,
  type JoinedManifest,
  type KeepsHoursManifest,
  type LendsManifest,
  type LimitsManifest,
  type LocatedManifest,
  type NeededManifest,
  type NeedsManifest,
  type OccupiesManifest,
  onlyOf,
  type PersonRulesManifest,
  type QuotedManifest,
  RECURRING_HORIZON_DAYS,
  type RecurringScheduleManifest,
  type RepeatsManifest,
  type SellableManifest,
  type StaffedManifest,
  type StagesManifest,
  type StatesManifest,
  type StockManifest,
  type StockMovesManifest,
  sellableFinance,
  spendsOnList,
  type TallyManifest,
  type TeamManifest,
  type UniqueManifest,
  type WhoCanManifest,
  type WorkedOnManifest,
  type WorksAtManifest,
} from "@composable-os/sdk";
import {
  compileFormula,
  type FormulaEnvironment,
  FormulaError,
  type FormulaFieldRef,
} from "@composable-os/sdk/formula";
import { type Kysely, sql } from "kysely";
import { clientState } from "../client-scope.ts";
import { setDeclaredUniqueKeys } from "../errors.ts";
import { FIELD_TYPE_REGISTRY, formulaFilterType } from "../fields/field-types.ts";
import { CORE_OBJECTS, setExtensionObjects } from "../fields/index.ts";
import type {
  BriefDefinition,
  ByHandDefinition,
  FieldDefinition,
  FieldType,
  LocationPath,
  ObjectDefinition,
  ObjectSignal,
  RestrictedFieldDefinition,
} from "../fields/types.ts";
import { currentProduct, inProductWords } from "../product.ts";
import {
  CORE_TARGETS,
  type CoreTarget,
  ident,
  isCoreTarget,
  objectView,
  registryFieldName,
  splitObjectName,
  viewColumnName,
  viewOf,
} from "./naming.ts";

/** One source of access as declared (ADR 0477): a record source, or a kind the host provides. */
export type AccessSourceJson =
  | {
      via: string;
      field: string;
      through?: string | undefined;
      states?: string[] | undefined;
      until?: string | undefined;
    }
  | { kind: string; options?: Record<string, unknown> | undefined };

/** One condition of a read declaration's `when` (ADRs 0438 and 0689), as declared. */
export interface ReadConditionJson {
  via?: string | undefined;
  field?: string | undefined;
  in?: string[] | undefined;
  is?: boolean | undefined;
  setting?: string | undefined;
  visitorsOnly?: true | undefined;
}

export interface ObjectDefinitionJson {
  label: string;
  plural: string;
  icon?: string;
  titleField: string;
  description?: string;
  /** Declared field order. */
  fieldOrder: string[];
  /** Behaviour keys (ADR 0100), as declared. */
  navigation?: "main" | "settings" | "none";
  /** The place the list is suggested for (ADR 1000). */
  place?: { key: string; order?: number };
  indexes?: string[][];
  timelineLinks?: string[];
  /** Fields whose values are live topics (ADR 1030). */
  live?: string[];
  stages?: StagesManifest;
  capacity?: CapacityManifest;
  sellable?: SellableManifest;
  stock?: StockManifest;
  stockMoves?: StockMovesManifest;
  allowance?: AllowanceManifest;
  discount?: DiscountManifest;
  /** An agreement point (stage 44, ADR 0641), as declared. */
  agreements?: AgreementsManifest;
  /** Who it is for by age, and what a record is checked against (stage 144, ADR 2041). */
  ages?: AgesManifest;
  agesOf?: AgesOfManifest;
  /** What people should bring (stage 179, ADR 2390), as declared. */
  gear?: GearManifest;
  bring?: BringManifest;
  bringOf?: BringOfManifest;
  /** Members may bring somebody to it (stage 181, ADR 2410), as declared. */
  guests?: GuestsManifest;
  lends?: LendsManifest;
  /** Who can have it, and records that mean someone has been here (stage 170, ADR 2300). */
  whoCan?: WhoCanManifest;
  joined?: JoinedManifest;
  /** Somebody new may book one free, once (stage 187, ADR 2470), as declared. */
  freeFirst?: FreeFirstManifest;
  counted?: CountedManifest;
  tally?: TallyManifest;
  /** What someone must have first, and what can be needed (stage 157, ADR 2170). */
  needs?: NeedsManifest;
  needed?: NeededManifest;
  /** A certificate its customer keeps (stage 175, ADR 2351), as declared. */
  certificate?: CertificateManifest;
  /** A health-note list (stage 44, ADR 0643), as declared. */
  healthNotes?: { list: string; person: string; states?: string[] | undefined };
  /** Records that book a Person (stage 146, ADR 2060), as declared. */
  personRules?: PersonRulesManifest;
  /** Its records are the business's house rules (stage 180, ADR 2400), as declared. */
  houseRules?: true;
  states?: StatesManifest;
  /** The journey signals declared on it (stage 53, ADR 0802), resolved. */
  signals?: ObjectSignal[];
  claims?: ClaimsManifest;
  unique?: UniqueManifest;
  limits?: LimitsManifest;
  cancelRule?: CancelRuleManifest;
  repeats?: RepeatsManifest;
  recurring?: RecurringScheduleManifest;
  /** A shift (stage 45, ADR 0621), as declared. */
  staffed?: StaffedManifest;
  /** A record time can be recorded against (stage 58, ADR 0850), as declared. */
  workedOn?: WorkedOnManifest;
  /** Lines an invoice takes, once (stage 39, ADR 0757), as declared. */
  billable?: BillableManifest;
  /** What a customer accepting a quote changes on it (stage 104, ADR 1850), as declared. */
  quoted?: QuotedManifest;
  /** A claim on a thing (stage 49, ADR 0765), as declared. */
  occupies?: OccupiesManifest;
  /** When each record is open (stage 145, ADR 2051), as declared. */
  keepsHours?: KeepsHoursManifest;
  /** Which location each record is at (stage 64, ADR 0911), as declared. */
  located?: LocatedManifest;
  worksAt?: WorksAtManifest;
  /** Paths that must name the same location (ADR 0911), as declared. */
  agree?: AgreeManifest;
  /** Events in a customer's calendar feed (stage 62, ADR 0891), as declared. */
  calendarEntry?: CalendarEntryManifest;
  /** Its part in the extension's circle (ADR 2090), as declared. */
  circle?: CircleManifest;
  /** Values given to its customer while live (ADR 2141), as declared. */
  gives?: GivesManifest;
  /** The public-write door (stage 29, ADR 0720), as declared. */
  intake?: IntakeManifest;
  /** A checklist its person ticks off (stage 45 step 4b, ADR 0650), as declared. */
  checklists?: ChecklistsManifest;
  owner?: string;
  /** The object's customer (ADR 0402), as declared. */
  customer?: {
    field: string;
    read: string[];
    write: string[];
    requireAccess?: string[] | undefined;
    createOnly?: string[] | undefined;
    delete?: boolean | "private" | undefined;
    guardians?:
      | {
          write?: boolean | undefined;
          madeBy?: string | undefined;
          when?: ReadConditionJson | ReadConditionJson[] | undefined;
        }
      | undefined;
    private?: true | "alone" | { field: string; in: string[] } | undefined;
    teamWrites?: boolean | undefined;
    adults?: boolean | undefined;
    carers?: { named?: string[] | undefined; write?: string[] | undefined } | undefined;
  };
  /** Who on the staff looks after the Person a record is about (ADR 0831), its states resolved. */
  team?: { person: string; staff: string[]; live?: { field: string; states: string[] } };
  /** What the public may read (ADR 0438), as declared. */
  public?: {
    read: string[];
    when?: ReadConditionJson | ReadConditionJson[] | undefined;
  };
  /** What every signed-in customer may read (ADR 0447), as declared. */
  signedIn?: {
    read: string[];
    when?: ReadConditionJson | ReadConditionJson[] | undefined;
  };
  /** What a customer reads of a record their own record points to (ADR 0439), as declared. */
  customerVia?: { from: string; field: string; read: string[] };
  /** Who holds access to a record (ADR 0477), as declared. */
  access?: { sources: AccessSourceJson[] };
  /** Versions of the content fields (ADR 0446), as declared. */
  publishable?: {
    content: string[];
    slug?: string | undefined;
    date?: string | undefined;
    publishIn?: string[] | undefined;
    acknowledge?:
      | {
          who: string;
          manage: string;
          managed?: string[] | undefined;
          owner?: string | undefined;
          notices?: AcknowledgeNotices | undefined;
        }
      | undefined;
    staffRead?: boolean | undefined;
    staffNames?: (string | { field: string; order: string })[] | undefined;
    pinnedBy?:
      | { object: string; field: string; version: string; live: { field: string; in: string[] } }
      | undefined;
  };
  requireOneOf?: string[][];
  differ?: [string, string][];
  replacedBy?: string | undefined;
  titleDefault?: { from: string[]; suffix?: string | undefined };
  byHand?: ByHandDefinition;
  /** What a line or two about one says (`record.brief`, ADR 1870), as declared. */
  brief?: BriefDefinition;
  calendar?: { date: string; end?: string | undefined };
  /** The archetype it took (stage 89, ADR 1140), as declared. */
  archetype?:
    | {
        name: string;
        fields?: Record<string, string> | undefined;
        states?: Record<string, string> | undefined;
      }
    | undefined;
  /** The roles parties can have on its records (stage 89 step 5, ADR 1141). */
  parties?: { roles: { value: string; label: string }[] };
}

export type FieldDefinitionJson = FieldManifest & {
  /** Formula fields: the result type, set when the formula compiled. */
  resultType?: string;
  /** Fields with editableOptions whose options an admin edited: the declared options. */
  declaredOptions?: FieldManifest["options"];
};

export interface ObjectState {
  name: string;
  extensionId: string;
  localName: string;
  tableName: string;
  status: "active" | "hidden";
  hiddenAt: string | null;
  definition: ObjectDefinitionJson;
  createdAt: string;
  updatedAt: string;
}

export interface FieldState {
  id?: number;
  extensionId: string;
  object: string;
  localName: string;
  name: string;
  tableName: string;
  columnName: string | null;
  type: FieldTypeName;
  definition: FieldDefinitionJson;
  status: "active" | "hidden";
  hiddenAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SchemaState {
  objects: ObjectState[];
  fields: FieldState[];
  /** Indexes on x_* tables (from the schema's catalogue), so the reconciler can add and drop its own. */
  indexes?: { name: string; table: string }[];
}

/** Reads the reconciler's state tables. */
export async function loadSchemaState(db: Kysely<CoreDatabase>): Promise<SchemaState> {
  const [objects, fields, indexes] = await Promise.all([
    db.selectFrom("core_extension_objects").selectAll().orderBy("name").execute(),
    db.selectFrom("core_extension_fields").selectAll().orderBy("id").execute(),
    catalogue(db, ["index"]),
  ]);
  return {
    indexes: indexes
      .filter((index) => index.table.startsWith("x_") && index.sql !== null)
      .map((index) => ({ name: index.name, table: index.table })),
    objects: objects.map((row) => ({
      name: row.name,
      extensionId: row.extension_id,
      localName: row.local_name,
      tableName: row.table_name,
      status: row.status,
      hiddenAt: row.hidden_at,
      definition: jsonColumn<ObjectDefinitionJson>(row.definition),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
    fields: fields.map((row) => ({
      id: row.id,
      extensionId: row.extension_id,
      object: row.object,
      localName: row.local_name,
      name: row.name,
      tableName: row.table_name,
      columnName: row.column_name,
      type: row.type as FieldTypeName,
      definition: jsonColumn<FieldDefinitionJson>(row.definition),
      status: row.status,
      hiddenAt: row.hidden_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// Formula environments

const CORE_FORMULA_TYPES: Partial<
  Record<FieldType, "text" | "number" | "boolean" | "date" | "datetime">
> = {
  text: "text",
  id: "text",
  enum: "text",
  number: "number",
  boolean: "boolean",
  date: "date",
  datetime: "datetime",
};

/** Core fields of a core object a formula may read: single-valued registry fields with a column. */
export function coreFormulaFields(
  target: CoreTarget,
  alias = "b",
): Record<string, FormulaFieldRef> {
  const env: Record<string, FormulaFieldRef> = {};
  const fields: readonly FieldDefinition[] = CORE_OBJECTS[target].fields;
  for (const field of fields) {
    const type = CORE_FORMULA_TYPES[field.type];
    if (!field.column || field.related || !type) continue;
    env[field.name] = { type, sql: `${alias}.${ident(field.column)}` };
  }
  return env;
}

/** Adds `fields` (one extension's, on one object) to a formula environment. */
function addFields(
  env: Record<string, FormulaFieldRef>,
  fields: FieldState[],
  alias: string,
  local: boolean,
) {
  for (const field of fields) {
    const key = local ? field.localName : field.name;
    if (field.type === "formula") {
      env[key] = { expression: field.definition.expression ?? "" };
      continue;
    }
    const type = formulaTypeOf(field.type, field.definition.many);
    if (type && field.columnName) env[key] = { type, sql: `${alias}.${ident(field.columnName)}` };
  }
}

/**
 * The environment a formula of extension `extension` on `object` compiles in: the object's base
 * fields and the extension's own fields on it (by their local names).
 */
export function formulaEnvironment(
  state: SchemaState,
  object: string,
  extension: string,
): FormulaEnvironment {
  const active = state.fields.filter((f) => f.status === "active" && f.object === object);
  const env: Record<string, FormulaFieldRef> = {};
  if (isCoreTarget(object)) {
    Object.assign(env, coreFormulaFields(object, "b"));
  } else {
    env.createdAt = { type: "datetime", sql: "t.created_at" };
    env.updatedAt = { type: "datetime", sql: "t.updated_at" };
    const owner = splitObjectName(object)?.extension;
    // When the current version went live, and its number (ADR 0706): the rec_* view's join of the
    // current version (publishedView), for a formula of the publishable object's own fields.
    const own = state.objects.find((o) => o.name === object);
    if (own?.definition.publishable && owner === extension) {
      env.publishedAt = { type: "datetime", sql: "pub.published_at" };
      env.publishedVersion = { type: "number", sql: "pub.version" };
    }
    addFields(
      env,
      active.filter((f) => f.extensionId === owner),
      "t",
      true,
    );
  }
  if (isCoreTarget(object) || splitObjectName(object)?.extension !== extension) {
    addFields(
      env,
      active.filter((f) => f.extensionId === extension),
      `s_${ident(extension)}`,
      true,
    );
  }
  return { fields: env };
}

// ---------------------------------------------------------------------------------------------
// rec_* views

export interface ViewBuild {
  /** `DROP VIEW IF EXISTS` for every view the reconciler owns (current and stale). */
  drops: string[];
  creates: string[];
  /** Formulas that failed to compile, by field. */
  errors: { object: string; field: string; error: FormulaError }[];
  /** Compiled formula result types, keyed `object|name`. */
  formulaTypes: Map<string, string>;
}

function compileIn(
  state: SchemaState,
  field: FieldState,
  build: ViewBuild,
): { sql: string; type: string } | null {
  try {
    const compiled = compileFormula(
      field.definition.expression ?? "",
      formulaEnvironment(state, field.object, field.extensionId),
      field.localName,
    );
    build.formulaTypes.set(`${field.object}|${field.name}`, compiled.type);
    return compiled;
  } catch (error) {
    if (error instanceof FormulaError) {
      build.errors.push({ object: field.object, field: field.name, error });
      return null;
    }
    throw error;
  }
}

/** Side-table joins and columns of every extension's fields on `object` (other than its owner). */
function foreignColumns(
  state: SchemaState,
  object: string,
  owner: string | null,
  idRef: string,
  build: ViewBuild,
): { joins: string[]; columns: string[] } {
  const fields = state.fields.filter(
    (f) => f.status === "active" && f.object === object && f.extensionId !== owner,
  );
  const extensions = [...new Set(fields.map((f) => f.extensionId))].sort();
  const joins: string[] = [];
  const columns: string[] = [];
  for (const extension of extensions) {
    const own = fields.filter((f) => f.extensionId === extension);
    const alias = `s_${ident(extension)}`;
    const table = own.find((f) => f.columnName)?.tableName;
    if (table) joins.push(`LEFT JOIN ${ident(table)} ${alias} ON ${alias}.id = ${idRef}`);
    for (const field of own) {
      const as = viewColumnName(extension, object, field.localName);
      if (field.type === "formula") {
        const compiled = compileIn(state, field, build);
        columns.push(`${compiled ? compiled.sql : "NULL"} AS ${as}`);
      } else if (field.columnName && table) {
        columns.push(`${alias}.${ident(field.columnName)} AS ${as}`);
        columns.push(...documentPathColumns(field, alias, object));
      }
    }
  }
  return { joins, columns };
}

/**
 * The rec_* views for the given state: the four core objects (base view + side tables) and every
 * active extension object, on Postgres. Formulas
 * compile here; one that fails yields NULL and an error.
 */
export function buildViews(state: SchemaState): ViewBuild {
  const build: ViewBuild = {
    drops: [],
    creates: [],
    errors: [],
    formulaTypes: new Map(),
  };
  for (const [object, target] of Object.entries(CORE_TARGETS)) {
    const { joins, columns } = foreignColumns(state, object, null, "b.id", build);
    build.drops.push(`DROP VIEW IF EXISTS ${target.view}`);
    build.creates.push(
      `CREATE VIEW ${target.view} AS SELECT ${["b.*", ...columns].join(", ")} FROM ${target.base} b${joins.length ? ` ${joins.join(" ")}` : ""}`,
    );
  }
  for (const object of state.objects) {
    const view = objectView(object.extensionId, object.localName);
    build.drops.push(`DROP VIEW IF EXISTS ${view}`);
    if (object.status !== "active") continue;
    const own = state.fields.filter(
      (f) =>
        f.status === "active" && f.object === object.name && f.extensionId === object.extensionId,
    );
    const columns = ["t.id", "t.created_at", "t.updated_at", "t.created_by"];
    for (const field of own) {
      const as = viewColumnName(object.extensionId, object.name, field.localName);
      if (field.type === "formula") {
        const compiled = compileIn(state, field, build);
        columns.push(`${compiled ? compiled.sql : "NULL"} AS ${as}`);
      } else if (field.columnName) {
        columns.push(`t.${ident(field.columnName)} AS ${as}`);
        columns.push(...documentPathColumns(field, "t", object.name));
      }
    }
    const foreign = foreignColumns(state, object.name, object.extensionId, "t.id", build);
    columns.push(...foreign.columns);
    const joins = [...foreign.joins];
    if (object.definition.capacity) {
      const capacity = capacityView(object.name, object.definition.capacity.keeps !== undefined);
      columns.push(...capacity.columns);
      joins.push(...capacity.joins);
    }
    if (object.definition.stock) {
      const stock = stockView(object.name);
      columns.push(...stock.columns);
      joins.push(...stock.joins);
    }
    if (object.definition.publishable) {
      const published = publishedView(object.name);
      columns.push(...published.columns);
      joins.push(...published.joins);
    }
    const allowance = object.definition.allowance;
    if (allowance && "holds" in allowance) {
      const held = allowanceView(object.name);
      columns.push(...held.columns);
      joins.push(...held.joins);
    }
    const select = `SELECT ${columns.join(", ")} FROM ${ident(object.tableName)} t${joins.length ? ` ${joins.join(" ")}` : ""} WHERE t.deleted_at IS NULL`;
    const isPrivate = privateCondition(object, own);
    build.creates.push(
      `CREATE VIEW ${view} AS ${select}${isPrivate ? ` AND NOT ${isPrivate}` : ""}`,
    );
    // The records kept to their customer and who looks after them (ADR 2030): the same columns,
    // in a view of their own that nothing but the visibility seam reads.
    if (isPrivate) {
      build.creates.push(`CREATE VIEW ${privateViewOf(object.name)} AS ${select} AND ${isPrivate}`);
    }
    if (object.definition.publishable) {
      build.creates.push(liveViewSql(object, own));
    }
  }
  // The live views of objects that are no longer publishable (or gone) go with the rest.
  for (const object of state.objects) {
    build.drops.push(`DROP VIEW IF EXISTS ${liveViewOf(object.name)}`);
    build.drops.push(`DROP VIEW IF EXISTS ${privateViewOf(object.name)}`);
  }
  return build;
}

/**
 * The live view of a publishable object (stage 28, ADR 0442): `pub_x_<ext>_<object>`, what the
 * public reads. One row per live record that has a current version, with the columns of its
 * rec_* view: a content field's value (and a declared path of a content document) from the
 * current version, never the working copy; any other field of the object's own from the record,
 * as the host keeps it (its slug, a state the public's `when` tests); formulas and other
 * extensions' fields absent (NULL), since they read the working copy. `updated_at` is when the
 * version was published. Not a rec_* view: `query.sql` does not read it, and nothing but the
 * visibility seam's public source does (visibility/public.ts).
 */
function liveViewSql(object: ObjectState, own: FieldState[]): string {
  const publishable = object.definition.publishable as NonNullable<
    ObjectDefinitionJson["publishable"]
  >;
  const content = new Set(publishable.content);
  const columns = ["t.id", "t.created_at", "pub.published_at AS updated_at", "t.created_by"];
  for (const field of own) {
    // A restricted value is in no view (ADR 0811), this one least of all.
    if (isRestrictedField(field.definition)) continue;
    const as = viewColumnName(object.extensionId, object.name, field.localName);
    if (field.type === "formula" || !field.columnName) {
      columns.push(`NULL AS ${as}`);
      continue;
    }
    if (!content.has(field.localName)) {
      columns.push(`t.${ident(field.columnName)} AS ${as}`);
      columns.push(...documentPathColumns(field, "t", object.name));
      continue;
    }
    // The content field's value, as its column holds it: a document's JSON, a scalar's own type.
    columns.push(`${jsonRead("pub.content", field.localName, contentType(field))} AS ${as}`);
    if (field.type === "document") {
      for (const [name, spec] of Object.entries(field.definition.paths ?? {})) {
        const read = jsonRead(
          "pub.content",
          `${field.localName}.${spec.path}`,
          spec.count ? "count" : documentPathType(field, spec),
        );
        columns.push(`${read} AS ${viewColumnName(field.extensionId, object.name, name)}`);
      }
    }
  }
  const joins = [
    `JOIN core_publish_version pub ON pub.object_type = ${sqlString(object.name)} AND pub.record_id = t.id AND ${currentVersion()}`,
  ];
  if (object.definition.capacity) {
    const view = capacityView(object.name, object.definition.capacity.keeps !== undefined);
    columns.push(...view.columns);
    joins.push(...view.joins);
  }
  if (object.definition.stock) {
    const view = stockView(object.name);
    columns.push(...view.columns);
    joins.push(...view.joins);
  }
  columns.push(
    `pub.version AS ${PUBLISHED_COLUMNS.publishedVersion}`,
    `pub.published_at AS ${PUBLISHED_COLUMNS.publishedAt}`,
    `'published' AS ${PUBLISHED_COLUMNS.publishState}`,
    `NULL AS ${PUBLISHED_COLUMNS.publishAt}`,
  );
  return `CREATE VIEW ${liveViewOf(object.name)} AS SELECT ${columns.join(", ")} FROM ${ident(object.tableName)} t ${joins.join(" ")} WHERE t.deleted_at IS NULL`;
}

/** The live view of a publishable object: `pub_x_<ext>_<object>` (ADR 0442). */
export function liveViewOf(objectName: string): string {
  const parts = splitObjectName(objectName);
  if (!parts) throw new Error(`Not an extension object: ${objectName}`);
  return ident(`pub_x_${parts.extension}_${parts.object}`);
}

/**
 * The view of an object's private records: `own_x_<ext>_<object>` (ADR 2030). Not a rec_* view:
 * `query.sql` refuses it and its reader has no grant on it. visibility/private.ts reads it.
 */
export function privateViewOf(objectName: string): string {
  const parts = splitObjectName(objectName);
  if (!parts) throw new Error(`Not an extension object: ${objectName}`);
  return ident(`own_x_${parts.extension}_${parts.object}`);
}

/** Whether a row aliased `t` is private, as SQL that is never null; null: the object has none. */
function privateCondition(object: ObjectState, own: FieldState[]): string | null {
  const kept = object.definition.customer?.private;
  if (kept === undefined) return null;
  if (kept === true || kept === "alone") return "true";
  const column = own.find((f) => f.localName === kept.field)?.columnName;
  // Its field is gone: no record is anyone's to read (fail closed).
  if (!column) return "true";
  return `(coalesce(t.${ident(column)}, '') IN (${kept.in.map(sqlString).join(", ")}))`;
}

const sqlString = (value: string) => `'${value.replaceAll("'", "''")}'`;

/**
 * The current version's row (ADR 0446): `current` is a flag, `boolean` on Postgres. SQLite keeps
 * `= 1`, which its one-current-row partial index is written with.
 */
const currentVersion = () => "pub.current";

/** What a JSON path of a view column reads as: a scalar's type, a count, or JSON itself. */
type JsonReadType = "text" | "number" | "boolean" | "json" | "count";

/**
 * A key path (`a.b`, checked camelCase keys) read from a JSON column, as the view's column. SQLite's
 * `json_extract` gives a scalar in its own type and an object or array as JSON text, and
 * `json_array_length` a count (0 for what is not an array, null for nothing there). Postgres's
 * `#>>` gives text, cast to the scalar's type; `#>` gives `jsonb`.
 */
function jsonRead(column: string, path: string, type: JsonReadType): string {
  const keys = `'{${path.split(".").join(",")}}'`;
  switch (type) {
    case "count": {
      const at = `${column} #> ${keys}`;
      return `(CASE WHEN ${at} IS NULL THEN NULL WHEN jsonb_typeof(${at}) = 'array' THEN jsonb_array_length(${at}) ELSE 0 END)`;
    }
    case "number":
      return `CAST(${column} #>> ${keys} AS double precision)`;
    case "boolean":
      return `CAST(${column} #>> ${keys} AS boolean)`;
    case "json":
      return `(${column} #> ${keys})`;
    default:
      return `(${column} #>> ${keys})`;
  }
}

/** How a content field's value is read from a version's JSON: as its column holds it. */
function contentType(field: FieldState): JsonReadType {
  const type = field.type as FieldTypeName;
  if (isDocumentType(type) || type === "multiSelect" || field.definition.many) return "json";
  if (type === "boolean") return "boolean";
  const storage = FIELD_TYPE_REGISTRY[type]?.storage;
  return storage === "REAL" || storage === "INTEGER" ? "number" : "text";
}

/** The type a document field's declared path reaches (text when the schema cannot say). */
function documentPathType(
  field: FieldState,
  spec: { path: string; count?: boolean | undefined },
): JsonReadType {
  const schema = field.definition.schema as unknown as DocumentSchema | undefined;
  if (!schema) return "text";
  const reached = documentPathNode(schema, spec);
  if (typeof reached === "string") return "text";
  return reached.type === "number" ? "number" : reached.type === "boolean" ? "boolean" : "text";
}

/**
 * The capacity values of an object's view (stage 26, ADR 0431): its counter and its pool's
 * counter, joined by primary key. `available` is the fewer of the record's and the pool's places
 * left, null when both are unlimited.
 */
function capacityView(object: string, keeps: boolean): { joins: string[]; columns: string[] } {
  const name = `'${object.replaceAll("'", "''")}'`;
  // SQLite's scalar max and min are Postgres's greatest and least (no argument here is null).
  const [max, min] = ["greatest", "least"];
  const left = (alias: string) => `${max}(${alias}.places - ${alias}.held - ${alias}.taken, 0)`;
  return {
    joins: [
      `LEFT JOIN core_capacity cap ON cap.object_type = ${name} AND cap.record_id = t.id`,
      "LEFT JOIN core_capacity capp ON capp.object_type = cap.pool_object_type AND capp.record_id = cap.pool_record_id",
    ],
    columns: [
      // What is kept back (ADR 2333) is held on the counter too, for nobody.
      keeps
        ? `coalesce(cap.held, 0) - coalesce((SELECT kept.quantity FROM core_capacity_claim kept WHERE kept.id = 'kept:' || ${name} || ':' || t.id AND kept.state = 'held'), 0) AS ${CAPACITY_COLUMNS.held}`
        : `coalesce(cap.held, 0) AS ${CAPACITY_COLUMNS.held}`,
      `coalesce(cap.taken, 0) AS ${CAPACITY_COLUMNS.taken}`,
      `CASE WHEN cap.places IS NULL AND capp.places IS NULL THEN NULL WHEN capp.places IS NULL THEN ${left("cap")} WHEN cap.places IS NULL THEN ${left("capp")} ELSE ${min}(${left("cap")}, ${left("capp")}) END AS ${CAPACITY_COLUMNS.available}`,
    ],
  };
}

/**
 * The stock values of an object's view (stage 37, ADR 0680): from its counter on core_capacity,
 * on hand is places - taken (what came in less what was sold) and available is on hand - held. A
 * record counted as another (ADR 1930) has that record's: its counter names it as its pool.
 */
function stockView(object: string): { joins: string[]; columns: string[] } {
  const name = `'${object.replaceAll("'", "''")}'`;
  const max = "greatest";
  const counted = (column: string) =>
    `coalesce(CASE WHEN stk.pool_record_id IS NULL THEN stk.${column} ELSE stkp.${column} END, 0)`;
  const onHand = `(${counted("places")} - ${counted("taken")})`;
  const held = counted("held");
  // Nobody counts it (ADR 2451): no numbers at all, not none.
  const off = "stk.record_id IS NOT NULL AND stk.places IS NULL AND stk.pool_record_id IS NULL";
  const known = (value: string) => `CASE WHEN ${off} THEN NULL ELSE ${value} END`;
  return {
    joins: [
      `LEFT JOIN core_capacity stk ON stk.object_type = ${name} AND stk.record_id = t.id`,
      "LEFT JOIN core_capacity stkp ON stkp.object_type = stk.pool_object_type AND stkp.record_id = stk.pool_record_id",
    ],
    columns: [
      `${known(onHand)} AS ${STOCK_COLUMNS.onHand}`,
      `${held} AS ${STOCK_COLUMNS.held}`,
      `${known(`${max}(${onHand} - ${held}, 0)`)} AS ${STOCK_COLUMNS.available}`,
    ],
  };
}

/**
 * The allowance values of a holder's view (stage 32b, ADR 0493): uses spent in the current period
 * and uses left now, from rec_allowance (migration 0533) over its terms row, which every write and
 * the reconciler's backfill keep.
 */
function allowanceView(object: string): { joins: string[]; columns: string[] } {
  const name = `'${object.replaceAll("'", "''")}'`;
  return {
    joins: [`LEFT JOIN rec_allowance alw ON alw.object_type = ${name} AND alw.record_id = t.id`],
    columns: [
      `coalesce(alw.used, 0) AS ${ALLOWANCE_COLUMNS.used}`,
      // No terms row (never written since a reconcile's backfill): nothing can be spent yet.
      `CASE WHEN alw.record_id IS NULL THEN 0 ELSE alw."left" END AS ${ALLOWANCE_COLUMNS.left}`,
    ],
  };
}

/**
 * The declared paths of a document field (ADR 0445) as view columns: the path's value (`jsonRead`),
 * or the length of the array there for a count. Paths are checked keys (`documentJsonPath`);
 * their column names are made like a field's.
 */
function documentPathColumns(field: FieldState, alias: string, object: string): string[] {
  if (field.type !== "document" || !field.columnName) return [];
  const column = `${alias}.${ident(field.columnName)}`;
  return Object.entries(field.definition.paths ?? {}).map(([name, spec]) => {
    const read = jsonRead(column, spec.path, spec.count ? "count" : documentPathType(field, spec));
    return `${read} AS ${viewColumnName(field.extensionId, object, name)}`;
  });
}

/** The registry fields of a document field's declared paths: read-only, filterable, sortable. */
function documentPathFields(field: FieldState, object: string): FieldDefinition[] {
  if (field.type !== "document") return [];
  const schema = field.definition.schema as unknown as DocumentSchema | undefined;
  if (!schema) return [];
  return Object.entries(field.definition.paths ?? {}).flatMap(([local, spec]) => {
    const reached = documentPathNode(schema, spec);
    if (typeof reached === "string") return [];
    const fieldType =
      reached.type === "boolean" ? "boolean" : reached.type === "number" ? "number" : "text";
    return [
      {
        name: registryFieldName(field.extensionId, object, local),
        label: spec.label,
        type: reached.type,
        column: viewColumnName(field.extensionId, object, local),
        filterable: true,
        sortable: true,
        readOnly: true,
        extension: field.extensionId,
        fieldType,
        options: { documentPath: { field: field.name, path: spec.path, count: spec.count } },
        ...(spec.description ? { description: spec.description } : {}),
      } satisfies FieldDefinition,
    ];
  });
}

/**
 * The published version of a publishable object's records (ADR 0446): the current row of
 * `core_publish_version`, joined by its primary key's prefix and the one-current-row index.
 */
function publishedView(object: string): { joins: string[]; columns: string[] } {
  const name = sqlString(object);
  return {
    joins: [
      `LEFT JOIN core_publish_version pub ON pub.object_type = ${name} AND pub.record_id = t.id AND ${currentVersion()}`,
      `LEFT JOIN core_publish_schedule sch ON sch.object_type = ${name} AND sch.record_id = t.id`,
    ],
    columns: [
      `pub.version AS ${PUBLISHED_COLUMNS.publishedVersion}`,
      `pub.published_at AS ${PUBLISHED_COLUMNS.publishedAt}`,
      // Stage 28 (ADR 0441): the state is read from the versions and the schedule, never kept
      // beside them, so it cannot disagree with what the public is given.
      `CASE WHEN pub.version IS NOT NULL THEN 'published' WHEN sch.record_id IS NOT NULL THEN 'scheduled' WHEN EXISTS (SELECT 1 FROM core_publish_version v WHERE v.object_type = ${name} AND v.record_id = t.id) THEN 'unpublished' ELSE 'draft' END AS ${PUBLISHED_COLUMNS.publishState}`,
      `sch.publish_at AS ${PUBLISHED_COLUMNS.publishAt}`,
    ],
  };
}

/** View columns of the published version: no declared field's column can start with `_`. */
export const PUBLISHED_COLUMNS = {
  publishedVersion: "_pub_version",
  publishedAt: "_pub_at",
  publishState: "_pub_state",
  publishAt: "_pub_due",
} as const;

/** Where a publishable record is (ADR 0441). */
export const PUBLISH_STATES = ["draft", "scheduled", "published", "unpublished"] as const;
export type PublishState = (typeof PUBLISH_STATES)[number];

/** The read-only published values on every record of a publishable object (ADR 0446). */
export const PUBLISHED_FIELDS: readonly FieldDefinition[] = [
  {
    name: "publishedVersion",
    label: "Published version",
    type: "number",
    column: PUBLISHED_COLUMNS.publishedVersion,
    filterable: true,
    sortable: true,
    readOnly: true,
    description: "The version readers are given. Empty: never published.",
  },
  {
    name: "publishedAt",
    label: "Published",
    type: "datetime",
    column: PUBLISHED_COLUMNS.publishedAt,
    filterable: true,
    sortable: true,
    readOnly: true,
    description: "When that version was published.",
  },
  {
    name: "publishState",
    label: "Publishing",
    type: "enum",
    enumValues: PUBLISH_STATES,
    column: PUBLISHED_COLUMNS.publishState,
    filterable: true,
    sortable: true,
    readOnly: true,
    description:
      "draft (never published), scheduled (to be published at publishAt), published (the public " +
      "reads its current version) or unpublished (versions kept, none read).",
  },
  {
    name: "publishAt",
    label: "Scheduled for",
    type: "datetime",
    column: PUBLISHED_COLUMNS.publishAt,
    filterable: true,
    sortable: true,
    readOnly: true,
    description: "When a scheduled publish goes live. Empty: nothing is scheduled.",
  },
];

/** View columns of the capacity values: no declared field's column can start with `_`. */
export const CAPACITY_COLUMNS = {
  held: "_cap_held",
  taken: "_cap_taken",
  available: "_cap_available",
} as const;

/** The read-only capacity values on every record of an object with a capacity (CAPACITY_VALUES). */
export const CAPACITY_FIELDS: readonly FieldDefinition[] = [
  {
    name: "held",
    label: "Held",
    type: "number",
    column: CAPACITY_COLUMNS.held,
    filterable: true,
    sortable: true,
    readOnly: true,
    description: "Places held while someone pays.",
  },
  {
    name: "taken",
    label: "Taken",
    type: "number",
    column: CAPACITY_COLUMNS.taken,
    filterable: true,
    sortable: true,
    readOnly: true,
    description: "Places taken by paid orders.",
  },
  {
    name: "available",
    label: "Available",
    type: "number",
    column: CAPACITY_COLUMNS.available,
    filterable: true,
    sortable: true,
    readOnly: true,
    description: "Places left (the record's and its pool's, whichever is fewer). Empty: unlimited.",
  },
];

/** View columns of the stock values: no declared field's column can start with `_`. */
export const STOCK_COLUMNS = {
  onHand: "_stk_on_hand",
  held: "_stk_held",
  available: "_stk_available",
} as const;

/** The read-only stock values on every record of an object with stock (STOCK_VALUES). */
export const STOCK_FIELDS: readonly FieldDefinition[] = [
  {
    name: "onHand",
    label: "On hand",
    type: "number",
    column: STOCK_COLUMNS.onHand,
    filterable: true,
    sortable: true,
    readOnly: true,
    description: "How many there are, sold ones gone. Changed only by stock movements.",
  },
  {
    name: "held",
    label: "Held",
    type: "number",
    column: STOCK_COLUMNS.held,
    filterable: true,
    sortable: true,
    readOnly: true,
    description: "How many orders being paid for hold.",
  },
  {
    name: "available",
    label: "Available",
    type: "number",
    column: STOCK_COLUMNS.available,
    filterable: true,
    sortable: true,
    readOnly: true,
    description: "On hand less held: how many can be sold now.",
  },
];

/** View columns of the allowance values: no declared field's column can start with `_`. */
export const ALLOWANCE_COLUMNS = { used: "_alw_used", left: "_alw_left" } as const;

/** The read-only allowance values on every record of a holder object (ALLOWANCE_VALUES). */
export const ALLOWANCE_FIELDS: readonly FieldDefinition[] = [
  {
    name: "used",
    label: "Used",
    type: "number",
    column: ALLOWANCE_COLUMNS.used,
    filterable: true,
    sortable: true,
    readOnly: true,
    description: "Uses spent in the current period (this week, this month, or in all).",
  },
  {
    name: "left",
    label: "Left",
    type: "number",
    column: ALLOWANCE_COLUMNS.left,
    filterable: true,
    sortable: true,
    readOnly: true,
    description: "Uses that can be spent now in the current period. Empty: unlimited.",
  },
];

/** The allowance declaration with registry field names, or undefined (ADR 0493). */
function allowanceDefinition(object: ObjectState): ObjectDefinition["allowance"] {
  const declared = object.definition.allowance;
  if (!declared) return undefined;
  const qualify = (target: string) =>
    target.includes(".") ? target : `${object.extensionId}.${target}`;
  if ("holds" in declared) {
    const h = declared.holds;
    return {
      kind: "holder",
      person: h.person,
      uses: h.uses,
      per: typeof h.per === "string" ? { fixed: h.per } : { field: h.per.field },
      spendsOn: spendsOnList(h).map((s) => ({
        object: qualify(s.object),
        when: (s.when ?? []).map((c) => ({ ...c })),
        ...(s.apart ? { apart: { ...s.apart } } : {}),
        ...(s.takes ? { takes: s.takes } : {}),
      })),
      ...(h.from ? { from: h.from } : {}),
      ...(h.until ? { until: h.until } : {}),
      live: h.live ? [...h.live] : null,
      ...(h.zone ? { zone: h.zone } : {}),
      emptyIsUnlimited: h.emptyIsUnlimited === true,
      ...(h.windows ? { windows: { ...h.windows } } : {}),
      ...(h.starts ? { starts: { ...h.starts } } : {}),
      ...(h.within ? { within: h.within } : {}),
    };
  }
  const sp = declared.spends;
  return {
    kind: "spender",
    person: sp.person,
    holder: sp.holder,
    spendIn: [...sp.spendIn],
    returnIn: [...sp.returnIn],
    ...(sp.at ? { at: sp.at } : {}),
    copy: { ...(sp.copy ?? {}) },
    local: { ...(sp.local ?? {}) },
    ...(sp.movedFrom ? { movedFrom: { ...sp.movedFrom } } : {}),
    paidBy: [...(sp.paidBy ?? [])],
    ...(sp.waived ? { waived: sp.waived } : {}),
    ...(sp.units ? { units: { field: sp.units.field, from: [...sp.units.from] } } : {}),
    ...(sp.owed ? { owed: { ...sp.owed } } : {}),
    ...(sp.released ? { released: sp.released } : {}),
    came: [...(sp.came ?? [])],
    ...(sp.makeUp
      ? {
          makeUp: {
            ...sp.makeUp,
            object: qualify(sp.makeUp.object),
            ...(sp.makeUp.terms
              ? { terms: { ...sp.makeUp.terms, object: qualify(sp.makeUp.terms.object) } }
              : {}),
          },
        }
      : {}),
  };
}

/** The capacity declaration with registry field names, or undefined. */
function capacityDefinition(object: ObjectState, own: FieldState[]): ObjectDefinition["capacity"] {
  const declared = object.definition.capacity;
  if (!declared) return undefined;
  const nameOf = (local: string) => own.find((f) => f.localName === local)?.name ?? local;
  const poolField = declared.pool ? own.find((f) => f.localName === declared.pool) : undefined;
  return {
    places: nameOf(declared.places),
    ...(poolField?.definition.to
      ? { pool: { field: poolField.name, object: poolField.definition.to } }
      : {}),
    show: declared.show ?? "availability",
    ...(declared.lowAt !== undefined ? { lowAt: declared.lowAt } : {}),
    ...(declared.showSetting ? { showSetting: declared.showSetting } : {}),
    ...(declared.going
      ? {
          going: {
            setting: declared.going.setting,
            until: nameOf(declared.going.until),
            when: { field: nameOf(declared.going.when.field), in: declared.going.when.in },
          },
        }
      : {}),
    releaseOnRefund: declared.releaseOnRefund ?? true,
    ...(declared.keeps ? { keeps: declared.keeps } : {}),
  };
}

/** The stock declaration with registry field names, or undefined (ADR 0680). */
function stockDefinition(object: ObjectState, own: FieldState[]): ObjectDefinition["stock"] {
  const declared = object.definition.stock;
  if (!declared) return undefined;
  const nameOf = (local: string) => own.find((f) => f.localName === local)?.name ?? local;
  return {
    ...(declared.reorderAt ? { reorderAt: nameOf(declared.reorderAt) } : {}),
    ...(declared.reorderQty ? { reorderQty: nameOf(declared.reorderQty) } : {}),
    show: declared.show ?? "availability",
    ...(declared.lowAt !== undefined ? { lowAt: declared.lowAt } : {}),
    ...(declared.notify ? { notify: declared.notify } : {}),
    ...(declared.places ? { places: declared.places } : {}),
    ...(declared.placesAt ? { placesAt: declared.placesAt } : {}),
    ...(declared.startsOff ? { startsOff: true } : {}),
  };
}

/** The stockMoves declaration (ADR 0681), with registry field names and the objects it names. */
function stockMovesDefinition(
  object: ObjectState,
  own: FieldState[],
  all: readonly FieldState[],
): ObjectDefinition["stockMoves"] {
  const declared = object.definition.stockMoves;
  if (!declared) return undefined;
  const fieldOf = (local: string) => own.find((f) => f.localName === local);
  const on = fieldOf(declared.on);
  const through = declared.through ? fieldOf(declared.through) : undefined;
  if (!on?.definition.to || (declared.through && !through?.definition.to)) return undefined;
  const nameOf = (local: string | undefined) =>
    local === undefined ? undefined : (fieldOf(local)?.name ?? local);
  const kind =
    declared.kind ??
    (declared.move === "add" ? "received" : declared.move === "set" ? "counted" : "written_off");
  // The place is a field of the record whose state moves the stock: this object's, or the one
  // `through` points to.
  const holder = through?.definition.to ?? object.name;
  const place = declared.place
    ? all.find(
        (f) =>
          f.object === holder &&
          f.extensionId === object.extensionId &&
          f.localName === declared.place,
      )
    : undefined;
  return {
    move: declared.move,
    on: on.name,
    object: on.definition.to,
    quantity: nameOf(declared.quantity) as string,
    when: declared.when,
    ...(through ? { through: through.name, throughObject: through.definition.to } : {}),
    kind: kind as NonNullable<ObjectDefinition["stockMoves"]>["kind"],
    ...(declared.unitCost ? { unitCost: nameOf(declared.unitCost) } : {}),
    ...(declared.note ? { note: nameOf(declared.note) } : {}),
    ...(place ? { place: place.name } : {}),
  };
}

/** The claimant declaration (ADR 0501), with the claimed object's registry name. */
function claimsDefinition(
  object: ObjectState,
  own: FieldState[],
): Pick<ObjectDefinition, "claims"> {
  const declared = object.definition.claims;
  if (!declared) return {};
  const on = own.find((f) => f.localName === declared.on);
  if (!on?.definition.to) return {};
  const waitlist = declared.waitlist;
  const named = (local: string | undefined) =>
    local === undefined ? undefined : (own.find((f) => f.localName === local)?.name ?? local);
  return {
    claims: {
      on: on.name,
      object: on.definition.to,
      held: [...(declared.held ?? [])],
      confirmed: [...(declared.confirmed ?? [])],
      ...(declared.unless
        ? {
            unless: {
              field: named(declared.unless.field) as string,
              allowed: declared.unless.allowed,
            },
          }
        : {}),
      ...(waitlist
        ? {
            waitlist: {
              state: waitlist.state,
              promote: waitlist.promote,
              until: waitlist.until,
              promotedAt: named(waitlist.promotedAt),
              passedOverAt: named(waitlist.passedOverAt),
              passedOverReason: named(waitlist.passedOverReason),
              order: named(waitlist.order),
              most: waitlist.most,
              drop: waitlist.drop
                ? { ...waitlist.drop, until: named(waitlist.drop.until) as string }
                : undefined,
              offers: waitlist.offers
                ? {
                    ...waitlist.offers,
                    askedAt: named(waitlist.offers.askedAt) as string,
                    answerBy: named(waitlist.offers.answerBy) as string,
                    answer: named(waitlist.offers.answer) as string,
                    answeredAt: named(waitlist.offers.answeredAt) as string,
                    toldAt: named(waitlist.offers.toldAt) as string,
                    // An object of the same extension: its own fields keep their names.
                    watch: waitlist.offers.watch
                      ? {
                          ...waitlist.offers.watch,
                          object: `${object.extensionId}.${waitlist.offers.watch.object}`,
                        }
                      : undefined,
                  }
                : undefined,
            },
          }
        : {}),
    },
  };
}

/** The recurring declaration (ADR 0500), with the objects' registry names. */
/** The intake declaration (ADR 0720), with a submission's form object's registry name. */
function intakeDefinition(
  object: ObjectState,
  own: readonly FieldState[],
): Pick<ObjectDefinition, "intake"> {
  const declared = object.definition.intake;
  if (!declared) return {};
  if (declared.role !== "submission") return { intake: declared };
  const formObject = own.find((f) => f.localName === declared.form)?.definition.to ?? "";
  return { intake: { ...declared, formObject } };
}

/** The staffed declaration (ADR 0621), with the account holder's registry name. */
function staffedDefinition(
  object: ObjectState,
  own: readonly FieldState[],
): Pick<ObjectDefinition, "staffed"> {
  const declared = object.definition.staffed;
  if (!declared) return {};
  const holder = declared.who.account
    ? own.find((f) => f.localName === declared.who.field)?.definition.to
    : undefined;
  const timesFromObject = declared.timesFrom
    ? own.find((f) => f.localName === declared.timesFrom)?.definition.to
    : undefined;
  return {
    staffed: {
      ...declared,
      who: {
        field: declared.who.field,
        ...(declared.who.account ? { account: declared.who.account, object: holder } : {}),
      },
      live: [...declared.live],
      ...(declared.open
        ? {
            open: {
              ...declared.open,
              ...(declared.open.closedBy
                ? {
                    closedBy: {
                      ...declared.open.closedBy,
                      object: `${object.extensionId}.${declared.open.closedBy.object}`,
                    },
                  }
                : {}),
              ...(declared.open.held
                ? {
                    held: {
                      ...declared.open.held,
                      object: `${object.extensionId}.${declared.open.held.object}`,
                    },
                  }
                : {}),
            },
          }
        : {}),
      ...(declared.evidence
        ? {
            evidence: {
              ...declared.evidence,
              object: `${object.extensionId}.${declared.evidence.object}`,
            },
          }
        : {}),
      ...(timesFromObject ? { timesFromObject } : {}),
    },
  };
}

/**
 * Who on the staff looks after the Person a record is about (ADR 0831), as the registry holds it:
 * its live states with the field that holds them. A `live` naming states the object no longer has
 * is left out whole, so it counts nobody (fail closed).
 */
export function teamDefinition(object: {
  team?: TeamManifest;
  states?: StatesManifest;
}): Pick<ObjectDefinitionJson, "team"> {
  const { team, states } = object;
  if (!team || (team.live && !states)) return {};
  return {
    team: {
      person: team.person,
      staff: [...team.staff],
      ...(team.live && states ? { live: { field: states.field, states: [...team.live] } } : {}),
    },
  };
}

/** The workedOn declaration (ADR 0850), with the registry name of what a visit is part of. */
function workedOnDefinition(
  object: ObjectState,
  own: readonly FieldState[],
): Pick<ObjectDefinition, "workedOn"> {
  const declared = object.definition.workedOn;
  if (!declared) return {};
  const partOfObject = declared.partOf
    ? own.find((f) => f.localName === declared.partOf)?.definition.to
    : undefined;
  return {
    workedOn: {
      ...declared,
      live: [...declared.live],
      ...(partOfObject ? { partOfObject } : {}),
    },
  };
}

/** The billable declaration (ADR 0757), with the registry name of what its records belong to. */
function billableDefinition(
  object: ObjectState,
  own: readonly FieldState[],
): Pick<ObjectDefinition, "billable"> {
  const declared = object.definition.billable;
  if (!declared) return {};
  const ofObject = own.find((f) => f.localName === declared.of)?.definition.to;
  if (!ofObject) return {};
  return {
    billable: {
      ...declared,
      billTo: { ...declared.billTo },
      ofObject,
      ...(declared.takes
        ? {
            takes: {
              ...declared.takes,
              when: Object.fromEntries(
                Object.entries(declared.takes.when).map(([k, v]) => [k, [...v]]),
              ),
            },
          }
        : {}),
    },
  };
}

/** The quoted declaration (ADR 1850), its lines' object by its registry name. */
function quotedDefinition(object: ObjectState): Pick<ObjectDefinition, "quoted"> {
  const declared = object.definition.quoted;
  if (!declared) return {};
  const { lines, ...rest } = declared;
  return {
    quoted: {
      ...rest,
      ...(lines ? { lines: { ...lines, object: `${object.extensionId}.${lines.object}` } } : {}),
    },
  };
}

/** `located` and `agree` (ADR 0911), each path with the object a relation names. */
function locatedDefinition(
  object: ObjectState,
  own: readonly FieldState[],
): Pick<ObjectDefinition, "located" | "agree"> {
  const { located, agree } = object.definition;
  const path = (declared: string): LocationPath => {
    const [first, second] = declared.split(".") as [string, string | undefined];
    if (second === undefined) return { field: first };
    const viaObject = own.find((f) => f.localName === first)?.definition.to;
    return { field: second, via: first, ...(viaObject ? { viaObject } : {}) };
  };
  const at = located?.field ?? located?.path;
  return {
    ...(at ? { located: { ...path(at), ...(located?.copied ? { copied: true } : {}) } } : {}),
    ...(agree?.length ? { agree: agree.map((r) => ({ a: path(r.a), b: path(r.b) })) } : {}),
  };
}

/** The occupies declaration (ADR 0765), with the thing's and the margins' registry names. */
function occupiesDefinition(
  object: ObjectState,
  own: readonly FieldState[],
): Pick<ObjectDefinition, "occupies"> {
  const declared = object.definition.occupies;
  if (!declared) return {};
  const target = (local: string) => own.find((f) => f.localName === local)?.definition.to;
  // A field of the record, or `relation.field` of what a relation names.
  const margin = (m: { field: string } | undefined) => {
    if (!m) return undefined;
    const [first, second] = m.field.split(".") as [string, string | undefined];
    return second === undefined
      ? { field: first }
      : { field: second, via: first, viaObject: target(first) };
  };
  const before = margin(declared.before);
  const after = margin(declared.after);
  const title = margin(declared.title === undefined ? undefined : { field: declared.title });
  return {
    occupies: {
      thing: declared.thing,
      thingObject: target(declared.thing) ?? "",
      starts: declared.starts,
      ends: declared.ends,
      live: [...declared.live],
      ...(before ? { before } : {}),
      ...(after ? { after } : {}),
      ...(declared.only ? { only: [...onlyOf(declared.only)] } : {}),
      ...(declared.people ? { people: { ...declared.people } } : {}),
      ...(declared.open
        ? {
            open: {
              ...declared.open,
              length: {
                ...declared.open.length,
                object: target(declared.open.length.by) ?? "",
              },
            },
          }
        : {}),
      ...(declared.provisional ? { provisional: [...declared.provisional] } : {}),
      ...(title ? { title } : {}),
    },
  };
}

/** The checklists declaration (ADR 0650), with the template's holder's registry name. */
function checklistsDefinition(
  object: ObjectState,
  own: readonly FieldState[],
): Pick<ObjectDefinition, "checklists"> {
  const declared = object.definition.checklists;
  if (!declared) return {};
  const [first, second] = declared.template.split(".") as [string, string | undefined];
  const viaObject =
    second !== undefined ? own.find((f) => f.localName === first)?.definition.to : undefined;
  return {
    checklists: {
      template: second !== undefined ? { field: second, via: first, viaObject } : { field: first },
      who: declared.who,
      opens: declared.opens,
      closes: declared.closes,
      live: [...declared.live],
      ...(declared.oversees ? { oversees: declared.oversees } : {}),
      ...(declared.requiredFor ? { requiredFor: [...declared.requiredFor] } : {}),
      ...(declared.onMissed ? { onMissed: declared.onMissed } : {}),
    },
  };
}

/** Its names are the declaration's own: `makes` is read beside the object (repeats/index.ts). */
function repeatsDefinition(object: ObjectState): Pick<ObjectDefinition, "repeats"> {
  const declared = object.definition.repeats;
  return declared ? { repeats: declared } : {};
}

function recurringDefinition(object: ObjectState): Pick<ObjectDefinition, "recurring"> {
  const declared = object.definition.recurring;
  if (!declared) return {};
  const named = (local: string) => `${object.extensionId}.${local}`;
  return {
    recurring: {
      generates: named(declared.generates),
      link: declared.link,
      rule: { ...declared.rule },
      into: { ...declared.into },
      copy: { ...(declared.copy ?? {}) },
      cancel: declared.cancel,
      ...(declared.ended
        ? { ended: { field: declared.ended.field, in: [...declared.ended.in] } }
        : {}),
      ...(declared.closures
        ? { closures: { ...declared.closures, object: named(declared.closures.object) } }
        : {}),
      ...(declared.also ? { also: { ...declared.also, object: named(declared.also.object) } } : {}),
      horizonDays: declared.horizonDays ?? RECURRING_HORIZON_DAYS,
      ...(declared.horizonAtLeast
        ? {
            // Another extension's object carries this extension's field (ADR 0505).
            horizonAtLeast: declared.horizonAtLeast.object.includes(".")
              ? {
                  object: declared.horizonAtLeast.object,
                  field: registryFieldName(
                    object.extensionId,
                    declared.horizonAtLeast.object,
                    declared.horizonAtLeast.field,
                  ),
                }
              : {
                  object: named(declared.horizonAtLeast.object),
                  field: declared.horizonAtLeast.field,
                },
          }
        : {}),
      ...(declared.horizonSetting
        ? { horizonSetting: { extension: object.extensionId, name: declared.horizonSetting } }
        : {}),
    },
  };
}

/**
 * The sellable declaration with registry field names, or undefined (ADR 0435). The granted
 * object's fields are named by their registry names, which for an object's own fields are their
 * local names.
 */
function sellableDefinition(object: ObjectState, own: FieldState[]): ObjectDefinition["sellable"] {
  const declared = object.definition.sellable;
  if (!declared) return undefined;
  const nameOf = (local: string) => own.find((f) => f.localName === local)?.name ?? local;
  const opt = (local: string | undefined) => (local === undefined ? undefined : nameOf(local));
  const pathOf = (path: string) => (path.includes(".") ? path : nameOf(path));
  const priceField = own.find((f) => f.localName === declared.price);
  const currency = declared.currency ?? priceField?.definition.currency;
  const { amount, balanceDue } = declared.deposit ?? {};
  const grants = declared.grants;
  const finance = sellableFinance(declared.finance);
  return {
    price: nameOf(declared.price),
    ...(currency ? { currency } : {}),
    ...(declared.saleWindow
      ? {
          saleWindow: {
            from: opt(declared.saleWindow.from),
            until: opt(declared.saleWindow.until),
            membersFrom: opt(declared.saleWindow.membersFrom),
          },
        }
      : {}),
    // What the seller decides beside the price (stage 183). A path stays as declared; a field of the
    // object is named here.
    ...(declared.memberPrice
      ? {
          memberPrice: {
            price: pathOf(declared.memberPrice.price),
            ...(declared.memberPrice.plans ? { plans: pathOf(declared.memberPrice.plans) } : {}),
          },
        }
      : {}),
    ...(declared.mayBeFree ? { mayBeFree: declared.mayBeFree } : {}),
    ...(declared.payWhatYouLike
      ? {
          payWhatYouLike: {
            on: nameOf(declared.payWhatYouLike.on),
            least: opt(declared.payWhatYouLike.least),
            suggested: opt(declared.payWhatYouLike.suggested),
            cause: declared.payWhatYouLike.cause,
          },
        }
      : {}),
    ...(declared.people ? { people: { ...declared.people, of: opt(declared.people.of) } } : {}),
    ...(declared.pullOut ? { pullOut: { ...declared.pullOut } } : {}),
    ...(declared.maxPerOrder ? { maxPerOrder: nameOf(declared.maxPerOrder) } : {}),
    ...(amount && balanceDue
      ? { deposit: { amount: nameOf(amount), balanceDue: nameOf(balanceDue) } }
      : {}),
    ...(grants
      ? {
          grants: {
            object: grants.object.includes(".")
              ? grants.object
              : `${object.extensionId}.${grants.object}`,
            set: { ...grants.set },
            void: grants.void,
            ...(grants.valid ? { valid: { ...grants.valid } } : {}),
          },
        }
      : {}),
    ...(declared.onePerPerson ? { onePerPerson: nameOf(declared.onePerPerson) } : {}),
    ...(declared.onceEvery ? { onceEvery: nameOf(declared.onceEvery) } : {}),
    // Its paths stay as declared, as moves' do.
    usedIn: declared.usedIn ?? "online",
    // Paths (`event.startsAt`) stay as declared, as moves' do; a field of the object is named.
    finance: finance.at?.includes(".") === false ? { ...finance, at: nameOf(finance.at) } : finance,
    // Paths (`class.classType.dropInPrice`) stay as declared: the host's path reader names each
    // part as the declaring extension's (ADR 0505); a field of the object is named here.
    ...(declared.moves
      ? {
          moves: {
            held: declared.moves.held,
            paid: declared.moves.paid,
            expired: declared.moves.expired,
            refund: [...(declared.moves.refund ?? [])],
            ...(declared.moves.price ? { price: { ...declared.moves.price } } : {}),
            ...(declared.moves.title ? { title: declared.moves.title } : {}),
            ...(declared.moves.order ? { order: nameOf(declared.moves.order) } : {}),
            ...(declared.moves.guest ? { guest: true } : {}),
            ...(declared.moves.holdCap ? { holdCap: { ...declared.moves.holdCap } } : {}),
            ...(declared.moves.hold ? { hold: { ...declared.moves.hold } } : {}),
            ...(declared.moves.paidAt ? { paidAt: nameOf(declared.moves.paidAt) } : {}),
            ...(declared.moves.tool
              ? {
                  tool: {
                    price: declared.moves.tool.price === true,
                    sets: (declared.moves.tool.sets ?? []).map(nameOf),
                  },
                }
              : {}),
          },
        }
      : {}),
    ...(declared.tax
      ? {
          tax: {
            code: declared.tax.code,
            ...(declared.tax.place
              ? {
                  place: {
                    ...declared.tax.place,
                    // Fields of the object itself are named by their registry names; a related
                    // record's own fields are named by their local names, which are the same.
                    ...(declared.tax.place.via
                      ? { via: nameOf(declared.tax.place.via) }
                      : {
                          country: nameOf(declared.tax.place.country),
                          region: opt(declared.tax.place.region),
                          postcode: opt(declared.tax.place.postcode),
                          city: opt(declared.tax.place.city),
                          line1: opt(declared.tax.place.line1),
                        }),
                  },
                }
              : {}),
          },
        }
      : {}),
    ...(declared.recurring
      ? {
          recurring: {
            interval: declared.recurring.interval,
            trialDays: opt(declared.recurring.trialDays),
            ...(declared.recurring.pause
              ? {
                  pause: {
                    minDays: opt(declared.recurring.pause.minDays),
                    maxDays: opt(declared.recurring.pause.maxDays),
                  },
                }
              : {}),
            ...(declared.recurring.coolingOff
              ? { coolingOff: { setting: declared.recurring.coolingOff.setting } }
              : {}),
            // The prices' fields are of the prices' own object and stay as declared.
            ...(declared.recurring.prices
              ? {
                  prices: {
                    ...declared.recurring.prices,
                    object: declared.recurring.prices.object.includes(".")
                      ? declared.recurring.prices.object
                      : `${object.extensionId}.${declared.recurring.prices.object}`,
                  },
                }
              : {}),
            ...(declared.recurring.joiningFees
              ? {
                  joiningFees: {
                    ...declared.recurring.joiningFees,
                    object: declared.recurring.joiningFees.object.includes(".")
                      ? declared.recurring.joiningFees.object
                      : `${object.extensionId}.${declared.recurring.joiningFees.object}`,
                  },
                }
              : {}),
            ...(declared.recurring.leaving ? { leaving: declared.recurring.leaving } : {}),
            ...(declared.recurring.pausing
              ? {
                  pausing: {
                    plan: { ...declared.recurring.pausing.plan },
                    ...(declared.recurring.pausing.reasons
                      ? {
                          reasons: {
                            ...declared.recurring.pausing.reasons,
                            object: declared.recurring.pausing.reasons.object.includes(".")
                              ? declared.recurring.pausing.reasons.object
                              : `${object.extensionId}.${declared.recurring.pausing.reasons.object}`,
                          },
                        }
                      : {}),
                  },
                }
              : {}),
            ...(declared.recurring.payDay ? { payDay: { ...declared.recurring.payDay } } : {}),
            ...(declared.recurring.tooOld ? { tooOld: { ...declared.recurring.tooOld } } : {}),
            ...(declared.recurring.grants
              ? {
                  grants: {
                    ...declared.recurring.grants,
                    object: declared.recurring.grants.object.includes(".")
                      ? declared.recurring.grants.object
                      : `${object.extensionId}.${declared.recurring.grants.object}`,
                    set: { ...declared.recurring.grants.set },
                    states: { ...declared.recurring.grants.states },
                    also: opt(declared.recurring.grants.also),
                  },
                }
              : {}),
          },
        }
      : {}),
    // A path (`item.whereSold`) stays as declared, as moves' do; a field of the object is named.
    ...(declared.goods
      ? {
          goods: declared.goods.soldIn
            ? {
                soldIn: declared.goods.soldIn.includes(".")
                  ? declared.goods.soldIn
                  : nameOf(declared.goods.soldIn),
              }
            : {},
        }
      : {}),
    ...(declared.delivery
      ? {
          delivery: {
            kind: nameOf(declared.delivery.kind),
            freeOver: opt(declared.delivery.freeOver),
            countries: opt(declared.delivery.countries),
            active: opt(declared.delivery.active),
          },
        }
      : {}),
  };
}

// ---------------------------------------------------------------------------------------------
// Field registry

function registryField(field: FieldState, object: string): FieldDefinition {
  const spec = FIELD_TYPE_REGISTRY[field.type];
  const def = field.definition;
  const column = viewColumnName(field.extensionId, object, field.localName);
  const multi = spec.multi(def);
  const source = viewOf(object);
  const type: FieldType =
    field.type === "formula" ? formulaFilterType(def.resultType ?? "text") : spec.filterType(def);
  const options = {
    ...(def.options ? { choices: def.options } : {}),
    ...(def.editableOptions ? { editableOptions: true } : {}),
    ...(def.default !== undefined ? { default: def.default } : {}),
    ...(def.defaultSetting ? { defaultSetting: def.defaultSetting } : {}),
    ...(def.personApproves ? { personApproves: true } : {}),
    ...(def.byLocation ? { byLocation: true } : {}),
    ...(def.lockedIn?.length ? { lockedIn: [...def.lockedIn] } : {}),
    ...(def.board ? { board: true } : {}),
    ...(def.to ? { to: def.to } : {}),
    ...(def.many !== undefined ? { many: def.many } : {}),
    // No currency of its own: the deployment's base currency applies (ADR 0101).
    ...(field.type === "currency" && def.currency ? { currency: def.currency } : {}),
    ...(def.format ? { format: def.format } : {}),
    ...(def.refersTo ? { refersTo: [...def.refersTo] } : {}),
    ...(def.countryField ? { countryField: def.countryField } : {}),
    ...(def.addressFields ? { addressFields: { ...def.addressFields } } : {}),
    ...(def.zoneField ? { zoneField: def.zoneField } : {}),
    ...(def.snapshotOf ? { snapshotOf: def.snapshotOf } : {}),
    ...(def.numbered ? { numbered: true } : {}),
    // A file field an agent may read on a test environment (ADR 0834, amended 2026-12-16).
    ...(field.type === "file" && def.agentReads ? { agentReads: def.agentReads } : {}),
    // One that holds a member's file, and who among the staff opens it (ADR 2100).
    ...(field.type === "file" && def.members ? { members: def.members } : {}),
    ...(field.type === "file" && def.readers ? { readers: def.readers } : {}),
    ...(field.type === "formula"
      ? { expression: def.expression ?? "", resultType: def.resultType ?? "text" }
      : {}),
    ...(def.min !== undefined ? { min: def.min } : {}),
    ...(def.max !== undefined ? { max: def.max } : {}),
    ...(def.step !== undefined ? { step: def.step } : {}),
    ...(field.type === "document" && def.schema
      ? {
          document: {
            schema: def.schema,
            maxBytes: def.maxBytes,
            ...(def.rules?.length ? { rules: def.rules as DocumentRuleSpec[] } : {}),
          },
        }
      : {}),
    // Rich text is a document with the platform's schema (ADR 0440).
    ...(field.type === "richText" || field.type === "image" || field.type === "video"
      ? {
          document: {
            schema: documentSchemaOf(def) as unknown as Record<string, unknown>,
            maxBytes: documentMaxBytesOf(def),
          },
        }
      : {}),
  };
  return {
    name: field.name,
    label: def.label,
    type,
    ...(type === "enum" ? { enumValues: (def.options ?? []).map((o) => o.value) } : {}),
    ...(multi
      ? {
          related: {
            from: `${ident(source)} r2, jsonb_array_elements_text(r2.${column}) AS r(value)`,
            link: "r2.id",
            column: "r.value",
            values: { source: ident(source), column },
          },
        }
      : { column }),
    // A document is read whole; its declared paths are what lists filter by.
    filterable: !isDocumentType(field.type),
    sortable: !multi && spec.sortable(def),
    ...(def.track ? { track: "timeline" as const } : {}),
    extension: field.extensionId,
    fieldType: field.type,
    options,
    ...(field.type === "formula" || def.readOnly ? { readOnly: true } : {}),
    ...(def.internal ? { internal: true } : {}),
    ...(def.required ? { required: true } : {}),
    ...(def.description ? { description: def.description } : {}),
  };
}

const SYSTEM_FIELDS: FieldDefinition[] = [
  { name: "id", label: "ID", type: "id", column: "id", filterable: true, sortable: true },
  {
    name: "createdAt",
    label: "Created",
    type: "datetime",
    column: "created_at",
    filterable: true,
    sortable: true,
    readOnly: true,
  },
  {
    name: "updatedAt",
    label: "Updated",
    type: "datetime",
    column: "updated_at",
    filterable: true,
    sortable: true,
    readOnly: true,
  },
  {
    name: "createdBy",
    label: "Created by",
    type: "id",
    column: "created_by",
    filterable: true,
    sortable: false,
    readOnly: true,
  },
];

/**
 * The fields other extensions added to an object that customers read with its `key` declaration
 * (`readWith`, ADR 0402 amended 2026-12-22), by their registry names: they join the fields the
 * object's owner lists, of the same records.
 */
function readWith(foreign: readonly FieldState[], key: "signedIn" | "customerVia"): string[] {
  return foreign
    .filter((f) => f.definition.readWith?.includes(key))
    .map((f) => registryFieldName(f.extensionId, f.object, f.localName));
}

/** Builds the registry's extension objects (and extended core objects) from schema state. */
export function buildRegistry(state: SchemaState): Map<string, ObjectDefinition> {
  const map = new Map<string, ObjectDefinition>();
  // A restricted field is never a registry field (ADR 0811): no list, filter, sort, search,
  // export or record read knows it. Its object names it apart, for the seam and its one read.
  const active = state.fields.filter(
    (f) => f.status === "active" && !isRestrictedField(f.definition),
  );
  const restrictedOf = (object: ObjectState): RestrictedFieldDefinition[] =>
    state.fields
      .filter(
        (f) =>
          f.status === "active" &&
          f.object === object.name &&
          f.extensionId === object.extensionId &&
          isRestrictedField(f.definition),
      )
      .map((f) => ({
        name: f.name,
        label: f.definition.label,
        permission: f.definition.restricted as string,
        fieldType: f.type === "longText" ? "longText" : "text",
      }));
  for (const [name, core] of Object.entries(CORE_OBJECTS)) {
    const extra = active
      .filter((f) => f.object === name)
      .flatMap((f) => [registryField(f, name), ...documentPathFields(f, name)]);
    if (extra.length) map.set(name, { ...core, fields: [...core.fields, ...extra] });
  }
  for (const object of state.objects) {
    if (object.status !== "active") continue;
    const own = active.filter(
      (f) => f.object === object.name && f.extensionId === object.extensionId,
    );
    const order = object.definition.fieldOrder;
    own.sort((a, b) => order.indexOf(a.localName) - order.indexOf(b.localName));
    const foreign = active.filter(
      (f) => f.object === object.name && f.extensionId !== object.extensionId,
    );
    const capacity = capacityDefinition(object, own);
    const sellable = sellableDefinition(object, own);
    const stock = stockDefinition(object, own);
    const stockMoves = stockMovesDefinition(object, own, active);
    const allowance = allowanceDefinition(object);
    const discount = object.definition.discount
      ? {
          ...object.definition.discount,
          ...(object.definition.discount.codes
            ? {
                codes: {
                  ...object.definition.discount.codes,
                  object: `${object.extensionId}.${object.definition.discount.codes.object}`,
                },
              }
            : {}),
        }
      : undefined;
    const publishable = object.definition.publishable;
    const restricted = restrictedOf(object);
    const fields = [
      ...SYSTEM_FIELDS,
      ...own.map((f) => registryField(f, object.name)),
      ...foreign.map((f) => registryField(f, object.name)),
      ...[...own, ...foreign].flatMap((f) => documentPathFields(f, object.name)),
      ...(capacity ? CAPACITY_FIELDS : []),
      ...(stock ? STOCK_FIELDS : []),
      ...(allowance?.kind === "holder" ? ALLOWANCE_FIELDS : []),
      ...(publishable ? PUBLISHED_FIELDS : []),
    ];
    map.set(object.name, {
      name: object.name,
      label: object.definition.label,
      plural: object.definition.plural,
      ...(object.definition.icon ? { icon: object.definition.icon } : {}),
      ...(object.definition.description ? { description: object.definition.description } : {}),
      titleField: object.definition.titleField,
      source: objectView(object.extensionId, object.localName),
      extension: object.extensionId,
      fields,
      defaultSort: { field: object.definition.titleField, direction: "asc" },
      ...(object.definition.navigation ? { navigation: object.definition.navigation } : {}),
      ...(object.definition.place ? { place: object.definition.place } : {}),
      ...(object.definition.timelineLinks?.length
        ? { timelineLinks: object.definition.timelineLinks }
        : {}),
      ...(object.definition.stages ? { stages: object.definition.stages } : {}),
      ...(object.definition.live?.length ? { live: [...object.definition.live] } : {}),
      ...(capacity ? { capacity } : {}),
      ...(sellable ? { sellable } : {}),
      ...(stock ? { stock } : {}),
      ...(stockMoves ? { stockMoves } : {}),
      ...(allowance ? { allowance } : {}),
      ...(discount ? { discount } : {}),
      ...(object.definition.agreements ? { agreements: object.definition.agreements } : {}),
      ...(object.definition.ages ? { ages: object.definition.ages } : {}),
      ...(object.definition.agesOf ? { agesOf: object.definition.agesOf } : {}),
      ...(object.definition.gear ? { gear: object.definition.gear } : {}),
      ...(object.definition.bring ? { bring: object.definition.bring } : {}),
      ...(object.definition.bringOf ? { bringOf: object.definition.bringOf } : {}),
      ...(object.definition.guests ? { guests: object.definition.guests } : {}),
      ...(object.definition.lends ? { lends: object.definition.lends } : {}),
      ...(object.definition.whoCan ? { whoCan: object.definition.whoCan } : {}),
      ...(object.definition.joined ? { joined: object.definition.joined } : {}),
      ...(object.definition.freeFirst ? { freeFirst: object.definition.freeFirst } : {}),
      ...(object.definition.counted ? { counted: object.definition.counted } : {}),
      ...(object.definition.tally ? { tally: object.definition.tally } : {}),
      ...(object.definition.needs ? { needs: object.definition.needs } : {}),
      ...(object.definition.certificate ? { certificate: object.definition.certificate } : {}),
      ...(object.definition.needed ? { needed: object.definition.needed } : {}),
      ...(object.definition.healthNotes ? { healthNotes: object.definition.healthNotes } : {}),
      ...(object.definition.personRules ? { personRules: object.definition.personRules } : {}),
      ...(object.definition.houseRules ? { houseRules: object.definition.houseRules } : {}),
      ...(restricted.length ? { restricted } : {}),
      ...(object.definition.states ? { states: object.definition.states } : {}),
      ...(object.definition.signals?.length ? { signals: object.definition.signals } : {}),
      ...claimsDefinition(object, own),
      ...(object.definition.unique?.length ? { unique: object.definition.unique } : {}),
      ...(object.definition.limits ? { limits: object.definition.limits } : {}),
      ...(object.definition.cancelRule ? { cancelRule: object.definition.cancelRule } : {}),
      ...repeatsDefinition(object),
      ...recurringDefinition(object),
      ...staffedDefinition(object, own),
      ...workedOnDefinition(object, own),
      ...billableDefinition(object, own),
      ...quotedDefinition(object),
      ...occupiesDefinition(object, own),
      ...(object.definition.keepsHours ? { keepsHours: object.definition.keepsHours } : {}),
      ...locatedDefinition(object, own),
      ...(object.definition.worksAt ? { worksAt: object.definition.worksAt } : {}),
      ...(object.definition.calendarEntry
        ? {
            calendarEntry: {
              ...object.definition.calendarEntry,
              live: [...object.definition.calendarEntry.live],
            },
          }
        : {}),
      ...(object.definition.gives ? { gives: object.definition.gives } : {}),
      ...intakeDefinition(object, own),
      ...checklistsDefinition(object, own),
      ...(object.definition.owner ? { ownerField: object.definition.owner } : {}),
      ...(object.definition.customer ? { customer: object.definition.customer } : {}),
      ...(object.definition.team ? { team: object.definition.team } : {}),
      ...(object.definition.public ? { public: object.definition.public } : {}),
      ...(object.definition.signedIn
        ? {
            signedIn: {
              ...object.definition.signedIn,
              read: [...object.definition.signedIn.read, ...readWith(foreign, "signedIn")],
            },
          }
        : {}),
      ...(object.definition.customerVia
        ? {
            customerVia: {
              ...object.definition.customerVia,
              read: [...object.definition.customerVia.read, ...readWith(foreign, "customerVia")],
            },
          }
        : {}),
      ...(object.definition.circle ? { circle: object.definition.circle } : {}),
      ...(object.definition.access ? { access: object.definition.access } : {}),
      ...(publishable
        ? {
            publishable: {
              content: [...publishable.content],
              ...(publishable.slug ? { slug: publishable.slug } : {}),
              ...(publishable.date ? { date: publishable.date } : {}),
              ...(publishable.publishIn ? { publishIn: [...publishable.publishIn] } : {}),
              ...(publishable.acknowledge
                ? {
                    acknowledge: {
                      who: publishable.acknowledge.who,
                      manage: publishable.acknowledge.manage,
                      ...(publishable.acknowledge.managed
                        ? { managed: [...publishable.acknowledge.managed] }
                        : {}),
                      ...(publishable.acknowledge.owner
                        ? { owner: publishable.acknowledge.owner }
                        : {}),
                      ...(publishable.acknowledge.notices
                        ? { notices: publishable.acknowledge.notices }
                        : {}),
                    },
                  }
                : {}),
              ...(publishable.staffRead ? { staffRead: true } : {}),
              ...(publishable.staffNames ? { staffNames: [...publishable.staffNames] } : {}),
              ...(publishable.pinnedBy
                ? {
                    pinnedBy: {
                      ...publishable.pinnedBy,
                      object: publishable.pinnedBy.object.includes(".")
                        ? publishable.pinnedBy.object
                        : `${object.extensionId}.${publishable.pinnedBy.object}`,
                    },
                  }
                : {}),
            },
          }
        : {}),
      ...(object.definition.titleDefault ? { titleDefault: object.definition.titleDefault } : {}),
      ...(object.definition.byHand ? { byHand: object.definition.byHand } : {}),
      ...(object.definition.brief ? { brief: object.definition.brief } : {}),
      ...(object.definition.calendar ? { calendar: object.definition.calendar } : {}),
      ...(object.definition.archetype ? { archetype: object.definition.archetype } : {}),
      ...(object.definition.parties ? { parties: object.definition.parties } : {}),
      ...(object.definition.requireOneOf?.length
        ? { requireOneOf: object.definition.requireOneOf }
        : {}),
      ...(object.definition.differ?.length ? { differ: object.definition.differ } : {}),
      ...(object.definition.replacedBy ? { replacedBy: object.definition.replacedBy } : {}),
    });
  }
  return map;
}

// ---------------------------------------------------------------------------------------------
// The per-isolate registry cache

/** Where a field's value is stored (for record operations). */
export interface FieldStorage {
  extension: string;
  table: string;
  /** Null for formula fields. */
  column: string | null;
  type: FieldTypeName;
  definition: FieldDefinitionJson;
  /** True when stored in the object's own table, false for a 1:1 side table. */
  own: boolean;
}

// One client's registry each (stage 66 step 5, ADR 0617): kept in the client's scope, so two
// clients' requests in one isolate, side by side, each read their own extensions' schema.
const registry = clientState<{
  cached: {
    stamp: string;
    objects: Map<string, ObjectDefinition>;
    storage: Map<string, FieldStorage>;
    tables: Map<string, string>;
  } | null;
}>(() => ({ cached: null }));

/** When an object's declaration and the last of its fields had changed, as they were read. */
export interface SchemaRead {
  object: string;
  fields: string | null;
}

// By the loaded definition: what one was read as, not what the registry holds by the time it is
// asked, which another call may have loaded again. Both times, since the two tables are read apart.
const schemaReads = new WeakMap<ObjectDefinition, SchemaRead>();

/**
 * When `object` had last changed as the registry loaded it: null for a core object, or a
 * definition the registry did not make. A write that keeps something worked out from the object's
 * fields checks it at commit (`schemaUnchangedGuard`), and a cached answer is kept under it
 * (content/cache.ts).
 */
export function schemaRead(object: ObjectDefinition): SchemaRead | null {
  return schemaReads.get(object) ?? null;
}

/** Storage of an active extension field, by object and registry field name. */
export function fieldStorage(object: string, field: string): FieldStorage | undefined {
  return registry.get().cached?.storage.get(`${object}|${field}`);
}

/** The x_* table of an active extension object. */
export function objectTableOf(object: string): string | undefined {
  return registry.get().cached?.tables.get(object);
}

/**
 * Loads the extension schema into the field registry (`getObject`). One cheap stamp query per
 * call; the state is re-read only when it changed. The pipeline calls this for every invocation.
 * An option added to a list already stored changes no count, and two adds on one clock (a demo's
 * steps, fieldOptions.carry) share an updated_at: the stored lists' length tells them apart.
 */
export async function refreshSchemaRegistry(db: Kysely<CoreDatabase>): Promise<void> {
  const row = await sql<{ stamp: string }>`
    SELECT (SELECT count(*) || ':' || coalesce(CAST(max(updated_at) AS text), '') || ':' || coalesce(max(id), 0) FROM core_extension_fields)
      || '/' || (SELECT count(*) || ':' || coalesce(CAST(max(updated_at) AS text), '') FROM core_extension_objects)
      || '/' || (SELECT count(*) || ':' || coalesce(CAST(max(updated_at) AS text), '') || ':' || coalesce(sum(length(CAST(options AS text))), 0) FROM core_field_options) AS stamp
  `.execute(db);
  // The registry holds labels in the product's words (stage 78 step 10, ADR 1400), so a client
  // moved to another product reads its schema again.
  const stamp = `${row.rows[0]?.stamp ?? ""}/${currentProduct()?.id ?? ""}`;
  const held = registry.get();
  if (held.cached?.stamp === stamp) return;
  const loaded = await loadSchemaState(db);
  const overrides = await db.selectFrom("core_field_options").selectAll().execute();
  const state = withEditedOptions(loaded, overrides);
  // What is read out (labels, option labels, by-hand words) is in the product's words; what is
  // stored, and the storage map below, keep the declaration's `{term:...}`.
  const objects = buildRegistry(inProductWords(state));
  const storage = new Map<string, FieldStorage>();
  for (const f of state.fields) {
    // A restricted field has no storage a record operation writes (ADR 0811).
    if (f.status !== "active" || isRestrictedField(f.definition)) continue;
    const owner = state.objects.find((o) => o.name === f.object);
    storage.set(`${f.object}|${f.name}`, {
      extension: f.extensionId,
      table: f.tableName,
      column: f.columnName,
      type: f.type,
      definition: f.definition,
      own: owner?.tableName === f.tableName,
    });
  }
  const tables = new Map(
    state.objects.filter((o) => o.status === "active").map((o) => [o.name, o.tableName]),
  );
  for (const o of state.objects) {
    const object = objects.get(o.name);
    if (!object) continue;
    const times = state.fields.filter((f) => f.object === o.name).map((f) => f.updatedAt);
    schemaReads.set(object, { object: o.updatedAt, fields: times.sort().at(-1) ?? null });
  }
  held.cached = { stamp, objects, storage, tables };
  setExtensionObjects(objects);
  // How a refusal names a declared uniqueness rule's columns when it refuses (ADR 0502).
  const keys = new Set<string>();
  for (const object of state.objects) {
    if (object.status !== "active") continue;
    for (const rule of object.definition.unique ?? []) {
      const columns = rule.fields.map(
        (local) =>
          state.fields.find(
            (f) =>
              f.object === object.name &&
              f.extensionId === object.extensionId &&
              f.localName === local &&
              f.status === "active",
          )?.columnName,
      );
      if (columns.every(Boolean)) {
        keys.add(columns.map((c) => `${object.tableName}.${c}`).join(", "));
      }
    }
  }
  setDeclaredUniqueKeys(keys);
}

/** One declared or edited option of a select field. */
export interface FieldOption {
  value: string;
  label: string;
  color?: string;
  requires?: string[];
  fixed?: boolean;
}

/**
 * The options a field with `editableOptions` has once an admin's edit is applied: the edited
 * list in its order (labels and colours as edited, `requires` and `fixed` as declared), then any
 * fixed option the edit lacks (a later release may add one).
 */
export function mergeOptions(
  declared: readonly FieldOption[],
  edited: readonly { value: string; label: string; color?: string | undefined }[] | null,
): FieldOption[] {
  if (!edited) return [...declared];
  const byValue = new Map(declared.map((o) => [o.value, o]));
  const merged: FieldOption[] = edited.map((o) => {
    const base = byValue.get(o.value);
    return {
      value: o.value,
      label: o.label,
      ...(o.color ? { color: o.color } : {}),
      ...(base?.requires?.length ? { requires: base.requires } : {}),
      ...(base?.fixed ? { fixed: true } : {}),
    };
  });
  const have = new Set(merged.map((o) => o.value));
  for (const option of declared) if (option.fixed && !have.has(option.value)) merged.push(option);
  return merged;
}

/** Applies admin-edited options (core_field_options) to fields declared with editableOptions. */
function withEditedOptions(
  state: SchemaState,
  overrides: { object_type: string; field: string; options: string }[],
): SchemaState {
  if (!overrides.length) return state;
  const byKey = new Map(overrides.map((o) => [`${o.object_type}|${o.field}`, o.options]));
  return {
    ...state,
    fields: state.fields.map((field) => {
      const edited = byKey.get(`${field.object}|${field.name}`);
      if (!edited || !field.definition.editableOptions) return field;
      const options = mergeOptions(
        (field.definition.options ?? []) as FieldOption[],
        jsonColumn<FieldOption[]>(edited),
      );
      return {
        ...field,
        definition: { ...field.definition, options, declaredOptions: field.definition.options },
      };
    }),
  };
}

/** Forgets the cache (tests that rebuild state by hand). */
export function resetSchemaRegistry(): void {
  registry.get().cached = null;
  setExtensionObjects(new Map());
}
