// The schema reconciler (ADR 0024): turns an extension's declared objects and fields into an
// ordered DDL plan over x_* tables plus the regenerated rec_* views, which can be dry-run
// (`extension.check`) and is applied atomically in one batch with the state rows.
//
// Rules:
// - Additive changes (new objects, new fields) apply directly.
// - Renames need `renamedFrom`; without it a missing field is a removal.
// - Removals hide the field or object (data kept); dropping it is a separate, explicit call
//   (`planDropHidden`) once it has been hidden for 30 days.
// - Type changes are allowed only where lossless (LOSSLESS_TYPE_CHANGES); others are refused
//   with a suggestion.
// - It never touches core_* tables' schema. (Renaming an object re-points the object type of
//   its tags, links and search entries: data, not schema.)

import type { CoreDatabase } from "@composable-os/db";
import { queryReaderGrantsHere } from "@composable-os/db/query-reader";
import {
  type ExtensionManifest,
  type FieldManifest,
  isLosslessChange,
  isRestrictedField,
} from "@composable-os/sdk";
import { CompiledQuery, type Kysely } from "kysely";
import { dropAllowanceStatements } from "../allowance/index.ts";
import { releaseAllClaimsStatements } from "../capacity/claimants.ts";
import { dropCapacityStatements } from "../capacity/records.ts";
import type { ObjectSignal } from "../fields/types.ts";
import { agreeIndexColumns } from "../locations/sql.ts";
import { occupiesIndexColumns } from "../occupies/sql.ts";
import { partiesCarries } from "../records/parties.ts";
import { dropRecurringStatements } from "../recurring/bookkeeping.ts";
import { loadGeneralSettings, ORG_TIMEZONE_SETTING } from "../settings.ts";
import { untieAllStatement } from "../stock/counted-as.ts";
import {
  columnName,
  fitName,
  ident,
  isCoreTarget,
  objectTable,
  objectView,
  registryFieldName,
  sideTable,
  splitObjectName,
} from "./naming.ts";
import {
  allowanceBackfill,
  capacityBackfill,
  exceptionCleanup,
  planPriceBackfill,
  signalCleanup,
  titleBackfill,
} from "./reconcile/backfills.ts";
import { codeWordData, dataIssues, locationFillNotices, uniqueFoldData } from "./reconcile/data.ts";
import {
  clone,
  columnDdl,
  hasColumn,
  jsonIds,
  numberingDdl,
  numberingDefault,
  numberingOwner,
  numberingRename,
  objectTableColumns,
  postgresColumnType,
  raw,
  sameDefinition,
  sameStorage,
  stateDefault,
  storedDefinition,
} from "./reconcile/ddl.ts";
import { holdPlan } from "./reconcile/hold.ts";
import { codeWordIndexes, indexName, uniqueIndexes } from "./reconcile/indexes.ts";
import { agreePlan, agreeTables, locatedZoneExpr, locationFill } from "./reconcile/located.ts";
import { occupiesPlan, occupiesTables } from "./reconcile/occupies.ts";
import { staffedPlan, staffedTables } from "./reconcile/staffed.ts";
import {
  HIDDEN_RETENTION_DAYS,
  type LocationFill,
  type ReconcileIssue,
  type ReconcilePlan,
  type SchemaChange,
} from "./reconcile/types.ts";
import {
  buildViews,
  type FieldState,
  loadSchemaState,
  type ObjectState,
  type SchemaState,
  teamDefinition,
} from "./schema.ts";
import { seedStatements } from "./seed.ts";

// Parts that live in `reconcile/`, still exported from here.
export { postgresColumnType } from "./reconcile/ddl.ts";
export {
  HIDDEN_RETENTION_DAYS,
  type LocationFill,
  type ReconcileIssue,
  type ReconcilePlan,
  type SchemaChange,
  type SchemaChangeKind,
} from "./reconcile/types.ts";

/**
 * The journey signals `manifest` declares on its object `local` (stage 53, ADR 0802), with their
 * ids and Person fields resolved, for the object's definition. Only a shipped extension's reach
 * here: the check refuses them in a runtime one (install.ts).
 */
function objectSignals(manifest: ExtensionManifest, local: string): { signals?: ObjectSignal[] } {
  const object = manifest.objects[local];
  const signals = Object.entries(manifest.journeySignals ?? {})
    .filter(([, signal]) => signal.object === local)
    .map(([name, signal]) => ({
      id: `${manifest.id}.${name}`,
      person: signal.person ?? object?.customer?.field ?? "",
      ...(signal.enters ? { enters: [...signal.enters] } : {}),
      ...(signal.from ? { from: [...signal.from] } : {}),
      ...(signal.created === false ? { created: false } : {}),
      ...(signal.counted ? { counted: true } : {}),
      ...(signal.leaves ? { leaves: [...signal.leaves] } : {}),
      ...(signal.day ? { day: signal.day } : {}),
      ...(signal.says ? { says: signal.says } : {}),
      ...(signal.unless ? { unless: signal.unless } : {}),
      ...(signal.only ? { only: { field: signal.only.field, in: [...signal.only.in] } } : {}),
    }));
  return signals.length ? { signals } : {};
}

/**
 * Plans reconciling `manifest` against the current state. Pure apart from reading state; nothing
 * is written. Apply with `applyPlan` (or queue `plan.statements` in an operation's batch).
 */
