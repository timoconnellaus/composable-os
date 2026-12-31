// `validateManifest`: the contract check `extension.check` runs. It returns structured issues a
// model can act on. Part of the extension manifest (`../manifest.ts`).

import { MUST_READ_SCHEMA } from "../acknowledge.ts";
import { checkObjectAges } from "../ages.ts";
import { checkObjectAgreements, checkObjectHealthNotes } from "../agreements.ts";
import { checkObjectAllowance } from "../allowance.ts";
import { checkArchetypeMark } from "../archetypes/mark.ts";
import { checkAutomation, laterObject } from "../automation-check.ts";
import { checkObjectBehaviour } from "../behaviour.ts";
import { checkObjectBillable } from "../billable.ts";
import { checkObjectBrief } from "../brief.ts";
import { checkObjectBring } from "../bring.ts";
import { checkObjectByHand } from "../by-hand.ts";
import { checkObjectByLocation } from "../by-location.ts";
import { checkObjectCalendarEntry } from "../calendar-entry.ts";
import { checkObjectCancelRule } from "../cancel-rule.ts";
import { checkObjectCapacity, checkObjectClaims } from "../capacity.ts";
import { checkObjectCertificate } from "../certificate.ts";
import { checkObjectChecklists } from "../checklists.ts";
import { checkObjectCircle } from "../circle.ts";
import { type HostModuleName, SUPPORTED_CONTRACT_VERSIONS } from "../contract.ts";
import { checkObjectDiscount } from "../discount.ts";
import {
  checkDocumentSchema,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_MAX_PATHS,
  type DocumentSchema,
  documentPathNode,
} from "../document.ts";
import { checkDocumentRules } from "../document-rules.ts";
import type { FieldTypeName } from "../field-types.ts";
import { checkFileFields } from "../file-fields.ts";
import { checkFormula, type FormulaFieldRef } from "../formula/compile.ts";
import { checkFreeFirst } from "../free-first.ts";
import { checkObjectGives } from "../gives.ts";
import { checkGuests } from "../guests.ts";
import { checkObjectIntake } from "../intake.ts";
import { journeySignalIssues } from "../journey-signals.ts";
import { checkObjectKeepsHours } from "../keeps-hours.ts";
import { checkLayouts } from "../layouts.ts";
import { checkObjectLends } from "../lends.ts";
import { checkObjectLimits } from "../limits.ts";
import { checkObjectLocated } from "../located.ts";
import { measureIssues } from "../measures.ts";
import { messageBlankIssues } from "../message-blanks.ts";
import { TERM_KEYS, unknownTermsIn } from "../messages.ts";
import { checkRoleMine } from "../mine.ts";
import { checkObjectNeeds } from "../needs.ts";
import { checkObjectOccupies } from "../occupies.ts";
import { checkObjectParties } from "../parties.ts";
import { declaredPath, mergeParts, partIssues } from "../parts.ts";
import { checkObjectPersonRules } from "../person-rules.ts";
import { checkPrivateRecords } from "../private-records.ts";
import { checkObjectQuoted } from "../quoted.ts";
import { checkRecordPage } from "../record-page.ts";
import { checkObjectRecurring } from "../recurring.ts";
import { checkObjectRepeats } from "../repeats.ts";
import { checkRestrictedFields, isRestrictedField } from "../restricted-fields.ts";
import { routineMailIssues } from "../routine-mail.ts";
import { checkGrantedHolder, checkObjectSellable } from "../sellable.ts";
import { checkObjectStaffed } from "../staffed.ts";
import { checkObjectStates, resolveFieldPath } from "../states.ts";
import { checkObjectStock, checkObjectStockMoves } from "../stock.ts";
import { checkObjectTally } from "../tally.ts";
import { checkObjectTeam } from "../team.ts";
import { checkObjectUnique } from "../unique.ts";
import { checkObjectWhoCan } from "../who-can.ts";
import { checkObjectWorkedOn } from "../worked-on.ts";
import { type FieldManifest, FORMAT_TYPES, onStep, PUBLISHED_FIELD_NAMES } from "./fields.ts";
import { CORE_FORMULA_FIELDS, formulaFields, objectFormulaEnvironment } from "./formula-fields.ts";
import {
  CORE_OBJECT_NAMES,
  CUSTOMER_READ_HOST_FIELDS,
  EXTENSION_ID_RE,
  FIELD_NAME_RE,
  FORBIDDEN_OPERATION_PREFIXES,
  OBJECT_NAME_RE,
  OPERATION_RE,
  RELATION_CORE_TARGETS,
  RESERVED_EXTENSION_IDS,
  RESERVED_FIELD_NAMES,
  RESERVED_OBJECT_NAMES,
  SEMVER_RE,
  TEXT_LIKE,
  TOOL_NAME_RE,
} from "./names.ts";
import { missingTabMessage, whenConditions } from "./objects.ts";
import { type ExtensionManifest, manifestSchema } from "./schema.ts";
import {
  deviceRoleIssues,
  portalIssues,
  screenIssues,
  screenViewIssues,
  todayItemIssues,
} from "./surface-issues.ts";
import { EXTENSION_PERMISSION_RE, toolPermissions } from "./surfaces.ts";

/**
 * A document field's schema, size and paths (ADR 0445); and that no other type carries them.
 * `fields` are the other fields the same extension declares on the object, which a path's name
 * may not repeat.
 */
function checkDocumentField(
  path: string,
  name: string,
  field: FieldManifest,
  fields: Record<string, FieldManifest>,
  known: ReadonlySet<string>,
  contract: (path: string, message: string) => void,
): void {
  if (field.type === "image" || field.type === "video") {
    for (const key of ["schema", "maxBytes", "paths", "rules"] as const) {
      if (field[key] !== undefined) {
        contract(
          `${path}.${key}`,
          `An ${field.type} field has the platform's schema and no ${key}`,
        );
      }
    }
    if (field.track) contract(`${path}.track`, `An ${field.type} is not tracked on the timeline`);
    return;
  }
  if (field.type === "richText") {
    // One fixed schema (ADR 0440): a field declares at most its size.
    for (const key of ["schema", "paths", "rules"] as const) {
      if (field[key] !== undefined) {
        contract(`${path}.${key}`, `A richText field has the platform's schema and no ${key}`);
      }
    }
    if (field.track) contract(`${path}.track`, "Rich text is not tracked on the timeline");
    if (
      field.maxBytes !== undefined &&
      (field.maxBytes < 1024 || field.maxBytes > DOCUMENT_MAX_BYTES)
    ) {
      contract(`${path}.maxBytes`, `maxBytes is from 1024 to ${DOCUMENT_MAX_BYTES}`);
    }
    return;
  }
  if (field.type !== "document") {
    for (const key of ["schema", "maxBytes", "paths", "rules"] as const) {
      if (field[key] !== undefined) {
        contract(`${path}.${key}`, `Only document and richText fields take ${key}`);
      }
    }
    return;
  }
  if (field.track) contract(`${path}.track`, "A document is not tracked on the timeline");
  if (!field.schema) {
    contract(`${path}.schema`, "A document field declares its schema");
    return;
  }
  // A document's refs may also name the media library (stage 42, ADR 0475): a lesson's video.
  const problems = checkDocumentSchema(field.schema, new Set([...known, "media"]));
  for (const [at, message] of problems) contract(`${path}.schema${at ? `.${at}` : ""}`, message);
  if (
    field.maxBytes !== undefined &&
    (field.maxBytes < 1024 || field.maxBytes > DOCUMENT_MAX_BYTES)
  ) {
    contract(`${path}.maxBytes`, `maxBytes is from 1024 to ${DOCUMENT_MAX_BYTES}`);
  }
  const paths = Object.entries(field.paths ?? {});
  if (paths.length > DOCUMENT_MAX_PATHS) {
    contract(`${path}.paths`, `A document declares at most ${DOCUMENT_MAX_PATHS} paths`);
  }
  for (const [pathName, spec] of paths) {
    const at = `${path}.paths.${pathName}`;
    if (!FIELD_NAME_RE.test(pathName) || RESERVED_FIELD_NAMES.has(pathName)) {
      contract(at, `A path's name is a camelCase field name that is not reserved`);
    }
    if (Object.hasOwn(fields, pathName)) {
      contract(at, `"${pathName}" is already a field: a path's name is a column of its own`);
    }
    const others = Object.entries(fields).filter(
      ([other, f]) => other !== name && f.type === "document" && f.paths && pathName in f.paths,
    );
    if (others.length) contract(at, `"${pathName}" is a path of ${others[0]?.[0]} too`);
    if (!problems.length) {
      const reached = documentPathNode(field.schema as unknown as DocumentSchema, spec);
      if (typeof reached === "string") contract(`${at}.path`, reached);
    }
  }
  if (field.rules !== undefined && !problems.length) {
    // A rule's `when` names a select field of the object, by its values (ADR 1340).
    const selects = new Map(
      Object.entries(fields)
        .filter(([, f]) => f.type === "select")
        .map(([n, f]) => [
          n,
          (f.options ?? []).map((o) => (typeof o === "string" ? o : String(o.value))),
        ]),
    );
    for (const [at, message] of checkDocumentRules(
      field.schema as unknown as DocumentSchema,
      field.rules,
      selects,
    )) {
      contract(`${path}.rules${at ? `.${at}` : ""}`, message);
    }
  }
}

/** One problem `check` found. `path` points into the manifest, e.g. `objects.project.fields.x`. */
export interface ManifestIssue {
  code:
    | "contract"
    | "formula_syntax"
    | "formula_type"
    | "formula_unknown_field"
    | "formula_unknown_function"
    | "formula_cycle"
    | "formula_too_complex";
  path: string;
  message: string;
  /** For formula issues: the character span in the expression. */
  span?: { start: number; end: number };
}

function coreFormulaRefs(object: string): Record<string, FormulaFieldRef> {
  const fields = (CORE_FORMULA_FIELDS as Record<string, Record<string, string>>)[object];
  if (!fields) return {};
  return Object.fromEntries(
    Object.entries(fields).map(([name, type]) => [name, { type, sql: name } as FormulaFieldRef]),
  );
}

export interface ValidateOptions {
  /**
   * Fields a formula on `object` may read, other than the extension's own fields on it: the
   * host supplies core and installed fields. Default: none.
   */
  baseFields?: (object: string) => Record<string, FormulaFieldRef>;
  /** Objects that exist outside this extension (`person`, `other.thing`). Default: core only. */
  knownObjects?: readonly string[];
  /**
   * Field types of objects outside this extension (installed extensions' objects), for the
   * automation checks; null when unknown (those checks are skipped). Core objects are built in.
   */
  objectFields?: (object: string) => Record<string, FieldTypeName> | null;
  /**
   * Further ids no extension may take: the host passes the namespaces of its own permissions
   * (`agreements`, `orders`, `people`, …), derived from its permission list, so a pack can never
   * declare a core permission such as `agreements:manage` as its own grantable one.
   */
  reservedIds?: readonly string[];
  /**
   * Packs installed (or beside it, for `cos ext check`) whose objects are in `knownObjects`: a
   * declared part that needs only these is checked in full; one that needs another is checked
   * for its shape and names only, and in full once that pack is installed (stage 78 step 5).
   * Default: the packs `knownObjects` names an object of.
   */
  packs?: readonly string[];
}

