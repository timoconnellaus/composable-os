// Contract checks for an object's behaviour keys (ADR 0100): indexes, timeline links, the stage
// behaviour and seed records. Called by validateManifest for every declared object.
import { STAGE_TYPES } from "./contract.ts";
import type { FieldTypeName } from "./field-types.ts";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";

const NUMERIC: readonly FieldTypeName[] = ["number", "percent", "currency"];
const SEED_KEY_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;

/** Reports problems with `objects.<name>`'s behaviour keys through `contract`. */
export function checkObjectBehaviour(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const path = `objects.${name}`;
  const fieldOf = (local: string): FieldManifest | undefined =>
    Object.hasOwn(object.fields, local) ? object.fields[local] : undefined;
  const isSingle = (field: FieldManifest | undefined) =>
    field !== undefined && field.type !== "formula" && field.type !== "multiSelect" && !field.many;
  const relationTo = (field: FieldManifest | undefined) =>
    field?.type === "relation" && !field.many ? field.to : undefined;
  const ownObject = (target: string | undefined) =>
    target?.startsWith(`${m.id}.`) ? m.objects[target.slice(m.id.length + 1)] : undefined;

  (object.indexes ?? []).forEach((columns, i) => {
    if (new Set(columns).size !== columns.length) {
      contract(`${path}.indexes.${i}`, "An index lists each field once");
    }
    for (const column of columns) {
      if (column === "createdAt" || column === "updatedAt") continue;
      if (!isSingle(fieldOf(column))) {
        contract(
          `${path}.indexes.${i}`,
          `Index field "${column}" must be a single-valued, non-formula field of ${name}`,
        );
      }
    }
  });

  (object.timelineLinks ?? []).forEach((local, i) => {
    if (!relationTo(fieldOf(local))) {
      contract(`${path}.timelineLinks.${i}`, `"${local}" must be a relation field (one record)`);
    }
  });

  // Live topics (ADR 1030): a relation to one record or a user field, each once.
  const live = object.live ?? [];
  if (new Set(live).size !== live.length) contract(`${path}.live`, "A live field is named once");
  live.forEach((local, i) => {
    const field = fieldOf(local);
    if (!relationTo(field) && !(field?.type === "user" && !field.many)) {
      contract(
        `${path}.live.${i}`,
        `"${local}" must be a relation field (one record) or a user field of ${name}`,
      );
    }
  });

  const stages = object.stages;
  if (stages) {
    const sp = `${path}.stages`;
    // Fields the stage behaviour keeps itself: requiring one either always holds or, for a
    // closed date on an open stage, never can (the behaviour clears it first). A status or closed
    // date that is not read-only is reported as such below, once.
    const kept = new Set(
      [
        ...[stages.status, stages.closedDate].filter((f) => f && fieldOf(f)?.readOnly),
        stages.probability?.field,
        stages.probability?.overridden,
      ].filter((f): f is string => f !== undefined),
    );
    const requirable = (local: string) => {
      const field = fieldOf(local);
      return field !== undefined && field.type !== "formula" && local !== stages.field;
    };
    const keptMessage = (local: string) =>
      `"${local}" is kept by the stage behaviour itself and cannot be required`;
    const stageTarget = relationTo(fieldOf(stages.field));
    const stageObject = ownObject(stageTarget);
    if (!stageObject) {
      contract(
        `${sp}.field`,
        `"${stages.field}" must be a relation field (one record) to another of this extension's objects`,
      );
    } else {
      if (fieldOf(stages.field)?.readOnly) {
        contract(`${sp}.field`, "The stage field cannot be read-only");
      }
      const sf = (local: string): FieldManifest | undefined =>
        Object.hasOwn(stageObject.fields, local) ? stageObject.fields[local] : undefined;
      const type = sf(stages.stage.type);
      const values = type?.options?.map((o) => o.value) ?? [];
      if (type?.type !== "select" || !STAGE_TYPES.every((t) => values.includes(t))) {
        contract(
          `${sp}.stage.type`,
          `"${stages.stage.type}" must be a select field of ${stageTarget} with options open, won and lost`,
        );
      }
      const order = sf(stages.stage.order);
      if (!order || !NUMERIC.includes(order.type)) {
        contract(
          `${sp}.stage.order`,
          `"${stages.stage.order}" must be a number field of ${stageTarget}`,
        );
      }
      if (stages.stage.requiredFields !== undefined) {
        const required = sf(stages.stage.requiredFields);
        if (required?.type !== "multiSelect") {
          contract(
            `${sp}.stage.requiredFields`,
            `"${stages.stage.requiredFields}" must be a multiSelect field of ${stageTarget}`,
          );
        } else {
          // A read-only field may be required (ADR 0750): a fact the host sets, such as the
          // time a quote was accepted, which then gates the stage for every actor.
          for (const option of required.options ?? []) {
            if (!requirable(option.value)) {
              contract(
                `${sp}.stage.requiredFields`,
                `Option "${option.value}" must name a field of ${name} other than a formula or the stage field`,
              );
            } else if (kept.has(option.value)) {
              contract(`${sp}.stage.requiredFields`, `Option ${keptMessage(option.value)}`);
            }
          }
        }
      }
      if (stages.stage.probability !== undefined) {
        const probability = sf(stages.stage.probability);
        if (!probability || !NUMERIC.includes(probability.type)) {
          contract(
            `${sp}.stage.probability`,
            `"${stages.stage.probability}" must be a number or percent field of ${stageTarget}`,
          );
        }
      }
      const stageGroup = stages.stage.group ? relationTo(sf(stages.stage.group)) : undefined;
      if (stages.stage.group !== undefined && !stageGroup) {
        contract(
          `${sp}.stage.group`,
          `"${stages.stage.group}" must be a relation field (one record) of ${stageTarget}`,
        );
      }
      if ((stages.group === undefined) !== (stages.stage.group === undefined)) {
        contract(`${sp}.group`, "Declare both group and stage.group, or neither");
      } else if (stages.group !== undefined && relationTo(fieldOf(stages.group)) !== stageGroup) {
        contract(
          `${sp}.group`,
          `"${stages.group}" must be a relation field to the same object as ${stageTarget}.${stages.stage.group}`,
        );
      }
    }
    if (stages.probability) {
      const field = fieldOf(stages.probability.field);
      if (!field || !NUMERIC.includes(field.type) || field.readOnly) {
        contract(
          `${sp}.probability.field`,
          `"${stages.probability.field}" must be a writable number or percent field`,
        );
      }
      const flag = fieldOf(stages.probability.overridden);
      if (flag?.type !== "boolean" || flag.readOnly) {
        contract(
          `${sp}.probability.overridden`,
          `"${stages.probability.overridden}" must be a writable boolean field`,
        );
      }
      if (!stages.stage.probability) {
        contract(`${sp}.stage.probability`, "probability needs the stage's default probability");
      }
    }
    if (stages.closedDate !== undefined) {
      const field = fieldOf(stages.closedDate);
      if ((field?.type !== "date" && field?.type !== "datetime") || !field.readOnly) {
        contract(
          `${sp}.closedDate`,
          `"${stages.closedDate}" must be a read-only date or datetime field`,
        );
      }
    }
    if (stages.status !== undefined) {
      const field = fieldOf(stages.status);
      const values = field?.options?.map((o) => o.value) ?? [];
      if (
        field?.type !== "select" ||
        !field.readOnly ||
        !STAGE_TYPES.every((t) => values.includes(t))
      ) {
        contract(
          `${sp}.status`,
          `"${stages.status}" must be a read-only select field with options open, won and lost`,
        );
      }
    }
    if (stages.defaultGroupSetting !== undefined) {
      const setting = m.settings?.[stages.defaultGroupSetting];
      if (!stages.group) {
        contract(`${sp}.defaultGroupSetting`, "defaultGroupSetting needs a group");
      } else if (setting?.type !== "text" && setting?.type !== "select") {
        contract(
          `${sp}.defaultGroupSetting`,
          `"${stages.defaultGroupSetting}" must be a text or select setting of this extension`,
        );
      }
    }
    for (const [type, list] of Object.entries(stages.requiredByType ?? {})) {
      for (const local of list ?? []) {
        if (!requirable(local)) {
          contract(
            `${sp}.requiredByType.${type}`,
            `"${local}" must be a field of ${name} other than a formula or the stage field`,
          );
        } else if (kept.has(local)) {
          contract(`${sp}.requiredByType.${type}`, keptMessage(local));
        }
      }
    }
  }

  for (const [key, values] of Object.entries(object.seed ?? {})) {
    const kp = `${path}.seed.${key}`;
    if (!SEED_KEY_RE.test(key)) contract(kp, "Seed keys must be camelCase");
    for (const [local, value] of Object.entries(values)) {
      const field = fieldOf(local);
      if (!field || field.type === "formula" || field.readOnly) {
        contract(`${kp}.${local}`, `"${local}" is not a writable field of ${name}`);
        continue;
      }
      if (value && typeof value === "object" && !Array.isArray(value)) {
        const ref = (value as { seed?: unknown }).seed;
        const target = ownObject(field.type === "relation" ? field.to : undefined);
        if (typeof ref !== "string" || !target?.seed || !Object.hasOwn(target.seed, ref)) {
          contract(
            `${kp}.${local}`,
            "A seed reference ({ seed: key }) must name a seed record of the relation's target",
          );
        }
      }
    }
    for (const [local, field] of Object.entries(object.fields)) {
      if (field.required && !(local in values)) {
        contract(kp, `Seed record "${key}" needs required field "${local}"`);
      }
    }
  }
}