export async function planReconcile(
  db: Kysely<CoreDatabase>,
  manifest: ExtensionManifest,
  options: {
    now: string;
    /**
     * The schema state to plan from, when another plan earlier in the same batch changes it (a
     * pack installed, then the extensions whose parts wait for it: stage 78 step 5). Default: the
     * database's.
     */
    current?: SchemaState;
  },
): Promise<ReconcilePlan> {
  const { timezone } = await loadGeneralSettings(db);
  const current = options.current ?? (await loadSchemaState(db));
  const plan = planFromState(db, current, manifest, options.now, timezone);
  plan.issues.push(...(await dataIssues(db, current, plan.next, manifest.id, options.now, plan)));
  // A pack's data step (ADR 1141): a retired object's records become parties, in this batch,
  // counted here so the dry run (extension.check) says how many first.
  const parties = await partiesCarries(db as Kysely<unknown>, manifest, current);
  for (const problem of parties.problems) plan.issues.push({ code: "parties_carry", ...problem });
  for (const carry of parties.carries) {
    plan.statements.push(carry.statement);
    plan.changes.push({
      kind: "carry_parties",
      object: carry.object,
      from: carry.from,
      detail: `${carry.count} ${carry.from} record${carry.count === 1 ? "" : "s"} carried onto ${carry.object}'s parties`,
    });
  }
  plan.changes.push(...(await locationFillNotices(db, plan)));
  // Promo code words already there, before their unique index is built (ADR 0940, review of PR
  // #459 F4): folded in place first; two that fold to one word stop the plan, naming them.
  const words = await codeWordData(db, current, plan.next, manifest.id);
  plan.issues.push(...words.issues);
  plan.statements.unshift(...words.statements);
  // A uniqueness rule that starts folding (ADR 0864, the review of PR #502): the records already
  // there folded in place first, so the stored values are what the host keeps from then on.
  const folds = await uniqueFoldData(db, current, plan.next, manifest.id);
  plan.issues.push(...folds.issues);
  plan.statements.unshift(...folds.statements);
  return plan;
}