/**
 * The contract check: structure (zod), names, references, permissions and formulas. Returns
 * every issue found (empty when the manifest is valid) and the parsed manifest when it parsed.
 */
/** Every property name of a JSON schema, at any depth (objects, arrays, unions). */
function schemaKeys(schema: unknown, into: Set<string> = new Set()): Set<string> {
  if (!schema || typeof schema !== "object") return into;
  const node = schema as Record<string, unknown>;
  const properties = node.properties;
  if (properties && typeof properties === "object") {
    for (const [key, value] of Object.entries(properties as Record<string, unknown>)) {
      into.add(key);
      schemaKeys(value, into);
    }
  }
  for (const key of ["items", "additionalProperties"]) schemaKeys(node[key], into);
  for (const key of ["anyOf", "oneOf", "allOf"]) {
    if (Array.isArray(node[key])) for (const part of node[key] as unknown[]) schemaKeys(part, into);
  }
  return into;
}

export function validateManifest(
  input: unknown,
  options: ValidateOptions = {},
): { manifest: ExtensionManifest | null; issues: ManifestIssue[] } {
  const whole = validateWhole(input, options);
  const declared = whole.manifest;
  if (!declared?.parts || !Object.keys(declared.parts).length) return whole;
  // Declared parts (stage 78 step 5, ADR 1130). The pack alone, every part off, is checked above:
  // nothing of the pack's own may lean on what a part adds. Each part is then checked merged in
  // on its own, and all of them together, and what the check finds in what a part added is
  // reported at the part. A part needing a pack that is not here is checked for its shape and
  // names only; its contents are checked when that pack is installed (the install re-checks it).
  const issues: ManifestIssue[] = [...whole.issues];
  const seen = new Set(issues.map((i) => `${i.path}|${i.message}`));
  const push = (issue: ManifestIssue) => {
    const key = `${issue.path}|${issue.message}`;
    if (seen.has(key)) return;
    seen.add(key);
    issues.push(issue);
  };
  for (const issue of partIssues(declared)) push({ code: "contract", ...issue });
  const packs = new Set([
    ...(options.packs ?? []),
    ...(options.knownObjects ?? []).filter((o) => o.includes(".")).map((o) => o.split(".")[0]),
  ]);
  const ready = Object.entries(declared.parts)
    .filter(([, part]) => (part.needs ?? []).every((id) => packs.has(id)))
    .map(([name]) => name);
  const sets = [...ready.map((name) => [name]), ...(ready.length > 1 ? [ready] : [])];
  for (const names of sets) {
    const withParts = mergeParts(declared, names);
    for (const issue of withParts.issues) push({ code: "contract", ...issue });
    // The parts that are off stay declared: a declaration may name a field one of them adds
    // (`fieldInPart`), and says nothing more until that part is on.
    const off = Object.entries(declared.parts).filter(([name]) => !names.includes(name));
    const result = validateWhole(
      { ...withParts.manifest, parts: off.length ? Object.fromEntries(off) : undefined },
      options,
    );
    for (const issue of result.issues) {
      if (whole.issues.some((w) => w.path === issue.path && w.message === issue.message)) continue;
      const at = declaredPath(withParts.origins, issue.path);
      push(
        at
          ? { ...issue, path: at }
          : {
              ...issue,
              path: `parts.${names.join(", parts.")}`,
              message: `${issue.path}: ${issue.message}`,
            },
      );
    }
  }
  return { manifest: declared, issues };
}