export function planFromState(
  db: Kysely<CoreDatabase>,
  current: SchemaState,
  manifest: ExtensionManifest,
  now: string,
  /** The organisation's zone, for holders' terms written for the first time (ADR 0494). */
  orgZone = "UTC",
): ReconcilePlan {
  const ext = manifest.id;
  const pg = true;
  const next = clone(current);
  const tableDdl: string[] = [];
  const dataStatements: CompiledQuery[] = [];
  const fills: LocationFill[] = [];
  const changes: SchemaChange[] = [];
  const issues: ReconcileIssue[] = [];
  const seedWrites: CompiledQuery[] = [];
  const knownTables = new Set([
    ...current.objects.map((o) => o.tableName),
    ...current.fields.map((f) => f.tableName),
  ]);

  // Objects ---------------------------------------------------------------------------------
  const declaredObjects = new Set<string>();
  for (const [local, object] of Object.entries(manifest.objects)) {
    const name = `${ext}.${local}`;
    declaredObjects.add(name);
    const definition = {
      label: object.label,
      plural: object.plural,
      ...(object.icon ? { icon: object.icon } : {}),
      titleField: object.titleField,
      ...(object.description ? { description: object.description } : {}),
      fieldOrder: Object.keys(object.fields),
      ...(object.navigation ? { navigation: object.navigation } : {}),
      ...(object.place ? { place: object.place } : {}),
      ...(object.indexes?.length ? { indexes: object.indexes } : {}),
      ...(object.timelineLinks?.length ? { timelineLinks: object.timelineLinks } : {}),
      ...(object.live?.length ? { live: object.live } : {}),
      ...(object.stages ? { stages: object.stages } : {}),
      ...(object.capacity ? { capacity: object.capacity } : {}),
      ...(object.sellable ? { sellable: object.sellable } : {}),
      ...(object.stock ? { stock: object.stock } : {}),
      ...(object.stockMoves ? { stockMoves: object.stockMoves } : {}),
      ...(object.allowance ? { allowance: object.allowance } : {}),
      ...(object.discount ? { discount: object.discount } : {}),
      ...(object.agreements ? { agreements: object.agreements } : {}),
      ...(object.ages ? { ages: object.ages } : {}),
      ...(object.agesOf ? { agesOf: object.agesOf } : {}),
      ...(object.gear ? { gear: object.gear } : {}),
      ...(object.bring ? { bring: object.bring } : {}),
      ...(object.bringOf ? { bringOf: object.bringOf } : {}),
      ...(object.guests ? { guests: object.guests } : {}),
      ...(object.lends ? { lends: object.lends } : {}),
      ...(object.whoCan ? { whoCan: object.whoCan } : {}),
      ...(object.joined ? { joined: object.joined } : {}),
      ...(object.freeFirst ? { freeFirst: object.freeFirst } : {}),
      ...(object.counted ? { counted: object.counted } : {}),
      ...(object.tally ? { tally: object.tally } : {}),
      ...(object.needs ? { needs: object.needs } : {}),
      ...(object.certificate ? { certificate: object.certificate } : {}),
      ...(object.needed ? { needed: object.needed } : {}),
      ...(object.healthNotes ? { healthNotes: object.healthNotes } : {}),
      ...(object.personRules ? { personRules: object.personRules } : {}),
      ...(object.houseRules ? { houseRules: object.houseRules } : {}),
      ...(object.states ? { states: object.states } : {}),
      ...objectSignals(manifest, local),
      ...(object.claims ? { claims: object.claims } : {}),
      ...(object.unique?.length ? { unique: object.unique } : {}),
      ...(object.limits ? { limits: object.limits } : {}),
      ...(object.cancelRule ? { cancelRule: object.cancelRule } : {}),
      ...(object.repeats ? { repeats: object.repeats } : {}),
      ...(object.recurring ? { recurring: object.recurring } : {}),
      ...(object.staffed ? { staffed: object.staffed } : {}),
      ...(object.workedOn ? { workedOn: object.workedOn } : {}),
      ...(object.billable ? { billable: object.billable } : {}),
      ...(object.quoted ? { quoted: object.quoted } : {}),
      ...(object.occupies ? { occupies: object.occupies } : {}),
      ...(object.keepsHours ? { keepsHours: object.keepsHours } : {}),
      ...(object.located ? { located: object.located } : {}),
      ...(object.worksAt ? { worksAt: object.worksAt } : {}),
      ...(object.agree?.length ? { agree: object.agree } : {}),
      ...(object.calendarEntry ? { calendarEntry: object.calendarEntry } : {}),
      ...(object.circle ? { circle: object.circle } : {}),
      ...(object.gives ? { gives: object.gives } : {}),
      ...(object.intake ? { intake: object.intake } : {}),
      ...(object.checklists ? { checklists: object.checklists } : {}),
      ...(object.owner ? { owner: object.owner } : {}),
      ...(object.customer ? { customer: object.customer } : {}),
      ...teamDefinition(object),
      ...(object.public ? { public: object.public } : {}),
      ...(object.signedIn ? { signedIn: object.signedIn } : {}),
      ...(object.customerVia ? { customerVia: object.customerVia } : {}),
      ...(object.access ? { access: object.access } : {}),
      ...(object.publishable ? { publishable: object.publishable } : {}),
      ...(object.requireOneOf?.length ? { requireOneOf: object.requireOneOf } : {}),
      ...(object.differ?.length ? { differ: object.differ } : {}),
      ...(object.replacedBy ? { replacedBy: object.replacedBy } : {}),
      ...(object.titleDefault ? { titleDefault: object.titleDefault } : {}),
      ...(object.byHand ? { byHand: object.byHand } : {}),
      ...(object.brief ? { brief: object.brief } : {}),
      ...(object.calendar ? { calendar: object.calendar } : {}),
      ...(object.archetype ? { archetype: object.archetype } : {}),
      ...(object.parties ? { parties: { roles: object.parties.roles } } : {}),
    };
    let existing = next.objects.find((o) => o.name === name);
    if (!existing && object.renamedFrom) {
      const oldName = `${ext}.${object.renamedFrom}`;
      const old = next.objects.find((o) => o.name === oldName);
      if (old) {
        const table = objectTable(ext, local);
        if (knownTables.has(table)) {
          issues.push({
            code: "rename_conflict",
            path: `objects.${local}.renamedFrom`,
            message: `Cannot rename ${oldName} to ${name}: table ${table} already exists`,
          });
          continue;
        }
        tableDdl.push(`ALTER TABLE ${ident(old.tableName)} RENAME TO ${table}`);
        for (const table of [
          "core_activity_links",
          "core_task_links",
          "core_record_tags",
          // Parties follow their record's object (ADR 1141).
          "core_party",
          "core_search_docs",
          "core_published_text",
          // Restricted values follow their object's name (ADR 0811).
          "core_restricted_value",
          // And a record's files (ADR 0834, amended 2026-12-16; its trigger lets this through).
          "core_record_file",
          // And what members added to it (ADR 2100).
          "core_member_file",
        ]) {
          dataStatements.push(
            CompiledQuery.raw(`UPDATE ${table} SET object_type = ? WHERE object_type = ?`, [
              name,
              oldName,
            ]),
          );
        }
        for (const field of next.fields) {
          if (field.object === oldName) {
            if (field.tableName === old.tableName && field.columnName) {
              const { columnName: column, definition } = field;
              tableDdl.push(
                ...numberingRename([old.tableName, column], [table, column], definition),
              );
            }
            field.object = name;
            if (field.tableName === old.tableName) field.tableName = table;
            field.updatedAt = now;
          }
        }
        old.name = name;
        old.localName = local;
        old.tableName = table;
        old.updatedAt = now;
        knownTables.add(table);
        changes.push({ kind: "rename_object", object: name, from: oldName });
        existing = old;
      }
    }
    if (existing) {
      if (existing.status === "hidden") {
        existing.status = "active";
        existing.hiddenAt = null;
        changes.push({ kind: "restore_object", object: name });
      }
      if (JSON.stringify(existing.definition) !== JSON.stringify(definition)) {
        changes.push({ kind: "update_object", object: name });
      }
      existing.definition = definition;
      existing.updatedAt = now;
      continue;
    }
    const table = objectTable(ext, local);
    const held = Object.entries(object.fields).filter(([, field]) => hasColumn(field));
    const columns = held.map(
      ([field, spec]) =>
        columnDdl(columnName(field), spec) +
        stateDefault(object, field) +
        numberingDefault(table, columnName(field), spec),
    );
    tableDdl.push(...held.flatMap(([field, spec]) => numberingDdl(table, columnName(field), spec)));
    tableDdl.push(
      `CREATE TABLE ${table} (${objectTableColumns()}${columns.length ? `, ${columns.join(", ")}` : ""})`,
      ...held.flatMap(([field, spec]) => numberingOwner(table, columnName(field), spec)),
    );
    knownTables.add(table);
    next.objects.push({
      name,
      extensionId: ext,
      localName: local,
      tableName: table,
      status: "active",
      hiddenAt: null,
      definition,
      createdAt: now,
      updatedAt: now,
    });
    changes.push({ kind: "create_object", object: name });
    // Seed records are inserted once, with the table that holds them (ADR 0100).
    if (object.seed && Object.keys(object.seed).length) {
      const seeded = seedStatements(manifest, local, now);
      for (const issue of seeded.issues) issues.push({ code: "seed", ...issue });
      seedWrites.push(...seeded.statements);
      changes.push({
        kind: "seed_records",
        object: name,
        detail: `${Object.keys(object.seed).length} record(s)`,
      });
    }
    // Its fields are added below with columns already present.
    for (const [field, spec] of Object.entries(object.fields)) {
      next.fields.push({
        extensionId: ext,
        object: name,
        localName: field,
        name: field,
        tableName: table,
        columnName: hasColumn(spec) ? columnName(field) : null,
        type: spec.type,
        definition: storedDefinition(spec),
        status: "active",
        hiddenAt: null,
        createdAt: now,
        updatedAt: now,
      });
      changes.push({ kind: "add_field", object: name, field });
    }
  }
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    if (!declaredObjects.has(object.name)) {
      object.status = "hidden";
      object.hiddenAt = now;
      object.updatedAt = now;
      changes.push({
        kind: "hide_object",
        object: object.name,
        detail: `Hidden; its records are kept and can be dropped after ${HIDDEN_RETENTION_DAYS} days`,
      });
    }
  }

  // Fields ----------------------------------------------------------------------------------
  const targets: [string, Record<string, FieldManifest>, string][] = [
    ...Object.entries(manifest.objects).map(
      ([local, o]) =>
        [`${ext}.${local}`, o.fields, `objects.${local}.fields`] as [
          string,
          Record<string, FieldManifest>,
          string,
        ],
    ),
    ...Object.entries(manifest.fields).map(
      ([target, fields]) =>
        [target, fields, `fields.${target}`] as [string, Record<string, FieldManifest>, string],
    ),
  ];
  const declaredFields = new Set<string>();
  for (const [target, fields, basePath] of targets) {
    const own = target.startsWith(`${ext}.`);
    if (!own) {
      if (!isCoreTarget(target)) {
        const parts = splitObjectName(target);
        const exists = next.objects.some((o) => o.name === target && o.status === "active");
        if (!parts || !exists) {
          issues.push({
            code: "unknown_target",
            path: basePath,
            message: `Cannot add fields to ${target}: no such object is installed`,
          });
          continue;
        }
      }
    }
    const table = own
      ? (next.objects.find((o) => o.name === target) as ObjectState).tableName
      : sideTable(ext, target);
    for (const [local, spec] of Object.entries(fields)) {
      const name = registryFieldName(ext, target, local);
      const path = `${basePath}.${local}`;
      declaredFields.add(`${target}|${name}`);
      const mine = (f: FieldState) => f.extensionId === ext && f.object === target;
      let existing = next.fields.find((f) => mine(f) && f.localName === local);
      if (existing && existing.createdAt === now && existing.updatedAt === now && own) {
        // Created with its object above.
        if (changes.some((c) => c.kind === "create_object" && c.object === target)) continue;
      }
      if (!existing && spec.renamedFrom) {
        const old = next.fields.find(
          (f) => mine(f) && f.localName === spec.renamedFrom && f.status === "active",
        );
        if (old) {
          if (old.columnName) {
            const column = columnName(local);
            tableDdl.push(
              `ALTER TABLE ${ident(old.tableName)} RENAME COLUMN ${ident(old.columnName)} TO ${column}`,
              ...numberingRename(
                [old.tableName, old.columnName],
                [old.tableName, column],
                old.definition,
              ),
            );
            old.columnName = column;
          }
          changes.push({ kind: "rename_field", object: target, field: name, from: old.name });
          // A file field's files follow its name (ADR 0834, amended 2026-12-16).
          if (old.type === "file") {
            for (const table of ["core_record_file", "core_member_file"]) {
              dataStatements.push(
                CompiledQuery.raw(
                  `UPDATE ${table} SET field = ? WHERE object_type = ? AND field = ?`,
                  [name, target, old.name],
                ),
              );
            }
          }
          old.localName = local;
          old.name = name;
          old.updatedAt = now;
          existing = old;
        }
      }
      if (existing) {
        // A value moves between the record's table and the restricted store only by a person's
        // copy (ADR 0811): never by changing the declaration.
        if (isRestrictedField(existing.definition) !== isRestrictedField(spec)) {
          issues.push({
            code: "restricted_change",
            path: `${path}.restricted`,
            message: `${target}.${name} cannot become ${isRestrictedField(spec) ? "restricted" : "unrestricted"}: its values are kept ${isRestrictedField(spec) ? "with the record" : "apart from the record"}`,
            suggestion: "Add a new field instead, and remove this one",
          });
          continue;
        }
        if (existing.status === "hidden") {
          if (
            !sameStorage(existing.type, spec.type) ||
            (existing.type === "formula") !== (spec.type === "formula")
          ) {
            issues.push({
              code: "hidden_conflict",
              path,
              message: `A removed ${existing.type} field named ${local} still holds data on ${target}`,
              suggestion: `Choose another name, or drop the hidden field first (extension.dropHidden)`,
            });
            continue;
          }
          existing.status = "active";
          existing.hiddenAt = null;
          changes.push({ kind: "restore_field", object: target, field: name });
        }
        if (JSON.stringify(existing.definition.numbered) !== JSON.stringify(spec.numbered)) {
          // The column fills itself from a sequence made with it (ADR 1870).
          issues.push({
            code: "lossy_type_change",
            path: `${path}.numbered`,
            message: `The numbering of ${target}.${name} is set when the field is added`,
            suggestion: "Add a new numbered field instead",
          });
          continue;
        }
        if (existing.type !== spec.type) {
          const formulaSwap = (existing.type === "formula") !== (spec.type === "formula");
          const manyChange = (existing.definition.many ?? false) !== (spec.many ?? false);
          if (formulaSwap || manyChange || !isLosslessChange(existing.type, spec.type)) {
            issues.push({
              code: "lossy_type_change",
              path: `${path}.type`,
              message: `Changing ${target}.${name} from ${existing.type} to ${spec.type} could lose data`,
              suggestion:
                spec.type === "select" && (existing.type === "text" || existing.type === "longText")
                  ? `Add a new select field with editableOptions, carry the values into it with fieldOptions.carry (a product's setup runs it once per client, as an upgrade entry), keep ${local} internal and readOnly until then, then remove it`
                  : `Add a new ${spec.type} field (e.g. ${local}${spec.type[0]?.toUpperCase()}${spec.type.slice(1)}), copy the values with a tool, then remove ${local}`,
            });
            continue;
          }
          changes.push({
            kind: "change_type",
            object: target,
            field: name,
            detail: `${existing.type} → ${spec.type}`,
          });
          // SQLite keeps both in TEXT; on Postgres a date becoming a date and time is a new column
          // type, each date its midnight UTC (the views are dropped before this and made after).
          const from = existing.columnName
            ? postgresColumnType(existing.type, spec.many === true)
            : null;
          const to = existing.columnName ? postgresColumnType(spec.type, spec.many === true) : null;
          if (from !== to && existing.columnName) {
            const column = ident(existing.columnName);
            const using =
              existing.type === "date" && spec.type === "datetime"
                ? `(CAST(${column} AS timestamp) AT TIME ZONE 'UTC')`
                : `CAST(${column} AS ${(to as string).replace(' COLLATE "C"', "")})`;
            tableDdl.push(
              `ALTER TABLE ${ident(existing.tableName)} ALTER COLUMN ${column} TYPE ${to} USING ${using}`,
            );
          }
          existing.type = spec.type;
        } else if ((existing.definition.many ?? false) !== (spec.many ?? false)) {
          issues.push({
            code: "lossy_type_change",
            path: `${path}.many`,
            message: `Changing ${target}.${name} between one and many could lose data`,
            suggestion: "Add a new relation field instead",
          });
          continue;
        } else if (!sameDefinition(existing.definition, storedDefinition(spec))) {
          changes.push({ kind: "update_field", object: target, field: name });
        }
        existing.definition = storedDefinition(spec);
        existing.updatedAt = now;
        continue;
      }
      // A new field.
      const column = hasColumn(spec) ? columnName(local) : null;
      if (column) {
        if (!own && !knownTables.has(table)) {
          tableDdl.push(`CREATE TABLE ${table} (${'id text COLLATE "C" PRIMARY KEY NOT NULL'})`);
          knownTables.add(table);
        }
        if (next.fields.some((f) => f.tableName === table && f.columnName === column)) {
          issues.push({
            code: "rename_conflict",
            path,
            message: `Column ${column} already exists on ${table}`,
            suggestion: "Choose another field name",
          });
          continue;
        }
        const declaring = own ? manifest.objects[target.slice(ext.length + 1)] : undefined;
        tableDdl.push(
          ...numberingDdl(table, column, spec),
          `ALTER TABLE ${table} ADD COLUMN ${columnDdl(column, spec)}${stateDefault(declaring, local)}${numberingDefault(table, column, spec)}`,
          ...numberingOwner(table, column, spec),
        );
        // A time zone added to records that already exist is the deployment's zone, as a new
        // record's is (ADR 0460): no record is left without one, so a required zone never makes
        // an unrelated edit fail. The setting is read in the batch, so it is the zone then. A
        // located record's is its location's (ADR 0911).
        if (spec.type === "timezone" && !spec.default) {
          const at = declaring ? locatedZoneExpr(current, next, target, declaring, table) : null;
          dataStatements.push(
            CompiledQuery.raw(
              `UPDATE ${table} SET ${ident(column)} = COALESCE(${at ? `${at}, ` : ""}(SELECT ${"value #>> '{}'"} FROM core_settings WHERE key = ?), 'UTC') WHERE ${ident(column)} IS NULL`,
              [ORG_TIMEZONE_SETTING],
            ),
          );
        }
        // A located field added to records that already exist is the main location (ADR 0911):
        // every record is at a location from the start, as a new one is while there is one.
        if (declaring?.located?.field === local) {
          dataStatements.push(locationFill(table, column));
          fills.push({ object: target, field: name, table, column, added: true });
        }
      }
      next.fields.push({
        extensionId: ext,
        object: target,
        localName: local,
        name,
        tableName: table,
        columnName: column,
        type: spec.type,
        definition: storedDefinition(spec),
        status: "active",
        hiddenAt: null,
        createdAt: now,
        updatedAt: now,
      });
      changes.push({ kind: "add_field", object: target, field: name });
    }
  }
  // A located declaration new on a field that already held records: its empty ones are the main
  // location (ADR 0911). One statement per object; a field added in this plan is filled above.
  for (const [local, object] of Object.entries(manifest.objects)) {
    const field = object.located?.field;
    if (!field) continue;
    const name = `${ext}.${local}`;
    const was = current.objects.find((o) => o.name === name && o.status === "active");
    const column = current.fields.find(
      (f) => f.object === name && f.extensionId === ext && f.localName === field && f.columnName,
    );
    if (!was || !column?.columnName || was.definition.located?.field === field) continue;
    dataStatements.push(locationFill(column.tableName, column.columnName));
    fills.push({
      object: name,
      field,
      table: column.tableName,
      column: column.columnName,
      added: false,
    });
  }
  for (const field of next.fields) {
    if (field.extensionId !== ext || field.status !== "active") continue;
    if (!declaredFields.has(`${field.object}|${field.name}`)) {
      const objectHidden = next.objects.some(
        (o) => o.name === field.object && o.status === "hidden",
      );
      if (objectHidden) continue;
      field.status = "hidden";
      field.hiddenAt = now;
      field.updatedAt = now;
      changes.push({
        kind: "hide_field",
        object: field.object,
        field: field.name,
        detail: `Hidden; its data is kept and can be dropped after ${HIDDEN_RETENTION_DAYS} days`,
      });
    }
  }

  // Indexes (ADR 0100): the reconciler owns indexes named `<table>__<column>[__<column>…]` on
  // the extension's own tables. Declared ones are created (live rows only), others dropped.
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const wanted = new Map<string, string>();
    for (const fields of object.definition.indexes ?? []) {
      const columns = fields.map((field) => {
        if (field === "createdAt") return "created_at";
        if (field === "updatedAt") return "updated_at";
        const state = next.fields.find(
          (f) => f.object === object.name && f.extensionId === ext && f.localName === field,
        );
        return state?.columnName ?? null;
      });
      if (columns.some((c) => c === null)) continue;
      const name = ident(`${object.tableName}__${columns.join("__")}`);
      wanted.set(
        name,
        `CREATE INDEX IF NOT EXISTS ${name} ON ${ident(object.tableName)} (${columns.join(", ")}) WHERE deleted_at IS NULL`,
      );
    }
    // A slug is unique among the object's live records (stage 28, ADR 0442): the database
    // refuses a second one, whatever wrote it. A deleted record's slug can be taken again.
    for (const field of next.fields) {
      if (
        field.object !== object.name ||
        field.extensionId !== ext ||
        field.status !== "active" ||
        field.type !== "slug" ||
        !field.columnName ||
        field.tableName !== object.tableName
      ) {
        continue;
      }
      const column = ident(field.columnName);
      const name = ident(`${object.tableName}__${column}__unique`);
      wanted.set(
        name,
        `CREATE UNIQUE INDEX IF NOT EXISTS ${name} ON ${ident(object.tableName)} (${column}) WHERE deleted_at IS NULL AND ${column} IS NOT NULL`,
      );
    }
    // Declared uniqueness (stage 31, ADR 0502): no two live records with the same values while
    // in the rule's states. A partial unique index, so the database refuses the second record
    // (or a move back into a counted state), whoever writes it and however many at once. Its
    // name carries a hash of the rule, so a changed rule is a new index.
    for (const index of uniqueIndexes(next, object, ext)) {
      wanted.set(
        index.name,
        `CREATE UNIQUE INDEX IF NOT EXISTS ${index.name} ON ${ident(object.tableName)} (${index.columns.join(", ")}) WHERE ${index.where}`,
      );
    }
    // A promo code's folded word (ADR 0940): one live record per word, looked up by this index.
    for (const index of codeWordIndexes(next, object, ext)) wanted.set(index.name, index.ddl);
    // A shift's person (ADR 0621): its holder's triggers find its shifts by it.
    const staffed = staffedTables(next, object, pg);
    if (staffed) {
      const name = ident(`${object.tableName}__${staffed.who}`);
      wanted.set(
        name,
        `CREATE INDEX IF NOT EXISTS ${name} ON ${ident(object.tableName)} (${ident(staffed.who)}) WHERE deleted_at IS NULL`,
      );
      // Its kind, when the claim reads minutes from it (ADR 0760): the kind's triggers find its
      // shifts by it.
      const kind = staffed.margins?.kind;
      const byKind = kind ? ident(`${object.tableName}__${kind}`) : null;
      if (kind && byKind && byKind !== name) {
        wanted.set(
          byKind,
          `CREATE INDEX IF NOT EXISTS ${byKind} ON ${ident(object.tableName)} (${ident(kind)}) WHERE deleted_at IS NULL`,
        );
      }
      // The record its times follow (ADR 0751): that record's triggers find its shifts by it, in
      // the Trash too (a shift restored keeps its record's times).
      const link = staffed.times?.link;
      const byLink = link ? ident(`${object.tableName}__times_${link}`) : null;
      if (link && byLink) {
        wanted.set(
          byLink,
          `CREATE INDEX IF NOT EXISTS ${byLink} ON ${ident(object.tableName)} (${ident(link)})`,
        );
      }
    }
    // What a claim on a thing is found by (ADR 0765): its thing, and its margins' records.
    const occupies = occupiesTables(next, object, pg);
    for (const column of occupies ? occupiesIndexColumns(occupies) : []) {
      const name = ident(fitName(`${object.tableName}__occupies_${column}`));
      wanted.set(
        name,
        `CREATE INDEX IF NOT EXISTS ${name} ON ${ident(object.tableName)} (${ident(column)}) WHERE deleted_at IS NULL`,
      );
    }
    // What the agree triggers on a room find its classes by (ADR 0911).
    const agree = agreeTables(next, object, pg);
    for (const column of agree ? agreeIndexColumns(agree) : []) {
      const name = ident(fitName(`${object.tableName}__agree_${column}`));
      wanted.set(
        name,
        `CREATE INDEX IF NOT EXISTS ${name} ON ${ident(object.tableName)} (${ident(column)}) WHERE deleted_at IS NULL`,
      );
    }
    // On Postgres a name past 63 bytes is the fitted one (indexName), in the DDL and the compare.
    for (const [name, ddl] of [...wanted]) {
      const fitted = indexName(name);
      if (fitted === name) continue;
      wanted.delete(name);
      wanted.set(fitted, ddl.replace(` ${name} ON `, ` ${fitted} ON `));
    }
    const existing = (current.indexes ?? []).filter(
      (index) => index.table === object.tableName && index.name.startsWith(`${object.tableName}__`),
    );
    for (const index of existing) {
      if (wanted.has(index.name)) continue;
      tableDdl.push(`DROP INDEX IF EXISTS ${ident(index.name)}`);
      changes.push({ kind: "drop_index", object: object.name, detail: index.name });
    }
    for (const [name, ddl] of wanted) {
      if (existing.some((index) => index.name === name)) continue;
      tableDdl.push(ddl);
      changes.push({ kind: "add_index", object: object.name, detail: name });
    }
  }
  // An object hidden keeps its table, but not the index its agree triggers read by (ADR 0911):
  // the triggers go with the declaration.
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "hidden") continue;
    for (const index of current.indexes ?? []) {
      if (index.table !== object.tableName) continue;
      if (!index.name.startsWith(`${object.tableName}__agree_`)) continue;
      tableDdl.push(`DROP INDEX IF EXISTS ${ident(index.name)}`);
      changes.push({ kind: "drop_index", object: object.name, detail: index.name });
    }
  }

  // The time claim (ADR 0621): the triggers keeping each shift's claim are dropped before the
  // table changes and built again after them, and every claim is derived again from the records.
  // The claim on a thing (ADR 0765) the same way.
  const staffed = staffedPlan(current, next, ext, pg);
  const occupies = occupiesPlan(current, next, ext, now, pg);
  // The agree rules (ADR 0911) the same way: dropped before, built after, the table changes.
  const agree = agreePlan(current, next, ext, pg);
  // The hold on what an acceptance of a record covers (ADR 0753) the same way.
  const hold = holdPlan(current, next, ext, pg);
  const plan = finishPlan(
    db,
    ext,
    current,
    next,
    [
      ...staffed.drops,
      ...occupies.drops,
      ...agree.drops,
      ...hold.drops,
      ...tableDdl,
      ...staffed.creates,
      ...occupies.creates,
      ...agree.creates,
      ...hold.creates,
    ],
    [
      ...dataStatements,
      ...staffed.statements,
      ...occupies.statements,
      ...seedWrites,
      ...capacityBackfill(next, ext, now, pg),
      ...allowanceBackfill(next, ext, orgZone, now),
      ...planPriceBackfill(current, next, ext, now),
      ...titleBackfill(next, ext),
      ...exceptionCleanup(next, ext),
      ...signalCleanup(current, next, ext),
    ],
    changes,
    issues,
  );
  if (fills.length) plan.locationFills = fills;
  return plan;
}