/** The contract check of one manifest as it is, parts aside (`validateManifest` adds them). */
function validateWhole(
  input: unknown,
  options: ValidateOptions = {},
): { manifest: ExtensionManifest | null; issues: ManifestIssue[] } {
  const issues: ManifestIssue[] = [];
  const contract = (path: string, message: string) =>
    issues.push({ code: "contract", path, message });

  const parsed = manifestSchema.safeParse(input);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      contract(issue.path.join(".") || "(root)", issue.message);
    }
    return { manifest: null, issues };
  }
  const m = parsed.data;

  if (
    !EXTENSION_ID_RE.test(m.id) ||
    RESERVED_EXTENSION_IDS.has(m.id) ||
    options.reservedIds?.includes(m.id)
  ) {
    contract(
      "id",
      `Extension id "${m.id}" must be 2-30 lowercase letters or digits, start with a letter, and not be reserved`,
    );
  }
  if (!SEMVER_RE.test(m.version))
    contract("version", `Version "${m.version}" must be semver, e.g. 1.0.0`);
  if (!SUPPORTED_CONTRACT_VERSIONS.includes(m.contractVersion)) {
    contract(
      "contractVersion",
      `Contract version ${m.contractVersion} is not supported (supported: ${SUPPORTED_CONTRACT_VERSIONS.join(", ")})`,
    );
  }

  const ownObjects = Object.keys(m.objects).map((name) => `${m.id}.${name}`);
  const known = new Set<string>([
    ...CORE_OBJECT_NAMES,
    ...(options.knownObjects ?? []),
    ...ownObjects,
  ]);

  const checkFields = (
    base: string,
    object: string,
    fields: Record<string, FieldManifest>,
    env: Record<string, FormulaFieldRef>,
  ) => {
    for (const [name, field] of Object.entries(fields)) {
      const path = `${base}.${name}`;
      if (!FIELD_NAME_RE.test(name)) {
        contract(
          path,
          `Field name "${name}" must be camelCase letters and digits, starting lowercase`,
        );
      }
      if (RESERVED_FIELD_NAMES.has(name)) contract(path, `"${name}" is reserved on every record`);
      if (field.renamedFrom !== undefined && !FIELD_NAME_RE.test(field.renamedFrom)) {
        contract(`${path}.renamedFrom`, "renamedFrom must be a valid field name");
      }
      if (field.renamedFrom === name)
        contract(`${path}.renamedFrom`, "renamedFrom equals the name");
      if (field.type === "select" || field.type === "multiSelect") {
        // One whose options admins add to (a pick-or-add list: where an item is) may start empty.
        if (!field.options?.length && field.editableOptions !== true)
          contract(`${path}.options`, `${field.type} fields need options`);
        const values = field.options?.map((o) => o.value) ?? [];
        if (new Set(values).size !== values.length) {
          contract(`${path}.options`, "Option values must be unique");
        }
        for (const option of field.options ?? []) {
          if (!option.requires?.length) continue;
          if (field.type !== "select") {
            contract(`${path}.options`, "Only select fields take `requires`");
            continue;
          }
          for (const required of option.requires) {
            if (!(required in fields)) {
              contract(
                `${path}.options`,
                `Option "${option.value}" requires "${required}", which is not a field here`,
              );
            }
          }
        }
        if (!field.editableOptions && field.options?.some((o) => o.fixed !== undefined)) {
          contract(`${path}.options`, "Only fields with editableOptions take `fixed`");
        }
      } else if (field.options) {
        contract(`${path}.options`, `Only select and multiSelect fields take options`);
      }
      if (
        field.editableOptions !== undefined &&
        field.type !== "select" &&
        field.type !== "multiSelect"
      ) {
        contract(
          `${path}.editableOptions`,
          "Only select and multiSelect fields take editableOptions",
        );
      }
      if (field.type === "relation") {
        if (!field.to) contract(`${path}.to`, "relation fields need `to`");
        else if (
          !(RELATION_CORE_TARGETS as readonly string[]).includes(field.to) &&
          !(field.to.includes(".") && known.has(field.to))
        ) {
          contract(
            `${path}.to`,
            `Unknown relation target "${field.to}". Use person, organisation, task, location, proof or <extension>.<object>`,
          );
        }
      } else if (field.to !== undefined || field.many !== undefined) {
        contract(path, "Only relation fields take `to` and `many`");
      }
      if (field.type === "currency" && field.currency === undefined) {
        // Default applied by the host; nothing to report.
      } else if (field.type !== "currency" && field.currency !== undefined) {
        contract(`${path}.currency`, "Only currency fields take `currency`");
      }
      if (field.readOnly && field.required) {
        contract(`${path}.readOnly`, "A read-only field is set by the host and cannot be required");
      }
      if (field.format !== undefined && !FORMAT_TYPES[field.format].includes(field.type)) {
        contract(
          `${path}.format`,
          `The ${field.format} format is for ${FORMAT_TYPES[field.format].join(" or ")} fields`,
        );
      }
      if ((field.format === "record") !== (field.refersTo !== undefined)) {
        contract(
          `${path}.refersTo`,
          "A record format names the objects its id may be of (refersTo), and only it does",
        );
      }
      const placed = field.format === "region" || field.format === "postcode";
      if (placed !== (field.countryField !== undefined)) {
        contract(
          `${path}.countryField`,
          "A region or postcode format names the country field it is of (countryField), and only it does",
        );
      } else if (placed) {
        const of = Object.hasOwn(fields, field.countryField ?? "")
          ? fields[field.countryField ?? ""]
          : undefined;
        if (of?.type !== "country") {
          contract(
            `${path}.countryField`,
            `"${field.countryField}" is not a country field of this object`,
          );
        }
      }
      if ((field.format === "address") !== (field.addressFields !== undefined)) {
        contract(
          `${path}.addressFields`,
          "An address format names the fields that hold its other parts (addressFields), and only it does",
        );
      } else if (field.addressFields) {
        for (const [part, other] of Object.entries(field.addressFields)) {
          const of = Object.hasOwn(fields, other) ? fields[other] : undefined;
          const fits =
            other !== name &&
            (of?.type === "text" || (part === "country" && of?.type === "country"));
          if (!fits) {
            contract(
              `${path}.addressFields.${part}`,
              `"${other}" is not a ${part === "country" ? "country or text" : "text"} field of this object`,
            );
          }
        }
      }
      if (field.zoneField !== undefined) {
        const zone = Object.hasOwn(fields, field.zoneField) ? fields[field.zoneField] : undefined;
        if (field.type !== "datetime") {
          contract(
            `${path}.zoneField`,
            "Only a datetime field names the time zone it is in (zoneField)",
          );
        } else if (zone?.type !== "timezone") {
          contract(
            `${path}.zoneField`,
            `"${field.zoneField}" is not a timezone field of this object`,
          );
        }
      }
      if (field.format === "timeOfDayEnd" && !field.readOnly && (field.min ?? 0) < 1) {
        contract(
          `${path}.min`,
          "An end-of-day time is an upper bound: give it min 1, so 00:00 (allowing nothing) is refused",
        );
      }
      if (field.snapshotOf !== undefined) {
        const of = fields[field.snapshotOf];
        if (field.type !== "text") {
          contract(`${path}.snapshotOf`, "Only a text field keeps a name (snapshotOf)");
        } else if (!of || !(of.type === "user" || (of.type === "relation" && !of.many))) {
          contract(
            `${path}.snapshotOf`,
            `"${field.snapshotOf}" is not a user field or a single relation here`,
          );
        }
      }
      if (field.numbered) {
        if (field.type !== "text" || !field.readOnly) {
          contract(`${path}.numbered`, "Only a read-only text field is numbered by the host");
        } else if (
          field.default !== undefined ||
          field.defaultSetting !== undefined ||
          field.snapshotOf !== undefined ||
          field.format !== undefined ||
          field.restricted !== undefined
        ) {
          contract(
            `${path}.numbered`,
            "A numbered field takes no default, format, snapshotOf or restricted: the host fills it",
          );
        }
      }
      if (field.internal && field.required) {
        contract(
          `${path}.internal`,
          "An internal field cannot be required: no form shows it to fill in",
        );
      }
      checkDocumentField(path, name, field, fields, known, contract);
      if (["number", "currency", "percent"].includes(field.type)) {
        if (field.min !== undefined && field.max !== undefined && field.min > field.max) {
          contract(`${path}.min`, "min is above max");
        }
        if (typeof field.default === "number") {
          const d = field.default;
          const step = field.step;
          if (
            (field.min !== undefined && d < field.min) ||
            (field.max !== undefined && d > field.max) ||
            (step !== undefined && !onStep(d, field.min ?? 0, step))
          ) {
            contract(`${path}.default`, "The default is outside the field's min, max or step");
          }
        }
      } else {
        for (const key of ["min", "max", "step"] as const) {
          if (field[key] !== undefined)
            contract(`${path}.${key}`, `Only number fields take ${key}`);
        }
      }
      if (field.type === "formula") {
        if (field.required) contract(`${path}.required`, "Formula fields cannot be required");
        if (field.track)
          contract(`${path}.track`, "Formula fields cannot be tracked on the timeline");
        if (!field.expression?.trim()) {
          contract(`${path}.expression`, "formula fields need an expression");
        } else {
          const result = checkFormula(field.expression, { fields: env }, name);
          if (!result.ok) {
            issues.push({
              code: result.issue.code,
              path: `${path}.expression`,
              message: `${object}.${name}: ${result.issue.message}`,
              span: result.issue.span,
            });
          }
        }
      } else if (field.expression !== undefined) {
        contract(`${path}.expression`, "Only formula fields take an expression");
      }
    }
  };

  for (const [name, object] of Object.entries(m.objects)) {
    const path = `objects.${name}`;
    if (!OBJECT_NAME_RE.test(name)) {
      contract(
        path,
        `Object name "${name}" must be lowercase letters and digits, starting with a letter`,
      );
    }
    if (RESERVED_OBJECT_NAMES.has(name)) contract(path, `"${name}" is a reserved object name`);
    if (object.renamedFrom !== undefined && !OBJECT_NAME_RE.test(object.renamedFrom)) {
      contract(`${path}.renamedFrom`, "renamedFrom must be a valid object name");
    }
    const title = object.fields[object.titleField];
    if (!title) {
      contract(`${path}.titleField`, `titleField "${object.titleField}" is not a field of ${name}`);
    } else if (!TEXT_LIKE.includes(title.type)) {
      contract(
        `${path}.titleField`,
        `titleField must be a text-like field (${TEXT_LIKE.join(", ")})`,
      );
    }
    // Every record's own timestamps can be read too, as on the host (formulaEnvironment).
    const env = objectFormulaEnvironment(object);
    checkFields(`${path}.fields`, `${m.id}.${name}`, object.fields, env);
    checkObjectBehaviour(m, name, object, contract);
    checkArchetypeMark(name, object, contract);
    checkObjectParties(m.objects, name, object, contract);
    checkObjectCapacity(m, name, object, contract);
    checkObjectSellable(m, name, object, contract);
    checkObjectStock(m, name, object, contract);
    checkObjectStockMoves(m, name, object, contract);
    checkObjectAllowance(m, name, object, contract);
    // A make-up is given as a pass is granted (ADR 2422): nobody else makes one up.
    const spends =
      object.allowance && "spends" in object.allowance ? object.allowance.spends : null;
    const madeUp = spends?.makeUp ? m.objects[spends.makeUp.object] : undefined;
    if (spends?.makeUp && madeUp) checkGrantedHolder(m, spends.makeUp.object, madeUp, contract);
    checkObjectDiscount(m, name, object, contract);
    checkObjectAgreements(m, name, object, contract);
    checkObjectAges(m, name, object, contract);
    checkObjectBring(m, name, object, contract);
    checkGuests(m, name, object, contract);
    checkObjectLends(m, name, object, contract);
    checkObjectWhoCan(m, name, object, contract);
    checkFreeFirst(m, name, object, contract);
    checkObjectTally(m, name, object, contract);
    checkObjectNeeds(m, name, object, contract);
    checkObjectCertificate(m, name, object, contract);
    checkObjectHealthNotes(m, name, object, contract);
    checkObjectPersonRules(m, name, object, contract);
    checkObjectStates(m, name, object, contract);
    checkObjectClaims(m, name, object, contract);
    checkObjectUnique(m, name, object, contract);
    checkObjectLimits(m, name, object, contract);
    checkObjectCancelRule(m, name, object, contract);
    checkObjectRepeats(m, name, object, contract);
    checkObjectRecurring(m, name, object, contract);
    checkObjectStaffed(m, name, object, contract);
    checkObjectWorkedOn(m, name, object, contract);
    checkObjectBillable(m, name, object, contract);
    checkObjectQuoted(m, name, object, contract);
    checkObjectTeam(m, name, object, contract);
    checkObjectOccupies(m, name, object, contract);
    checkObjectKeepsHours(m, name, object, contract);
    checkObjectLocated(m, name, object, contract);
    checkObjectByLocation(m, name, object, contract);
    checkObjectCalendarEntry(m, name, object, contract);
    checkObjectCircle(m, name, object, contract);
    checkObjectGives(m, name, object, contract);
    checkObjectIntake(m, name, object, contract);
    checkObjectChecklists(m, name, object, contract);
    object.requireOneOf?.forEach((group, i) => {
      for (const field of group) {
        if (!object.fields[field]) {
          contract(`${path}.requireOneOf.${i}`, `"${field}" is not a field of ${name}`);
        }
      }
    });
    object.differ?.forEach((pair, i) => {
      for (const field of pair) {
        if (!object.fields[field]) {
          contract(`${path}.differ.${i}`, `"${field}" is not a field of ${name}`);
        }
      }
      if (pair[0] === pair[1]) contract(`${path}.differ.${i}`, "name two different fields");
    });
    if (object.replacedBy !== undefined) {
      const by = object.fields[object.replacedBy];
      const self = `${m.id}.${name}`;
      if (by?.type !== "relation" || by.to !== self || by.many) {
        contract(
          `${path}.replacedBy`,
          `"${object.replacedBy}" is not a relation of ${name} to one ${self}`,
        );
      }
    }
    for (const field of object.titleDefault?.from ?? []) {
      if (object.fields[field]?.type !== "relation") {
        contract(`${path}.titleDefault`, `"${field}" is not a relation field of ${name}`);
      }
    }
    checkObjectByHand(m, name, object, contract);
    checkObjectBrief(m, name, object, contract);
    checkRecordPage(m, name, object, contract);
    for (const [fieldName, field] of Object.entries(object.fields)) {
      const fieldPath = `${path}.fields.${fieldName}`;
      if (field.default !== undefined) {
        const expected =
          field.type === "boolean"
            ? "boolean"
            : ["number", "currency", "percent"].includes(field.type)
              ? "number"
              : ["text", "longText", "select", "date", "email", "phone", "url"].includes(field.type)
                ? "string"
                : null;
        if (!expected) contract(`${fieldPath}.default`, `${field.type} fields take no default`);
        else if (typeof field.default !== expected) {
          contract(`${fieldPath}.default`, `The default must be a ${expected}`);
        } else if (
          field.type === "select" &&
          !field.options?.some((o) => o.value === field.default)
        ) {
          contract(`${fieldPath}.default`, "The default must be one of the options");
        }
      }
      if (field.defaultSetting !== undefined && !m.settings[field.defaultSetting]) {
        contract(
          `${fieldPath}.defaultSetting`,
          `"${field.defaultSetting}" is not one of this extension's settings`,
        );
      }
    }
    if (object.owner !== undefined) {
      const owner = object.fields[object.owner];
      if (!owner) contract(`${path}.owner`, `owner "${object.owner}" is not a field of ${name}`);
      else if (owner.type !== "user") contract(`${path}.owner`, "owner must name a user field");
    }
    if (object.customer !== undefined) {
      const c = object.customer;
      const whose = object.fields[c.field];
      if (!whose) {
        contract(`${path}.customer.field`, `customer field "${c.field}" is not a field of ${name}`);
      } else if (whose.type !== "relation" || whose.to !== "person" || whose.many) {
        contract(`${path}.customer.field`, "customer.field must be a relation to one person");
      }
      for (const key of ["read", "write"] as const) {
        if (new Set(c[key]).size !== c[key].length) {
          contract(`${path}.customer.${key}`, `customer.${key} lists a field twice`);
        }
        for (const fieldName of c[key]) {
          // The record's own times are fields every record has (the host sets them): a customer
          // may read when their record was made or last changed, never set it.
          if (key === "read" && CUSTOMER_READ_HOST_FIELDS.has(fieldName)) continue;
          if (!object.fields[fieldName]) {
            contract(
              `${path}.customer.${key}`,
              `customer.${key} lists "${fieldName}", which is not a field of ${name}`,
            );
          }
        }
      }
      for (const fieldName of c.write) {
        if (fieldName === c.field) {
          contract(`${path}.customer.write`, "customer.write may not list the customer field");
        }
        if (!c.read.includes(fieldName)) {
          contract(
            `${path}.customer.write`,
            `customer.write lists "${fieldName}", which customer.read does not`,
          );
        }
      }
    }
  }

  // The conditions of a `when` (ADRs 0438, 0689 and 2072), declared at `path` under `key`.
  function checkWhen(
    name: string,
    object: ExtensionManifest["objects"][string],
    key: "public" | "signedIn" | "customer.guardians",
    path: string,
    declared: NonNullable<NonNullable<typeof object.signedIn>["when"]>,
  ) {
    // One condition, or a list of them that must all hold (ADR 0689).
    const list = Array.isArray(declared);
    whenConditions(declared).forEach((when, i) => {
      const at = list ? `${path}.when.${i}` : `${path}.when`;
      if (when.visitorsOnly !== undefined && key !== "public") {
        contract(`${at}.visitorsOnly`, "visitorsOnly is the public's: signedIn has no visitors");
      }
      if (when.setting !== undefined) {
        // A setting of this extension, picked from its options (ADR 2140).
        const setting = Object.hasOwn(m.settings ?? {}, when.setting)
          ? m.settings?.[when.setting]
          : undefined;
        if (when.via !== undefined || when.field !== undefined || when.is !== undefined) {
          contract(at, `${key}.when.setting stands with its values (in) alone`);
        }
        if (setting?.type !== "select" || !when.in) {
          contract(`${at}.setting`, `${key}.when.setting must name a select setting, with in`);
          return;
        }
        const values = new Set(
          (setting.options ?? []).map((o) => (typeof o === "string" ? o : o.value)),
        );
        for (const value of when.in) {
          if (!values.has(value)) {
            contract(`${at}.in`, `"${value}" is not an option of the setting ${when.setting}`);
          }
        }
        return;
      }
      let target = object;
      let targetName = name;
      if (when.is !== undefined) {
        // A tick box of the record itself, or (ADR 2140) of the one a relation points to:
        // ticked, or not (empty included).
        const via = when.via === undefined ? undefined : object.fields[when.via];
        const local =
          via?.type === "relation" && !via.many && via.to?.startsWith(`${m.id}.`)
            ? via.to.slice(m.id.length + 1)
            : null;
        const on = when.via === undefined ? object : local ? m.objects[local] : undefined;
        const box = when.field === undefined ? undefined : on?.fields[when.field];
        if (when.in !== undefined || box?.type !== "boolean") {
          contract(
            at,
            `${key}.when.is names a boolean field of ${name}, or of the record via points to, with no in`,
          );
        }
        return;
      }
      if (when.via !== undefined) {
        const via = object.fields[when.via];
        const local =
          via?.type === "relation" && !via.many && via.to?.startsWith(`${m.id}.`)
            ? via.to.slice(m.id.length + 1)
            : null;
        const pointed = local ? m.objects[local] : undefined;
        if (!pointed || !local) {
          contract(
            `${at}.via`,
            `${key}.when.via must name a relation of ${name} to one record of another of this extension's objects`,
          );
          return;
        }
        target = pointed;
        targetName = local;
      }
      if (when.field === undefined && when.in === undefined) {
        // `via` alone (ADR 0689): the record it points to is one the public reads.
        if (when.via === undefined) {
          contract(at, `${key}.when needs a field and its values, or a via`);
        } else if (key !== "public") {
          contract(
            `${at}.via`,
            "via alone is the public's: it reads the record it points to as the public does",
          );
        } else if (!target.public) {
          contract(
            `${at}.via`,
            `${targetName} declares no public: via alone means its record is one the public reads`,
          );
        } else if (whenConditions(target.public.when).some((c) => c.field === undefined)) {
          contract(
            `${at}.via`,
            `${targetName}'s own public.when uses via alone: one step only, no chains`,
          );
        }
        return;
      }
      if (when.field === undefined || when.in === undefined) {
        contract(at, `${key}.when names a field and its values (in) together`);
        return;
      }
      const field = target.fields[when.field];
      if (field?.type !== "select") {
        contract(`${at}.field`, `${key}.when.field must name a select field of ${targetName}`);
        return;
      }
      const values = new Set(
        (field.options ?? []).map((o) => (typeof o === "string" ? o : o.value)),
      );
      for (const value of when.in) {
        if (!values.has(value)) {
          contract(`${at}.in`, `"${value}" is not an option of ${targetName}.${when.field}`);
        }
      }
    });
  }

  // What the public may read (ADR 0438): fields of the object's own, and a condition on a
  // state of the record or of one record of this extension it points to.
  // What every signed-in customer may read (ADR 0447) has the same shape and the same checks.
  const readDeclarations = Object.entries(m.objects).flatMap(([name, object]) =>
    (["public", "signedIn"] as const).flatMap((key) => {
      const declared = object[key];
      return declared ? [{ name, object, key, p: declared }] : [];
    }),
  );
  for (const { name, object, key, p } of readDeclarations) {
    const path = `objects.${name}.${key}`;
    // A publishable object with an author (ADR 0810) declares both: the author reads the working
    // copy, the public the published version.
    if (key === "public" && object.customer && !object.publishable) {
      contract(path, "An object declares customer or public, not both");
    }
    if (key === "signedIn" && object.public) {
      contract(
        path,
        "An object declares public or signedIn, not both: the public's is read by customers too",
      );
    }
    if (new Set(p.read).size !== p.read.length)
      contract(`${path}.read`, `${key}.read lists a field twice`);
    for (const fieldName of p.read) {
      const hostField =
        key === "public" &&
        object.publishable !== undefined &&
        (fieldName === "publishedAt" || fieldName === "publishedVersion");
      if (!object.fields[fieldName] && !hostField) {
        contract(
          `${path}.read`,
          `${key}.read lists "${fieldName}", which is not a field of ${name}`,
        );
      }
    }
    if (key === "signedIn" && object.customer) {
      // Shared records are read with the fields a customer reads of their own, and no other.
      for (const fieldName of p.read) {
        if (!object.customer.read.includes(fieldName)) {
          contract(
            `${path}.read`,
            `signedIn.read lists "${fieldName}", which customer.read does not: a shared record shows no more than one's own`,
          );
        }
      }
    }
    if (p.when) checkWhen(name, object, key, path, p.when);
  }
  for (const [name, object] of Object.entries(m.objects)) {
    const guardians = object.customer?.guardians;
    if (!guardians?.when) continue;
    const path = `objects.${name}.customer.guardians`;
    checkWhen(name, object, "customer.guardians", path, guardians.when);
    if (guardians.write) {
      contract(
        `${path}.when`,
        "guardians.when limits what a guardian reads: it is not declared with write",
      );
    }
  }

  // Versions (ADR 0446): the content a version keeps is fields of the object's own that a person
  // edits, and the host's two published fields are not taken.
  for (const [name, object] of Object.entries(m.objects)) {
    const p = object.publishable;
    if (!p) continue;
    const path = `objects.${name}.publishable`;
    if (new Set(p.content).size !== p.content.length) {
      contract(`${path}.content`, "publishable.content lists a field twice");
    }
    for (const fieldName of p.content) {
      const field = object.fields[fieldName];
      if (!field) {
        contract(`${path}.content`, `"${fieldName}" is not a field of ${name}`);
      } else if (field.type === "formula" || (field.readOnly && !object.customer)) {
        // With an author (ADR 0810) the content is the author's and what the host sets beside it
        // (what a review is about): a read-only field may be content, a formula still not.
        contract(
          `${path}.content`,
          `"${fieldName}" is ${field.type === "formula" ? "a formula" : "read-only"}: content is what staff edit`,
        );
      }
    }
    // The records that run its versions (ADR 1340, amended 2026-12-22): one of this extension's
    // objects, its relation here, a number field for the version and a select for when it runs.
    if (p.pinnedBy) {
      const pin = p.pinnedBy;
      const holder = m.objects[pin.object];
      const at = `${path}.pinnedBy`;
      if (!holder) {
        contract(`${at}.object`, `"${pin.object}" is not an object of this extension`);
      } else {
        const link = holder.fields[pin.field];
        if (link?.type !== "relation" || (link.to !== name && link.to !== `${m.id}.${name}`)) {
          contract(
            `${at}.field`,
            `pinnedBy.field must name a relation of ${pin.object} to ${name}`,
          );
        }
        if (holder.fields[pin.version]?.type !== "number") {
          contract(`${at}.version`, `pinnedBy.version must name a number field of ${pin.object}`);
        }
        const live = holder.fields[pin.live.field];
        const values = new Set((live?.options ?? []).map((o) => o.value));
        if (live?.type !== "select" || pin.live.in.some((v) => !values.has(v))) {
          contract(
            `${at}.live`,
            `pinnedBy.live must name a select field of ${pin.object} and values it has`,
          );
        }
      }
    }
    // The address and the date a reader is shown (stage 28, ADR 0441, ADR 0442).
    if (p.slug !== undefined) {
      const slug = object.fields[p.slug];
      if (slug?.type !== "slug") {
        contract(`${path}.slug`, `publishable.slug must name a slug field of ${name}`);
      } else if (p.content.includes(p.slug)) {
        contract(
          `${path}.slug`,
          "The slug is the record's address, not content: leave it out of content",
        );
      }
    }
    if (p.date !== undefined) {
      const date = object.fields[p.date];
      if (!date || (date.type !== "date" && date.type !== "datetime")) {
        contract(`${path}.date`, `publishable.date must name a date or datetime field of ${name}`);
      } else if (!p.content.includes(p.date)) {
        contract(`${path}.date`, "publishable.date is content: list it in content too");
      }
    }
    // Staff read names (ADR 0708): the title of a related record of the same pack, beside the
    // values a staff reader is given; never a person, an organisation or another pack's record.
    if (p.staffNames !== undefined) {
      if (p.staffRead !== true) {
        contract(`${path}.staffNames`, "publishable.staffNames needs staffRead");
      }
      for (const entry of p.staffNames) {
        const fieldName = typeof entry === "string" ? entry : entry.field;
        const orderName = typeof entry === "string" ? undefined : entry.order;
        const field = object.fields[fieldName];
        const to = field?.type === "relation" ? field.to : undefined;
        const local = to?.startsWith(`${m.id}.`) ? to.slice(m.id.length + 1) : undefined;
        if (!p.content.includes(fieldName) || !to || field?.many) {
          contract(
            `${path}.staffNames`,
            `"${fieldName}" must be a single relation field listed in content`,
          );
        } else if (local === undefined || !m.objects[local] || local === name) {
          contract(
            `${path}.staffNames`,
            `"${fieldName}" must relate to another object of this pack (${m.id}.*)`,
          );
        } else {
          // Its title goes to every staff reader, pack roles included, read as it is on the
          // record: so the target is a plain grouping object with no row rules of its own (no
          // versions whose draft is not yet published, no customer, no access holders), and its
          // title is plain text (never an email, a phone or a choice).
          const target = m.objects[local] as (typeof m.objects)[string];
          const rules = (
            [
              ["publishable", target.publishable],
              ["customer", target.customer],
              ["customerVia", target.customerVia],
              ["access", target.access],
            ] as const
          )
            .filter(([, declared]) => declared !== undefined)
            .map(([key]) => key);
          if (rules.length) {
            contract(
              `${path}.staffNames`,
              `"${fieldName}" relates to ${m.id}.${local}, which declares ${rules.join(", ")}: staffNames names only an object with no row rules of its own`,
            );
          } else if (target.fields[target.titleField]?.type !== "text") {
            contract(
              `${path}.staffNames`,
              `"${fieldName}" relates to ${m.id}.${local}, whose title field is not plain text`,
            );
          } else if (orderName !== undefined && target.fields[orderName]?.type !== "number") {
            contract(
              `${path}.staffNames`,
              `"${fieldName}" orders by "${orderName}", which is not a number field of ${m.id}.${local}`,
            );
          }
        }
      }
    }
    // The states a record may be published in (ADR 0810): values of the object's states field.
    if (p.publishIn !== undefined) {
      const stateField = object.states ? object.fields[object.states.field] : undefined;
      if (!object.states || stateField?.type !== "select") {
        contract(`${path}.publishIn`, "publishable.publishIn names states: declare states first");
      } else {
        const states = new Set(
          (stateField.options ?? []).map((o) => (typeof o === "string" ? o : o.value)),
        );
        if (new Set(p.publishIn).size !== p.publishIn.length) {
          contract(`${path}.publishIn`, "publishable.publishIn lists a state twice");
        }
        for (const state of p.publishIn) {
          if (!states.has(state)) {
            contract(
              `${path}.publishIn`,
              `"${state}" is not a state of ${name} (${object.states.field})`,
            );
          }
        }
      }
    }
    if (object.public) {
      // Without a slug the public's records are listed only (ADR 0810): content.list, never
      // content.get. The public reads the published version (ADR 0442): its content, its address and when it
      // went live, and fields the host keeps on the working copy that are not computed from it.
      for (const fieldName of object.public.read) {
        const field = object.fields[fieldName];
        if (field?.type === "formula") {
          contract(
            `objects.${name}.public.read`,
            `public.read lists "${fieldName}", a formula: on a publishable object a formula reads the working copy`,
          );
        }
      }
    }
    // An author (ADR 0810): the customer reads and writes the working copy; anyone else outside
    // reads only the published version, never by an address and never whose it is.
    if (object.customerVia) {
      contract(
        path,
        "A publishable object declares no customerVia: what outsiders read of it is its published version",
      );
    }
    if (object.customer) {
      if (p.slug !== undefined) {
        contract(
          `${path}.slug`,
          "A publishable object with an author (customer) has no slug: its records are listed, not addressed",
        );
      }
      if (object.public?.read.includes(object.customer.field)) {
        contract(
          `objects.${name}.public.read`,
          `public.read lists "${object.customer.field}", the author: the public never reads whose it is`,
        );
      }
      // The public reads a field that is not content from the working copy, as it is now: one
      // the author writes would reach the website unapproved (the review of #367).
      const content = new Set(p.content);
      for (const field of object.public?.read ?? []) {
        if (object.customer.write.includes(field) && !content.has(field)) {
          contract(
            `objects.${name}.public.read`,
            `public.read lists "${field}", which the author writes: list it in publishable.content, so the public reads it only as a person published it`,
          );
        }
      }
      // The day it goes live is filled by the publish, which the author's fields refuse.
      if (p.date !== undefined && object.customer.write.includes(p.date)) {
        contract(
          `${path}.date`,
          `publishable.date "${p.date}" is filled when it is published: the author does not write it`,
        );
      }
    }
    for (const taken of PUBLISHED_FIELD_NAMES) {
      const clash =
        Object.hasOwn(object.fields, taken) ||
        Object.values(object.fields).some((f) => f.paths && taken in f.paths);
      if (clash) {
        contract(
          `objects.${name}.fields.${taken}`,
          `"${taken}" is the host's on a publishable object`,
        );
      }
    }
    // Read and understood (stage 38, ADR 0702): who must read is a "must read" document of the
    // object's own, outside the content; who manages it is a restricted, grantable permission;
    // and nobody outside the org reads the object.
    if (p.acknowledge) {
      const { who, manage } = p.acknowledge;
      const field = object.fields[who];
      if (
        field?.type !== "document" ||
        JSON.stringify(field.schema) !== JSON.stringify(MUST_READ_SCHEMA)
      ) {
        contract(
          `${path}.acknowledge.who`,
          `acknowledge.who must name a document field of ${name} whose schema is MUST_READ_SCHEMA`,
        );
      } else if (p.content.includes(who)) {
        contract(
          `${path}.acknowledge.who`,
          "Who must read is not content: it changes at once, not with a publish. Leave it out of content",
        );
      }
      if (!(m.restricted ?? []).includes(manage) || !(m.grantable ?? []).includes(manage)) {
        contract(
          `${path}.acknowledge.manage`,
          `acknowledge.manage must be a restricted and grantable permission of this extension (restricted and grantable list "${manage}")`,
        );
      }
      if (object.public || object.signedIn) {
        contract(
          `${path}.acknowledge`,
          "An acknowledged object is for staff: it declares no public or signedIn",
        );
      }
      // ADR 0706: fields guarded as who must read is are the object's own, outside the content;
      // the owner told each week is a user field of its own.
      const managed = p.acknowledge.managed ?? [];
      managed.forEach((fieldName, i) => {
        const at = `${path}.acknowledge.managed.${i}`;
        const f = object.fields[fieldName];
        if (!f || f.type === "formula" || f.readOnly) {
          contract(at, `"${fieldName}" is not a field of ${name} a person writes`);
        } else if (p.content.includes(fieldName) || fieldName === who) {
          contract(
            at,
            fieldName === who
              ? "Who must read is guarded already: leave it out of managed"
              : "A managed field is not content: it changes at once, not with a publish",
          );
        } else if (managed.indexOf(fieldName) !== i) {
          contract(at, `"${fieldName}" is listed twice`);
        }
      });
      const owner = p.acknowledge.owner;
      if (owner !== undefined && object.fields[owner]?.type !== "user") {
        contract(
          `${path}.acknowledge.owner`,
          `acknowledge.owner must name a user field of ${name}: who is told who has not confirmed`,
        );
      }
      if (p.acknowledge.notices?.outstanding && owner === undefined) {
        contract(
          `${path}.acknowledge.notices.outstanding`,
          "The weekly notice goes to the record's owner: name its user field in acknowledge.owner",
        );
      }
    }
  }

  // What a customer reads of a record their own record points to (ADR 0439): fields of this
  // object, through a relation of another of this extension's objects that declares a customer.
  for (const [name, object] of Object.entries(m.objects)) {
    const v = object.customerVia;
    if (!v) continue;
    const path = `objects.${name}.customerVia`;
    if (object.customer) {
      contract(path, "An object that declares a customer cannot also declare customerVia");
    }
    if (new Set(v.read).size !== v.read.length) {
      contract(`${path}.read`, "customerVia.read lists a field twice");
    }
    for (const fieldName of v.read) {
      if (!object.fields[fieldName]) {
        contract(
          `${path}.read`,
          `customerVia.read lists "${fieldName}", which is not a field of ${name}`,
        );
      }
    }
    const local = v.from.startsWith(`${m.id}.`) ? v.from.slice(m.id.length + 1) : null;
    const from = local ? m.objects[local] : undefined;
    if (!from || local === name) {
      contract(
        `${path}.from`,
        `customerVia.from must name another of this extension's objects, as ${m.id}.<object>`,
      );
      continue;
    }
    if (!from.customer) {
      contract(`${path}.from`, "customerVia.from must name an object that declares a customer");
      continue;
    }
    const pointer = from.fields[v.field];
    if (pointer?.type !== "relation" || pointer.many || pointer.to !== `${m.id}.${name}`) {
      contract(
        `${path}.field`,
        `customerVia.field must name a relation of ${local} to one ${name}`,
      );
    } else if (!from.customer.read.includes(v.field)) {
      contract(
        `${path}.field`,
        `customerVia.field "${v.field}" must be one ${local}'s customer may read (customer.read)`,
      );
    }
  }

  // The extensions this one needs installed first (stage 42): never itself, each once.
  for (const [i, required] of (m.requires ?? []).entries()) {
    if (required === m.id) contract(`requires.${i}`, "An extension does not require itself");
    if ((m.requires ?? []).indexOf(required) !== i) {
      contract(`requires.${i}`, `"${required}" is listed twice`);
    }
  }

  // Restricted fields (ADR 0811): an author's words only a named grant reads.
  checkRestrictedFields(m, contract);
  checkFileFields(m, contract);

  // Fields a customer sets only when they make the record (ADR 0507): each one of its write list.
  for (const [name, object] of Object.entries(m.objects)) {
    for (const fieldName of object.customer?.createOnly ?? []) {
      if (!object.customer?.write.includes(fieldName)) {
        contract(
          `objects.${name}.customer.createOnly`,
          `"${fieldName}" must be one the customer writes (customer.write)`,
        );
      }
    }
  }

  // Records kept to their customer and who looks after them (ADR 2030).
  checkPrivateRecords(m, contract);

  // The family link (ADR 0540): who made a record is a relation to one person the host sets, never
  // one the customer writes.
  for (const [name, object] of Object.entries(m.objects)) {
    const madeBy = object.customer?.guardians?.madeBy;
    if (madeBy === undefined) continue;
    const path = `objects.${name}.customer.guardians.madeBy`;
    const field = object.fields[madeBy];
    if (field?.type !== "relation" || field.to !== "person" || field.many) {
      contract(path, `"${madeBy}" must be a relation of ${name} to one person`);
    } else if (!field.readOnly) {
      contract(path, `"${madeBy}" must be readOnly: the host sets it, nobody edits it`);
    } else if (madeBy === object.customer?.field) {
      contract(path, "madeBy cannot be the customer field");
    } else if (object.customer?.write.includes(madeBy)) {
      contract(path, `"${madeBy}" is set by the host: customer.write may not list it`);
    }
  }

  // A customer's write that needs access to what it points to (stage 42, ADR 0478): relations of
  // the object to one record of another of this extension's objects that declares `access`.
  for (const [name, object] of Object.entries(m.objects)) {
    for (const fieldName of object.customer?.requireAccess ?? []) {
      const path = `objects.${name}.customer.requireAccess`;
      const field = object.fields[fieldName];
      const local = field?.to?.startsWith(`${m.id}.`) ? field.to.slice(m.id.length + 1) : null;
      const target = local ? m.objects[local] : undefined;
      if (field?.type !== "relation" || field.many || !target) {
        contract(
          path,
          `"${fieldName}" must be a relation of ${name} to one of this extension's objects`,
        );
      } else if (!target.access) {
        contract(path, `"${fieldName}" points to ${local}, which declares no access`);
      } else if (!object.customer?.read.includes(fieldName)) {
        contract(path, `"${fieldName}" must be one the customer reads (customer.read)`);
      }
    }
  }

  // Who holds access to a record (ADR 0477): sources of this extension's own records. A kind the
  // host provides is checked by the host, which knows its kinds; the subscription kind's options
  // (stage 32a, ADR 0488) are checked here too, as they name this extension's own plan object.
  for (const [name, object] of Object.entries(m.objects)) {
    const a = object.access;
    if (!a) continue;
    a.sources.forEach((given, i) => {
      const path = `objects.${name}.access.sources.${i}`;
      if ("kind" in given && given.kind === "subscription") {
        const options = (given.options ?? {}) as Record<string, unknown>;
        for (const key of Object.keys(options)) {
          if (key !== "plans" && key !== "covers" && key !== "where") {
            contract(`${path}.options.${key}`, `a subscription source has no option "${key}"`);
          }
        }
        if (options.covers !== "all") {
          contract(`${path}.options.covers`, 'covers must be "all": every live record');
        }
        if (options.where !== undefined && (typeof options.where !== "string" || !options.where)) {
          contract(`${path}.options.where`, "where must name a yes-or-no field of the plan");
        }
        const plans = typeof options.plans === "string" ? options.plans : "";
        // Another extension's plan object (ADR 1280): the host checks it once that one is
        // installed, and it gives nothing until then.
        if (/^[a-z][a-z0-9-]*\.[a-z][a-zA-Z0-9]*$/.test(plans) && !plans.startsWith(`${m.id}.`)) {
          return;
        }
        const planLocal = plans.startsWith(`${m.id}.`) ? plans.slice(m.id.length + 1) : null;
        const plan = planLocal && planLocal !== name ? m.objects[planLocal] : undefined;
        if (!plan) {
          contract(
            `${path}.options.plans`,
            `plans must name another of this extension's objects, as ${m.id}.<object>`,
          );
        } else if (!plan.sellable?.recurring) {
          contract(
            `${path}.options.plans`,
            "plans must name a plan: its sellable declares recurring",
          );
        } else if (
          typeof options.where === "string" &&
          (plan.fields as Record<string, { type?: string }>)[options.where]?.type !== "boolean"
        ) {
          contract(`${path}.options.where`, `where must name a yes-or-no field of ${plans}`);
        }
        return;
      }
      if (!("via" in given)) return;
      const source = given;
      const local = source.via.startsWith(`${m.id}.`) ? source.via.slice(m.id.length + 1) : null;
      const via = local ? m.objects[local] : undefined;
      if (!via || local === name) {
        contract(
          `${path}.via`,
          `via must name another of this extension's objects, as ${m.id}.<object>`,
        );
        return;
      }
      if (!via.customer) {
        contract(`${path}.via`, "via must name an object that declares a customer");
        return;
      }
      const pointer = via.fields[source.field];
      if (pointer?.type !== "relation" || pointer.many || !pointer.to) {
        contract(`${path}.field`, `field must name a relation of ${local} to one record`);
        return;
      }
      if (source.through === undefined) {
        if (pointer.to !== `${m.id}.${name}`) {
          contract(`${path}.field`, `field must be a relation of ${local} to one ${name}`);
        }
      } else {
        const targetLocal = pointer.to.startsWith(`${m.id}.`)
          ? pointer.to.slice(m.id.length + 1)
          : null;
        const target = targetLocal ? m.objects[targetLocal] : undefined;
        const list = target?.fields[source.through];
        const lists =
          (list?.type === "relation" && list.many && list.to === `${m.id}.${name}`) ||
          list?.type === "document";
        if (!target || !lists) {
          contract(
            `${path}.through`,
            `through must name a many relation to ${name}, or a document whose refs name it, on the object field points to`,
          );
        }
      }
      if (via.states) {
        const stateField = via.fields[via.states.field];
        const known = new Set((stateField?.options ?? []).map((o) => o.value));
        // What a refund moves a grant of `via` to: never a state that gives access.
        const voids = new Set(
          Object.values(m.objects).flatMap((o) => {
            const g = o.sellable?.grants;
            return g && (g.object === local || g.object === source.via) ? [g.void] : [];
          }),
        );
        if (!source.states?.length) {
          contract(`${path}.states`, `${local} has states: name the ones that give access`);
        } else {
          for (const st of source.states) {
            if (!known.has(st)) contract(`${path}.states`, `"${st}" is not a state of ${local}`);
            if (voids.has(st)) {
              contract(
                `${path}.states`,
                `"${st}" is where a refund moves ${local}: it gives no access`,
              );
            }
          }
        }
      } else if (source.states !== undefined) {
        contract(`${path}.states`, `${local} has no states`);
      }
      if (source.until !== undefined) {
        const until = via.fields[source.until];
        if (until?.type !== "date" && until?.type !== "datetime") {
          contract(`${path}.until`, `until must name a date or datetime field of ${local}`);
        }
      }
    });
  }

  // A field of one's own object is read with the object's own declarations: readWith is for a
  // field added to another extension's object.
  for (const [name, object] of Object.entries(m.objects)) {
    for (const [fieldName, field] of Object.entries(object.fields)) {
      if (field.readWith) {
        contract(
          `objects.${name}.fields.${fieldName}.readWith`,
          "Only a field added to another extension's object takes readWith: name your own object's fields in its declarations",
        );
      }
    }
  }

  for (const [target, fields] of Object.entries(m.fields)) {
    const path = `fields.${target}`;
    if (!known.has(target)) {
      contract(path, `Unknown object "${target}". Use a core object or <extension>.<object>`);
      continue;
    }
    if (target.startsWith(`${m.id}.`)) {
      contract(path, "Declare fields of your own objects in objects.<name>.fields");
      continue;
    }
    for (const [fieldName, field] of Object.entries(fields)) {
      if (field.default !== undefined || field.defaultSetting !== undefined) {
        contract(`${path}.${fieldName}`, "Only fields of your own objects take a default");
      }
      if (field.numbered) {
        // The host numbers a record as it is made, in its own table (ADR 1870).
        contract(`${path}.${fieldName}`, "Only fields of your own objects can be numbered");
      }
      if (field.type === "slug") {
        // A slug is unique in its object's own table (ADR 0442): an object's address is its own.
        contract(`${path}.${fieldName}`, "Only fields of your own objects can be a slug");
      }
      if (field.readWith && new Set(field.readWith).size !== field.readWith.length) {
        contract(`${path}.${fieldName}.readWith`, "readWith lists a declaration twice");
      }
    }
    const base = options.baseFields?.(target) ?? coreFormulaRefs(target);
    const env = { ...base, ...formulaFields(fields) };
    checkFields(path, target, fields, env);
  }

  for (const [name, tool] of Object.entries(m.tools)) {
    if (!TOOL_NAME_RE.test(name)) {
      contract(`tools.${name}`, `Tool name "${name}" must be camelCase letters and digits`);
    }
    if (tool.inputSchema.type !== "object") {
      contract(`tools.${name}.input`, "A tool's input must be a z.object(...)");
    }
    const open = (tool.audiences ?? []).filter((audience) => audience !== "staff");
    if (tool.audiences && new Set(tool.audiences).size !== tool.audiences.length) {
      contract(`tools.${name}.audiences`, "audiences lists one twice");
    }
    if (tool.humanOnly && open.length) {
      contract(
        `tools.${name}.humanOnly`,
        `A tool only a person on the staff may call cannot be open to ${open.join(" and ")} callers`,
      );
    }
    // Open to every staff account, pack roles too (ADR 0652): a person's own, the host's rule
    // deciding who may do what, so it names no permission a role or a grant would hold.
    if (
      tool.anyStaff &&
      (!tool.humanOnly || open.length || tool.permission || tool.corePermission)
    ) {
      contract(
        `tools.${name}.anyStaff`,
        "A tool every staff account may call is a person's own (humanOnly), for staff only, and names no permission or corePermission",
      );
    }
    // A core permission instead of records:read or records:write (ADR 0652): staff only, and not
    // beside a pack permission (a pack role never holds a core one).
    if (tool.corePermission !== undefined) {
      const ns = EXTENSION_PERMISSION_RE.exec(tool.corePermission)?.[1];
      if (!ns || ns === m.id || open.length || tool.permission) {
        contract(
          `tools.${name}.corePermission`,
          "corePermission names a core permission (<area>:<word>, not this extension's own), for a staff-only tool with no permission",
        );
      }
    }
    if (tool.live && tool.risk !== "read") {
      contract(`tools.${name}.live`, "A live tool is a read (risk read): it names what it read");
    }
    if (tool.personApproves && (open.length || tool.risk === "read")) {
      contract(
        `tools.${name}.personApproves`,
        "A tool a person approves is a staff tool that changes something: not open to customers or the public, and not a read",
      );
    }
    if (open.length && tool.risk !== "read" && tool.risk !== "write") {
      contract(
        `tools.${name}.risk`,
        `A tool open to ${open.join(" and ")} callers must have risk read or write, not ${tool.risk}`,
      );
    }
    if (tool.customerFields) {
      if (!tool.audiences?.includes("customer")) {
        contract(
          `tools.${name}.customerFields`,
          "customerFields is only for a tool open to customer",
        );
      }
      for (const [objectName, fieldNames] of Object.entries(tool.customerFields)) {
        const local = objectName.startsWith(`${m.id}.`) ? objectName.slice(m.id.length + 1) : null;
        const own = local ? m.objects[local] : undefined;
        if (!own) {
          contract(
            `tools.${name}.customerFields.${objectName}`,
            `customerFields names "${objectName}", which is not an object of this extension`,
          );
          continue;
        }
        if (!own.customer) {
          contract(
            `tools.${name}.customerFields.${objectName}`,
            `${objectName} declares no customer, so a customer has no record of it to change`,
          );
          continue;
        }
        for (const fieldName of fieldNames) {
          if (fieldName === "id" || fieldName === own.customer.field) {
            contract(
              `tools.${name}.customerFields.${objectName}`,
              `A tool may never set "${fieldName}": whose record it is, and its id, are the host's`,
            );
          } else if (!own.fields[fieldName]) {
            contract(
              `tools.${name}.customerFields.${objectName}`,
              `"${fieldName}" is not a field of ${objectName}`,
            );
          }
        }
      }
    }
    if (tool.permission !== undefined) {
      const permissions = toolPermissions(tool);
      for (const permission of permissions) {
        const match = EXTENSION_PERMISSION_RE.exec(permission);
        if (!match || match[1] !== m.id) {
          contract(
            `tools.${name}.permission`,
            `A tool's permission is named ${m.id}:<word> (camelCase), not "${permission}"`,
          );
        }
      }
      if (new Set(permissions).size !== permissions.length) {
        contract(`tools.${name}.permission`, "A tool names each permission once");
      }
      // A device's tool names the permission its device role holds (ADR 0781).
      const deviceOnly = tool.audiences?.length === 1 && tool.audiences[0] === "device";
      if (tool.audiences && !tool.audiences.includes("staff") && !deviceOnly) {
        contract(
          `tools.${name}.permission`,
          "A permission is for staff callers; this tool is not open to staff",
        );
      }
    }
    // Input fields the audit log never keeps (ADR 0626): each a field of the tool's input, at any
    // depth (the audit's redaction is deep).
    const inputKeys = schemaKeys(tool.inputSchema);
    for (const field of tool.redact ?? []) {
      if (!inputKeys.has(field)) {
        contract(`tools.${name}.redact`, `"${field}" is not a field of the tool's input`);
      }
    }
    // A tool that takes a restricted field's value by its name, at any depth of its input, keeps it
    // out of the audit (ADR 0811): it lists it in `redact`.
    for (const field of inputKeys) {
      const restrictedField = Object.values(m.objects).some((object) =>
        Object.entries(object.fields).some(([n, f]) => n === field && isRestrictedField(f)),
      );
      if (restrictedField && !(tool.redact ?? []).includes(field)) {
        contract(
          `tools.${name}.redact`,
          `"${field}" is a restricted field's name: list it in redact, so no audit row keeps it`,
        );
      }
    }
    // A read audited on every call (ADR 0756): every write is audited already.
    if (tool.auditReads && tool.risk !== "read") {
      contract(
        `tools.${name}.auditReads`,
        "auditReads is for a read tool: every call of a tool that writes is audited already",
      );
    }
    // A read the host waits on (ADR 1332): a read, its `until` a key of its answer, and an input
    // that takes the caller's `waitSeconds`.
    if (tool.waits) {
      const out = (tool.outputSchema.properties ?? {}) as Record<string, unknown>;
      const inp = (tool.inputSchema.properties ?? {}) as Record<string, unknown>;
      if (tool.risk !== "read") {
        contract(`tools.${name}.waits`, "waits is for a read tool: the host runs it again");
      }
      if (!Object.hasOwn(out, tool.waits.until)) {
        contract(
          `tools.${name}.waits.until`,
          `"${tool.waits.until}" is not a key of the tool's answer`,
        );
      }
      if (!Object.hasOwn(inp, "waitSeconds")) {
        contract(
          `tools.${name}.waits`,
          "A tool the host waits on takes the input key waitSeconds (an optional number), so a caller may shorten the wait",
        );
      }
      if (tool.waits.everySeconds > tool.waits.maxSeconds) {
        contract(`tools.${name}.waits.everySeconds`, "everySeconds is longer than maxSeconds");
      }
    }
    // Answer keys the host never keeps (ADR 0628): each a key of the tool's answer.
    for (const field of tool.redactResult ?? []) {
      const properties = (tool.outputSchema.properties ?? {}) as Record<string, unknown>;
      if (!Object.hasOwn(properties, field)) {
        contract(`tools.${name}.redactResult`, `"${field}" is not a key of the tool's answer`);
      } else if (["id", "count", "records"].includes(field)) {
        // What the audit log keeps of every write (its record id, a count, the records changed).
        contract(
          `tools.${name}.redactResult`,
          `"${field}" is what the audit log keeps of every call: it cannot be redacted`,
        );
      }
    }
    if (tool.recordAction) {
      const action = tool.recordAction;
      if (!known.has(action.object)) {
        contract(`tools.${name}.recordAction.object`, `Unknown object "${action.object}"`);
      }
      const properties = (tool.inputSchema.properties ?? {}) as Record<string, { type?: unknown }>;
      if (properties[action.idInput]?.type !== "string") {
        contract(
          `tools.${name}.recordAction.idInput`,
          `idInput "${action.idInput}" must be a string field of the tool's input`,
        );
      }
      if (action.ask && !properties[action.ask.input]) {
        contract(
          `tools.${name}.recordAction.ask`,
          `"${action.ask.input}" is not a field of the tool's input`,
        );
      }
    }
  }

  // Grantable permissions (ADR 0449): permissions this extension's tools declare, for staff.
  // A permission one of its roles holds is not grantable (ADR 0600): a role's limits (today's
  // records only) bind what the role gives, and a grant of the same name would lift them.
  const roleHeld = new Set(Object.values(m.roles).flatMap((role) => role.permissions));
  (m.grantable ?? []).forEach((permission, i) => {
    const tool = Object.values(m.tools).find((t) => toolPermissions(t).includes(permission));
    if (!tool) {
      contract(
        `grantable.${i}`,
        `"${permission}" is not the permission of any of this extension's tools (tools.<name>.permission)`,
      );
    }
    if (roleHeld.has(permission)) {
      contract(
        `grantable.${i}`,
        `"${permission}" is held by a role of this extension, so it cannot be granted one by one: name a permission of its own on the tools a grant opens`,
      );
    }
  });
  // A tool a role reaches and a grant opens too is the grant's without the role's limits (ADR
  // 0600): only where the tool says so, so a grantable permission added to a role's own tool is
  // refused rather than silently lifting the role's today off it.
  for (const [name, tool] of Object.entries(m.tools)) {
    const permissions = toolPermissions(tool);
    const both =
      permissions.some((p) => roleHeld.has(p)) &&
      permissions.some((p) => (m.grantable ?? []).includes(p));
    if (both && !tool.grantLiftsRoleLimits) {
      contract(
        `tools.${name}.permission`,
        "This tool names a permission a role holds and a grantable one, so a grant would open it without the role's limits: set grantLiftsRoleLimits if that is meant, or give the grant a tool of its own",
      );
    }
    if (tool.grantLiftsRoleLimits && !both) {
      contract(
        `tools.${name}.grantLiftsRoleLimits`,
        "grantLiftsRoleLimits is for a tool naming both a permission a role holds and a grantable one",
      );
    }
  }
  for (const permission of Object.keys(m.grantableLabels ?? {})) {
    if (!(m.grantable ?? []).includes(permission)) {
      contract(`grantableLabels.${permission}`, `"${permission}" is not in grantable`);
    }
  }
  // Restricted permissions (ADR 0625): held by admins and by grant only. Each is a permission of
  // this extension's tools that no role holds; a tool naming one names only restricted ones (or a
  // member would hold it through the other); and such a tool is staff-only (no audiences opening
  // it, which its staff-only callers would not survive anyway).
  const restricted = new Set(m.restricted ?? []);
  (m.restricted ?? []).forEach((permission, i) => {
    if (!Object.values(m.tools).some((t) => toolPermissions(t).includes(permission))) {
      contract(
        `restricted.${i}`,
        `"${permission}" is not the permission of any of this extension's tools (tools.<name>.permission)`,
      );
    }
    if (roleHeld.has(permission)) {
      contract(
        `restricted.${i}`,
        `"${permission}" is held by a role of this extension: a restricted permission is held by admins and by grant only`,
      );
    }
  });
  if (restricted.size !== (m.restricted ?? []).length) {
    contract("restricted", "A restricted permission is named once");
  }
  for (const [name, tool] of Object.entries(m.tools)) {
    const permissions = toolPermissions(tool);
    const some = permissions.filter((p) => restricted.has(p));
    if (some.length && some.length !== permissions.length) {
      contract(
        `tools.${name}.permission`,
        "A tool naming a restricted permission names only restricted ones: any other would open it to everyone holding the tool's own permission",
      );
    }
    if (some.length && (tool.audiences ?? []).some((a) => a !== "staff")) {
      contract(`tools.${name}.audiences`, "A tool with a restricted permission is for staff only");
    }
  }
  // The roster's rules (ADR 0626): who rosters is a restricted permission of this extension, and
  // the numbers the host reads are its number settings.
  if (m.staffing) {
    if (!restricted.has(m.staffing.rosters)) {
      contract(
        "staffing.rosters",
        `"${m.staffing.rosters}" must be one of this extension's restricted permissions: who rosters is held by admins and by grant only`,
      );
    }
    if (m.staffing.pays !== undefined) {
      if (!restricted.has(m.staffing.pays) || !(m.grantable ?? []).includes(m.staffing.pays)) {
        contract(
          "staffing.pays",
          `"${m.staffing.pays}" must be one of this extension's restricted, grantable permissions: pay is held by admins and by grant only`,
        );
      } else if (m.staffing.pays === m.staffing.rosters) {
        contract("staffing.pays", "Pay and rostering are two permissions");
      }
    }
    // The pay period (ADR 0627): a select of weekly, fortnightly and monthly; the date one period
    // starts (text, YYYY-MM-DD); the day of the month (a number). The roster's numbers are numbers.
    const types: Record<string, "boolean" | "number" | "select" | "text"> = {
      recordsTime: "boolean",
      offerCutoffMinutes: "number",
      uncoveredDays: "number",
      payPeriod: "select",
      payPeriodStart: "text",
      payPeriodDay: "number",
      recordedFrom: "text",
      certificateRule: "select",
    };
    // What each select may offer: the pay period, and what a certificate run out does (ADR 2460).
    const CHOICES: Record<string, readonly string[]> = {
      payPeriod: ["weekly", "fortnightly", "monthly"],
      certificateRule: ["warn", "block"],
    };
    const pay = ["payPeriod", "payPeriodStart", "payPeriodDay"];
    const settings = m.staffing.settings ?? {};
    if (pay.some((k) => (settings as Record<string, unknown>)[k] !== undefined)) {
      if (m.staffing.pays === undefined) {
        contract("staffing.settings", "The pay period's settings need staffing.pays");
      }
      for (const k of pay) {
        if ((settings as Record<string, unknown>)[k] === undefined) {
          contract(`staffing.settings.${k}`, "Declare the pay period's three settings together");
        }
      }
    }
    // Where pay counts recorded hours from (ADR 0852) is the pay holder's.
    if (settings.recordedFrom !== undefined && m.staffing.pays === undefined) {
      contract("staffing.settings.recordedFrom", "Paying from recorded hours needs staffing.pays");
    }
    for (const [key, setting] of Object.entries(settings)) {
      if (setting === undefined) continue;
      const declared = Object.hasOwn(m.settings, setting) ? m.settings[setting] : undefined;
      const type = types[key] ?? "number";
      if (declared?.type !== type) {
        contract(
          `staffing.settings.${key}`,
          `"${setting}" must be a ${type} setting of this extension`,
        );
      } else if (declared.personApproves !== true) {
        // The roster's numbers decide when offers close and who is warned, and the pay period what
        // is totalled: a person's to change.
        contract(
          `staffing.settings.${key}`,
          `"${setting}" must be a setting a person approves (personApproves): the roster's numbers are never an AI's to change`,
        );
      } else if (
        type === "select" &&
        (declared.options ?? []).some((o) => !CHOICES[key]?.includes(o.value))
      ) {
        const [last, ...rest] = [...(CHOICES[key] ?? [])].reverse();
        contract(
          `staffing.settings.${key}`,
          `"${setting}" offers only ${rest.reverse().join(", ")} and ${last}`,
        );
      }
    }
  }

  // Roles (ADR 0436): each holds permissions this extension's tools declare and reads objects
  // of its own, and nothing else, so a role can never reach past the extension that declares it.
  const declaredPermissions = new Set(
    Object.values(m.tools).flatMap((tool) => toolPermissions(tool)),
  );
  for (const [name, role] of Object.entries(m.roles)) {
    const path = `roles.${name}`;
    if (!FIELD_NAME_RE.test(name)) contract(path, `Role name "${name}" must be camelCase`);
    if (!role.permissions.length && !role.read.length) {
      contract(path, "A role holds at least one permission or reads at least one object");
    }
    for (const permission of role.permissions) {
      if (!declaredPermissions.has(permission)) {
        contract(
          `${path}.permissions`,
          `"${permission}" is not the permission of any of this extension's tools (tools.<name>.permission)`,
        );
      }
    }
    for (const object of role.read) {
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      if (!local || !m.objects[local]) {
        contract(
          `${path}.read`,
          `"${object}" is not an object of this extension: a role reads ${m.id}.<object> only`,
        );
      }
    }
    // A role limited to today (ADR 0553): each object its own, each path a datetime on it (or
    // one relation away, through another of its objects).
    for (const [object, limit] of Object.entries(role.today ?? {})) {
      const tp = `${path}.today.${object}`;
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      const target = local && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
      if (!target) {
        contract(tp, `"${object}" is not an object of this extension`);
        continue;
      }
      const spec = typeof limit === "string" ? { at: limit } : limit;
      const prefix = (p: string) => (p.includes(".") ? p.split(".")[0] : null);
      const paths: [string | undefined, string][] = [
        [spec.at, "datetime"],
        [spec.until, "datetime"],
        [spec.zone, "timezone"],
      ];
      for (const [p, type] of paths) {
        if (p === undefined) continue;
        const field = p.split(".").length <= 2 ? resolveFieldPath(m, target, p) : undefined;
        if (field?.type !== type || field.many) {
          contract(tp, `"${p}" must be a ${type} field of ${object}, or one relation away`);
        }
        if (prefix(p) !== prefix(spec.at)) {
          contract(tp, `"${p}" must be read through the same relation as "${spec.at}"`);
        }
      }
    }
    // A role limited to the People its holder looks after (ADR 0889): each object its own, each
    // path its relation to person, and a team of this extension's to say who looks after whom.
    const looksAfter = Object.entries(role.looksAfter ?? {});
    if (looksAfter.length && !Object.values(m.objects).some((o) => o.team)) {
      contract(
        `${path}.looksAfter`,
        "No object of this extension declares a team: nothing says whom its holder looks after",
      );
    }
    for (const [object, relation] of looksAfter) {
      const lp = `${path}.looksAfter.${object}`;
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      const target = local && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
      if (!target) {
        contract(lp, `"${object}" is not an object of this extension`);
        continue;
      }
      const field = Object.hasOwn(target.fields, relation) ? target.fields[relation] : undefined;
      if (field?.type !== "relation" || field.to !== "person" || field.many) {
        contract(lp, `"${relation}" must be a relation field (one record) of ${object} to person`);
      }
      if (role.today && Object.hasOwn(role.today, object)) {
        contract(lp, `${object} is limited to today already: one limit an object`);
      }
    }
    // A role reaching records only through a live record naming its holder (ADR 0755).
    checkRoleMine(m, name, role, contract);
    // Objects the role makes or changes itself (ADR 1001): each its own; `where` names select
    // fields and their values; `through` a relation of an object the role's looksAfter limits.
    for (const [object, write] of Object.entries(role.writes ?? {})) {
      const wp = `${path}.writes.${object}`;
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      const target = local && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
      if (!target) {
        contract(wp, `"${object}" is not an object of this extension`);
        continue;
      }
      if (!write.create && !write.change?.any && !write.change?.made && !write.change?.through) {
        contract(
          wp,
          "It neither creates nor changes anything: name create, change.any, change.made or change.through",
        );
      }
      for (const [field, values] of Object.entries(write.where ?? {})) {
        const def = Object.hasOwn(target.fields, field) ? target.fields[field] : undefined;
        const options = def?.type === "select" ? (def.options ?? []).map((o) => o.value) : null;
        if (!options) {
          contract(`${wp}.where.${field}`, `"${field}" must be a select field of ${object}`);
          continue;
        }
        for (const value of values) {
          if (!options.includes(value)) {
            contract(`${wp}.where.${field}`, `"${value}" is not one of ${field}'s values`);
          }
        }
      }
      const through = write.change?.through;
      if (through) {
        const tl = through.object.startsWith(`${m.id}.`)
          ? through.object.slice(m.id.length + 1)
          : null;
        const by = tl && Object.hasOwn(m.objects, tl) ? m.objects[tl] : undefined;
        const field =
          by && Object.hasOwn(by.fields, through.field) ? by.fields[through.field] : undefined;
        if (!by || field?.type !== "relation" || field.to !== object || field.many) {
          contract(
            `${wp}.change.through`,
            `"${through.object}.${through.field}" must be a relation (one record) to ${object}`,
          );
        }
        if (!Object.hasOwn(role.looksAfter ?? {}, through.object)) {
          contract(
            `${wp}.change.through`,
            `${through.object} must be in the role's looksAfter: it says which People its holder looks after`,
          );
        }
      }
    }
  }

  for (const issue of deviceRoleIssues(m)) contract(issue.path, issue.message);
  for (const issue of screenViewIssues(m)) contract(issue.path, issue.message);

  for (const issue of screenIssues(m)) contract(issue.path, issue.message);
  for (const issue of portalIssues(m)) contract(issue.path, issue.message);
  for (const issue of todayItemIssues(m)) contract(issue.path, issue.message);

  checkLayouts(m, contract);
  for (const [name, view] of Object.entries(m.views)) {
    if (!FIELD_NAME_RE.test(name)) contract(`views.${name}`, "View names must be camelCase");
    if (!known.has(view.object))
      contract(`views.${name}.object`, `Unknown object "${view.object}"`);
    if (view.type === "board" && !view.groupBy) {
      contract(`views.${name}.groupBy`, "board views need groupBy");
    }
    if (view.type === "calendar" && !view.dateField) {
      contract(`views.${name}.dateField`, "calendar views need dateField");
    }
  }

  const homes = Object.entries(m.dashboards).filter(([, d]) => d.home);
  for (const [name] of Object.entries(m.dashboards)) {
    if (!FIELD_NAME_RE.test(name))
      contract(`dashboards.${name}`, "Dashboard names must be camelCase");
  }
  if (homes.length > 1) contract("dashboards", "At most one dashboard can be the default Home");

  for (const [kind, entries] of [
    ["recordTabs", m.recordTabs],
    ["recordPanels", m.recordPanels],
  ] as const) {
    for (const [name, entry] of Object.entries(entries)) {
      const path = `${kind}.${name}`;
      if (!FIELD_NAME_RE.test(name)) contract(path, `${kind} names must be camelCase`);
      if (!known.has(entry.on)) contract(`${path}.on`, `Unknown object "${entry.on}"`);
      if (kind === "recordTabs" && entry.tab === undefined) {
        contract(`${path}.tab`, missingTabMessage(entry.on));
      }
      if (!known.has(entry.view.object)) {
        contract(`${path}.view.object`, `Unknown object "${entry.view.object}"`);
        continue;
      }
      // The extension's own objects can be checked here; the host checks the rest.
      const own = entry.view.object.startsWith(`${m.id}.`)
        ? m.objects[entry.view.object.slice(m.id.length + 1)]
        : undefined;
      if (own) {
        const relation = own.fields[entry.view.relation];
        if (!relation) {
          contract(
            `${path}.view.relation`,
            `${entry.view.object} has no field "${entry.view.relation}"`,
          );
        } else if (relation.type !== "relation" || relation.to !== entry.on) {
          contract(
            `${path}.view.relation`,
            `${entry.view.object}.${entry.view.relation} must be a relation to ${entry.on}`,
          );
        } else if (entry.link && (relation.many || relation.readOnly)) {
          contract(
            `${path}.link`,
            `link sets ${entry.view.object}.${entry.view.relation}: it must be a single relation a person may set`,
          );
        }
        for (const key of ["groupBy", "sumField", "dateField", "imageField"] as const) {
          const field = entry.view[key];
          if (field && !own.fields[field]) {
            contract(`${path}.view.${key}`, `${entry.view.object} has no field "${field}"`);
          }
        }
      }
      if (entry.link && entry.view.type !== "table") {
        contract(`${path}.link`, "link is offered on a table view only");
      }
      if (entry.link && !own) {
        contract(`${path}.link`, "link sets a relation of one of this extension's own objects");
      }
      if (entry.view.type === "board" && !entry.view.groupBy) {
        contract(`${path}.view.groupBy`, "board views need groupBy");
      }
      if (entry.view.type === "calendar" && !entry.view.dateField) {
        contract(`${path}.view.dateField`, "calendar views need dateField");
      }
    }
  }

  // Places (ADR 1000). An object that is reached by links only names no place, and the place of
  // an extension's settings needs settings to be about.
  for (const [name, object] of Object.entries(m.objects)) {
    if (object.place && object.navigation === "none") {
      contract(
        `objects.${name}.place`,
        'An object with `navigation: "none"` is in no menu: leave out `navigation` to suggest a place',
      );
    }
  }
  if (m.settingsPlace !== undefined && !Object.keys(m.settings).length) {
    contract(
      "settingsPlace",
      "settingsPlace names the place of this extension's settings: it declares none",
    );
  }

  for (const [name, setting] of Object.entries(m.settings)) {
    const path = `settings.${name}`;
    if (!FIELD_NAME_RE.test(name)) contract(path, "Setting names must be camelCase");
    if (setting.type === "select") {
      if (!setting.options?.length) contract(`${path}.options`, "select settings need options");
      if (
        setting.default !== undefined &&
        !setting.options?.some((o) => o.value === setting.default)
      ) {
        contract(`${path}.default`, "The default must be one of the options");
      }
    } else if (setting.options) {
      contract(`${path}.options`, "Only select settings take options");
    }
    if (setting.says) {
      if (setting.type !== "number" || setting.default === undefined) {
        contract(`${path}.says`, "Only a number setting with a default can be stated in words");
      }
      const twin = Object.entries(m.settings).find(
        ([other, s]) => other < name && s.says?.name === setting.says?.name,
      );
      if (twin) contract(`${path}.says.name`, `"${twin[0]}" is already stated by this name`);
      for (const [i, declared] of (setting.says.fields ?? []).entries()) {
        const [on = "", field = ""] = declared.split(".");
        if (m.objects[on]?.fields[field]?.type !== "number") {
          contract(
            `${path}.says.fields.${i}`,
            `"${declared}" must be a number field of one of this extension's objects`,
          );
        }
      }
    }
    const expected = { text: "string", select: "string", number: "number", boolean: "boolean" };
    if (setting.default !== undefined && typeof setting.default !== expected[setting.type]) {
      contract(`${path}.default`, `The default must be a ${expected[setting.type]}`);
    }
  }

  for (const [name, automation] of Object.entries(m.automations)) {
    checkAutomation(
      { manifest: m, known, objectFields: options.objectFields, contract },
      name,
      automation,
    );
  }

  const perms = m.permissions;
  // What an automation running only with another extension reads and writes of it (ADR 0812) is
  // checked when that extension is installed.
  const later = [...new Set(Object.values(m.automations).flatMap((a) => a.onlyWith ?? []))];
  for (const [key, list] of [
    ["read", perms.read],
    ["write", perms.write],
  ] as const) {
    list.forEach((object, i) => {
      if (!known.has(object) && !laterObject(later, known, object)) {
        contract(`permissions.${key}.${i}`, `Unknown object "${object}"`);
      }
    });
  }
  perms.operations.forEach((operation, i) => {
    if (!OPERATION_RE.test(operation)) {
      contract(`permissions.operations.${i}`, `"${operation}" is not an operation name`);
    } else if (FORBIDDEN_OPERATION_PREFIXES.some((prefix) => operation.startsWith(prefix))) {
      contract(`permissions.operations.${i}`, `Extensions cannot be granted ${operation}`);
    }
  });
  for (const issue of routineMailIssues(m)) contract(issue.path, issue.message);
  for (const issue of journeySignalIssues(m)) contract(issue.path, issue.message);
  for (const issue of measureIssues(m)) contract(issue.path, issue.message);
  for (const issue of messageBlankIssues(m)) contract(issue.path, issue.message);
  if (perms.modules.includes("routine-mail") && !Object.keys(m.routineMail ?? {}).length) {
    contract("permissions.modules", 'The "routine-mail" module sends routine mail it declares');
  }

  const usesOps = perms.read.length > 0 || perms.write.length > 0 || perms.operations.length > 0;
  if (usesOps && !perms.modules.includes("ops")) {
    contract("permissions.modules", 'Object or operation permissions need the "ops" module');
  }

  // A word that depends on the kind of business is a term of the product's glossary (stage 78
  // step 10, ADR 1400): a label may refer to one, and only to one the platform names.
  for (const { path, names } of unknownTermsIn(m)) {
    for (const name of names) {
      contract(
        path,
        `"{term:${name}}" names no term of the glossary (the terms are ${TERM_KEYS.join(", ")}, each also in its plural)`,
      );
    }
  }

  return { manifest: m, issues };
}

export function declaredModules(manifest: ExtensionManifest): HostModuleName[] {
  return manifest.permissions.modules;
}