function finishPlan(
  db: Kysely<CoreDatabase>,
  ext: string,
  current: SchemaState,
  next: SchemaState,
  tableDdl: string[],
  dataStatements: CompiledQuery[],
  changes: SchemaChange[],
  issues: ReconcileIssue[],
): ReconcilePlan {
  const views = buildViews(next);
  for (const { object, field, error } of views.errors) {
    const f = next.fields.find((x) => x.object === object && x.name === field);
    if (f?.extensionId !== ext) continue;
    issues.push({
      code: "formula",
      path: `${object}.${field}`,
      message: `${object}.${field}: ${error.message}`,
    });
  }
  for (const field of next.fields) {
    const type = views.formulaTypes.get(`${field.object}|${field.name}`);
    if (type) field.definition = { ...field.definition, resultType: type };
  }
  // Views are dropped before table DDL (SQLite checks views when tables are renamed) and
  // re-created after. Stale views of renamed objects are dropped too.
  const staleViews = current.objects
    .filter(
      (o) => !next.objects.some((n) => n.tableName === o.tableName && n.localName === o.localName),
    )
    .map((o) => `DROP VIEW IF EXISTS ${objectView(o.extensionId, o.localName)}`);
  const ddl = [...new Set([...staleViews, ...views.drops]), ...tableDdl, ...views.creates];

  const touched = new Set([
    ext,
    ...next.fields
      .filter((f) => changes.some((c) => c.object === f.object))
      .map((f) => f.extensionId),
  ]);
  const stateWrites: CompiledQuery[] = [];
  for (const extension of touched) {
    stateWrites.push(
      db.deleteFrom("core_extension_fields").where("extension_id", "=", extension).compile(),
      db.deleteFrom("core_extension_objects").where("extension_id", "=", extension).compile(),
    );
    for (const object of next.objects.filter((o) => o.extensionId === extension)) {
      stateWrites.push(
        db
          .insertInto("core_extension_objects")
          .values({
            name: object.name,
            extension_id: object.extensionId,
            local_name: object.localName,
            table_name: object.tableName,
            status: object.status,
            hidden_at: object.hiddenAt,
            definition: JSON.stringify(object.definition),
            created_at: object.createdAt,
            updated_at: object.updatedAt,
          })
          .compile(),
      );
    }
    const rows = next.fields.filter((f) => f.extensionId === extension);
    for (const field of rows) {
      stateWrites.push(
        db
          .insertInto("core_extension_fields")
          .values({
            extension_id: field.extensionId,
            object: field.object,
            local_name: field.localName,
            name: field.name,
            table_name: field.tableName,
            column_name: field.columnName,
            type: field.type,
            definition: JSON.stringify(field.definition),
            status: field.status,
            hidden_at: field.hiddenAt,
            created_at: field.createdAt,
            updated_at: field.updatedAt,
          })
          .compile(),
      );
    }
  }
  return {
    extension: ext,
    ddl,
    // A view made again loses its grants: the query reader's are given back (Postgres's alone).
    statements: [
      ...ddl.map(raw),
      ...[raw(queryReaderGrantsHere())],
      ...dataStatements,
      ...stateWrites,
    ],
    changes,
    issues,
    next,
  };
}

/**
 * Plans dropping extension `ext`'s hidden fields and objects that have been hidden for at least
 * `minAgeDays` (default 30). This destroys data; it is a separate, `destructive` call.
 */
export async function planDropHidden(
  db: Kysely<CoreDatabase>,
  ext: string,
  options: {
    now: string;
    minAgeDays?: number;
    only?: string[];
    /**
     * `<object>.<local field name>` never dropped: the fields of the extension's declared parts, hidden
     * while a part is off and kept for when it is on again (stage 78 step 5).
     */
    keep?: ReadonlySet<string>;
  },
): Promise<ReconcilePlan> {
  const current = await loadSchemaState(db);
  const next = clone(current);
  const cutoff = new Date(
    Date.parse(options.now) - (options.minAgeDays ?? HIDDEN_RETENTION_DAYS) * 86_400_000,
  ).toISOString();
  const due = (hiddenAt: string | null) => hiddenAt !== null && hiddenAt <= cutoff;
  const wanted = (name: string) => !options.only || options.only.includes(name);
  const tableDdl: string[] = [];
  const changes: SchemaChange[] = [];
  const droppedObjects = next.objects.filter(
    (o) => o.extensionId === ext && o.status === "hidden" && due(o.hiddenAt) && wanted(o.name),
  );
  for (const object of droppedObjects) {
    tableDdl.push(`DROP TABLE IF EXISTS ${ident(object.tableName)}`);
    changes.push({ kind: "drop_object", object: object.name });
  }
  next.objects = next.objects.filter((o) => !droppedObjects.includes(o));
  const droppedTables = new Set(droppedObjects.map((o) => o.tableName));
  const droppedFields = next.fields.filter(
    (f) =>
      f.extensionId === ext &&
      (droppedTables.has(f.tableName) ||
        (f.status === "hidden" &&
          due(f.hiddenAt) &&
          wanted(`${f.object}.${f.name}`) &&
          !options.keep?.has(`${f.object}.${f.localName}`))),
  );
  for (const field of droppedFields) {
    if (droppedTables.has(field.tableName)) continue;
    if (field.columnName) {
      tableDdl.push(`ALTER TABLE ${ident(field.tableName)} DROP COLUMN ${ident(field.columnName)}`);
    }
    changes.push({ kind: "drop_field", object: field.object, field: field.name });
  }
  next.fields = next.fields.filter((f) => !droppedFields.includes(f));
  // A side table left without columns is dropped with its last field.
  for (const table of new Set(droppedFields.map((f) => f.tableName))) {
    if (droppedTables.has(table)) continue;
    const isObjectTable = next.objects.some((o) => o.tableName === table);
    if (!isObjectTable && !next.fields.some((f) => f.tableName === table)) {
      tableDdl.push(`DROP TABLE IF EXISTS ${ident(table)}`);
    }
  }
  // Counters and claims of a dropped object go with its table (ADR 0431).
  // A stock object's counters and claims too (ADR 0680); its ledger stays, append-only.
  const capacityDrops = droppedObjects
    .filter((o) => o.definition.capacity || o.definition.stock)
    .flatMap((o) => [
      // What was counted as its records counts for itself again (ADR 1930).
      ...(o.definition.stock?.places ? [untieAllStatement(o.name, options.now)] : []),
      ...dropCapacityStatements(o.name, options.now),
      // And whether its records were low (ADR 0681).
      ...(o.definition.stock
        ? [CompiledQuery.raw("DELETE FROM core_stock_low WHERE object_type = ?", [o.name])]
        : []),
    ]);
  // A dropped claimant gives back the places its records held and took (ADR 0501), and a
  // dropped series or generated object takes its recurring bookkeeping with it (ADR 0500).
  const claimantDrops = droppedObjects
    .filter((o) => o.definition.claims)
    .flatMap((o) => releaseAllClaimsStatements(o.name, options.now));
  const recurringDrops = droppedObjects.flatMap((o) => dropRecurringStatements(o.name));
  // A dropped holder's terms, periods and uses go with its table; a dropped spender's open uses
  // are given back first (ADR 0493).
  const allowanceDrops = droppedObjects.flatMap((o) => {
    const declared = o.definition.allowance;
    if (!declared) return [];
    return dropAllowanceStatements(o.name, "holds" in declared ? "holder" : "spender", options.now);
  });
  // What orders granted of a dropped object goes with its table (ADR 0435): the orders stay.
  const granted = new Set(
    current.objects.flatMap((o) => {
      const to = o.definition.sellable?.grants?.object;
      return to ? [to.includes(".") ? to : `${o.extensionId}.${to}`] : [];
    }),
  );
  const subscriptionGranted = new Set(
    current.objects.flatMap((o) => {
      const to = o.definition.sellable?.recurring?.grants?.object;
      return to ? [to.includes(".") ? to : `${o.extensionId}.${to}`] : [];
    }),
  );
  // When each Person last had its journey signals (stage 53, ADR 0802) goes with its table.
  // And its signals' tallies (stage 82, ADR 1020).
  const signalDrops = droppedObjects.flatMap((o) => {
    const counted = (o.definition.signals ?? []).filter((s) => s.counted).map((s) => s.id);
    return [
      CompiledQuery.raw("DELETE FROM core_person_signal WHERE object_type = ?", [o.name]),
      ...(counted.length
        ? [
            CompiledQuery.raw(`DELETE FROM core_person_tally WHERE signal IN ${jsonIds()}`, [
              JSON.stringify(counted),
            ]),
          ]
        : []),
    ];
  });
  const grantDrops = droppedObjects.flatMap((o) => [
    ...(granted.has(o.name)
      ? [CompiledQuery.raw("DELETE FROM core_order_grant WHERE object_type = ?", [o.name])]
      : []),
    // What subscriptions granted of it (ADR 0510): the subscriptions stay.
    ...(subscriptionGranted.has(o.name)
      ? [CompiledQuery.raw("DELETE FROM core_subscription_grant WHERE object_type = ?", [o.name])]
      : []),
  ]);
  // A dropped object's or file field's files (ADR 0834, amended 2026-12-16): the rows here, their
  // R2 objects by trigger.
  const fileDrops = ["core_record_file", "core_member_file"].flatMap((table) => [
    ...droppedObjects.map((o) =>
      CompiledQuery.raw(`DELETE FROM ${table} WHERE object_type = ?`, [o.name]),
    ),
    ...droppedFields
      .filter((f) => !droppedTables.has(f.tableName) && f.type === "file")
      .map((f) =>
        CompiledQuery.raw(`DELETE FROM ${table} WHERE object_type = ? AND field = ?`, [
          f.object,
          f.name,
        ]),
      ),
  ]);
  // A dropped object's or restricted field's values in the restricted store (ADR 0811).
  const restrictedDrops = [
    ...droppedObjects.map((o) =>
      CompiledQuery.raw("DELETE FROM core_restricted_value WHERE object_type = ?", [o.name]),
    ),
    ...droppedFields
      .filter((f) => !droppedTables.has(f.tableName) && isRestrictedField(f.definition))
      .map((f) =>
        CompiledQuery.raw("DELETE FROM core_restricted_value WHERE object_type = ? AND field = ?", [
          f.object,
          f.name,
        ]),
      ),
  ];
  return finishPlan(
    db,
    ext,
    current,
    next,
    tableDdl,
    [
      ...capacityDrops,
      ...claimantDrops,
      ...recurringDrops,
      ...allowanceDrops,
      ...signalDrops,
      ...grantDrops,
      ...restrictedDrops,
      ...fileDrops,
    ],
    changes,
    [],
  );
}

/** Applies a plan atomically (one batch). Refuses plans with issues. */
export async function applyPlan(
  batch: (statements: CompiledQuery[]) => Promise<void>,
  plan: ReconcilePlan,
): Promise<void> {
  if (plan.issues.length) {
    throw new Error(
      `Refusing to apply a plan with issues: ${plan.issues.map((i) => i.message).join("; ")}`,
    );
  }
  await batch(plan.statements);
}
