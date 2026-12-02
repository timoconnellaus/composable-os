// What an object is (ADR 1080, U28 to U31, spec 86 Part A): its role decides its screens. `sold`
// is made in the sell editor and shown in a catalogue; `scheduled` happens at a time and is drawn
// on a week calendar with its roll; `work` is a queue that opens on what waits; `library` has
// search, filters and archive; `setup` is a plain table in its slice's settings; a `log` has no
// tab and no New button and shows on its parent and on the person. A thing a person holds (a
// membership, a pass) is marked `heldBy`: it lives on the person, with a queue for the ones in
// trouble. The checks here hold each object to what its role needs, and an object's `act` (spec
// 86 Part F) to the tools and moves it names.

import { STAGE_TYPES } from "./contract.ts";
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";

/**
 * The six things an object can be (ADR 1080 decision 1; `scheduled` added by its amendment of
 * 2026-12-02: a class, an appointment, a shift, an event on its day).
 */
export const OBJECT_ROLES = ["sold", "scheduled", "work", "library", "setup", "log"] as const;
export type ObjectRole = (typeof OBJECT_ROLES)[number];

/**
 * An object's role. An extension installed before roles has none: the host draws its objects as
 * set-up lists until it is updated (spec 86 Part A). Read a role through this, never directly.
 */
export function objectRole(object: { role?: ObjectRole | undefined }): ObjectRole {
  return object.role ?? "setup";
}

/**
 * `sold` objects (`<pack>.<object>`) whose stage-84 sell editor is not built yet (spec 86 Part A).
 * The admin keeps today's screens for them until it is. This list only shrinks: each stage-84
 * editor step takes its objects off. A child edited inside its parent's editor (`partOf`: an
 * item's variants, an event's ticket types) follows its parent and is not listed.
 */
export const SOLD_WAITING_FOR_EDITOR: readonly string[] = [
  "courses.bundle",
  "courses.course",
  "courses.plan",
  "memberships.passtype",
  "memberships.plan",
  "shop.item",
  "ticketing.event",
];

/**
 * What a `work` object's queue opens on (spec 86 Part G). A held object (`heldBy`) declares one
 * for the ones in trouble (a membership whose payment failed).
 */
export interface QueueSpec {
  /**
   * The states that wait for someone, none of them final. For an object with stages instead of
   * states (a deal), stage types (`open`) or the seed keys of its stages. For an object with
   * neither, the options of `field`.
   */
  waiting: readonly string[];
  /**
   * The select field `waiting` names options of, for an object with neither states nor stages
   * (a lead's `status`). Left out, the state field (or the stage).
   */
  field?: string;
  /** How the waiting records are ordered: oldest first (`createdAt`, ascending) by default. */
  order?: { field: string; direction?: "asc" | "desc" };
}

/**
 * Field values an action shows for (spec 86 Part F): every field named must match; an array is
 * any of its values. `{ kind: "post", state: "packed" }`.
 */
export type ActWhen = Readonly<Record<string, string | readonly string[]>>;

/**
 * One action at a depth: a tool of this pack (its input naming the record is `record`, by default
 * the input named after the object, `<object>Id`) or a state move (`move` names the state it moves to, or a request
 * name of `states.requests`). A move's finality and undo come from `states.moves` (final; the
 * reverse move if there is one); a tool's are declared.
 */
export type ActAction =
  | {
      tool: string;
      record?: string;
      label?: string;
      when?: ActWhen;
      /**
       * Inputs the tool is always given for this action (`{ action: "acknowledge" }`), so one
       * tool backs several buttons. Never the record's own input, nor one the sheet asks.
       */
      with?: Readonly<Record<string, string | number | boolean>>;
      /** It cannot be undone: held five seconds with "Undo", then made (U20). */
      final?: boolean;
      /** What undoes it: another tool of this pack, or a move. */
      undo?: { tool: string; record?: string } | { move: string };
    }
  | { move: string; label?: string; when?: ActWhen };

/** The one action a sheet holds, with what it asks. */
export type ActSheet = ActAction & {
  /** Fields of the object the sheet asks, in order. */
  fields: readonly string[];
  /** A field's tool input when its name differs (`{ courier: "carrier" }`), as `byHand.tool.input`. */
  input?: Readonly<Record<string, string>>;
};

/** The depths an object is handled at (ADR 1080 decision 3, U30). */
export interface ActSpec {
  /** One-tap actions on its row, each with undo. */
  inPlace?: readonly ActAction[];
  /** The action a sheet holds, and the fields it asks. */
  sheet?: ActSheet;
  /** The sections the expanded sheet shows, by tab key. */
  expanded?: { tabs: readonly string[] };
}

type Report = (path: string, message: string) => void;

/** The relation fields (one record each) of `object`, by name, with their targets. */
function oneRelations(object: ObjectManifest): Map<string, string> {
  const relations = new Map<string, string>();
  for (const [name, field] of Object.entries(object.fields)) {
    if (field.type === "relation" && field.to && !field.many) relations.set(name, field.to);
  }
  return relations;
}

/** The objects of `m` that are `partOf` `name` (its children). */
function childrenOf(m: ExtensionManifest, name: string): string[] {
  const target = `${m.id}.${name}`;
  return Object.entries(m.objects)
    .filter(([, child]) => child.partOf && child.fields[child.partOf]?.to === target)
    .map(([child]) => child);
}

/** Whether a record tab, panel or record screen of `m` shows `name`'s records on a page. */
function shownOnAPage(m: ExtensionManifest, name: string, object: ObjectManifest): boolean {
  const ref = `${m.id}.${name}`;
  const parents = new Set(["person", ...oneRelations(object).values()]);
  return [...Object.values(m.recordTabs), ...Object.values(m.recordPanels)].some(
    (entry) => entry.view.object === ref && parents.has(entry.on),
  );
}

/** Whether a record tab or panel of `m` shows `name`'s records on `on`'s page. */
function shownOn(m: ExtensionManifest, name: string, on: string): boolean {
  const ref = `${m.id}.${name}`;
  return [...Object.values(m.recordTabs), ...Object.values(m.recordPanels)].some(
    (entry) => entry.view.object === ref && entry.on === on,
  );
}

/**
 * Logs that no record tab, panel or record screen shows on their parent or the person yet: an
 * allow-list that only shrinks (spec 86 Part A). Empty: every shipped pack's logs show on a page.
 */
export const LOGS_NOT_YET_SHOWN: readonly string[] = [];

/** The values a queue's `waiting` may name for `object`, and those it may not (final or closed). */
function queueValues(
  m: ExtensionManifest,
  object: ObjectManifest,
): { field: string; allowed: Set<string>; closed: Set<string> } | null {
  const queueField = object.queue?.field;
  if (object.states && (!queueField || queueField === object.states.field)) {
    const field = object.states.field;
    const options = object.fields[field]?.options ?? [];
    const closed = new Set(object.states.moves.filter((m) => m.final).map((m) => m.to));
    return { field, allowed: new Set(options.map((o) => o.value)), closed };
  }
  if (object.stages && (!queueField || queueField === object.stages.field)) {
    // A stage is a record, so a queue names stage types (`open`) or the seed keys of its stages
    // (deviation from spec 86 Part A, which names states only: a deal has stages, not states).
    const field = object.stages.field;
    const allowed = new Set<string>(STAGE_TYPES);
    const closed = new Set<string>(["won", "lost"]);
    const to = object.fields[field]?.to;
    const stage = to?.startsWith(`${m.id}.`) ? m.objects[to.slice(m.id.length + 1)] : undefined;
    for (const [key, values] of Object.entries(stage?.seed ?? {})) {
      allowed.add(key);
      const type = values[object.stages.stage.type];
      if (type === "won" || type === "lost") closed.add(key);
    }
    return { field, allowed, closed };
  }
  if (queueField) {
    const spec = object.fields[queueField];
    if (spec?.type !== "select") return null;
    return {
      field: queueField,
      allowed: new Set((spec.options ?? []).map((o) => o.value)),
      closed: new Set(),
    };
  }
  return null;
}

const ORDER_FIELDS = new Set(["createdAt", "updatedAt"]);

/** Reports what `objects.<name>` lacks for its role (spec 86 Part A), through `contract`. */
export function checkObjectRole(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: Report,
  warn: Report,
): void {
  const at = `objects.${name}`;
  const role = object.role;
  if (!role) {
    contract(
      `${at}.role`,
      `${name} declares no role: say what it is (${OBJECT_ROLES.join(", ")}) — ADR 1080, U28`,
    );
  }
  if (object.navigation === "settings") {
    warn(
      `${at}.navigation`,
      `${name}: \`navigation: "settings"\` is retired: a set-up object's place in settings follows from \`role: "setup"\` (ADR 1080). It is refused after this release`,
    );
  }

  // partOf: a child edited only inside its parent.
  if (object.partOf !== undefined) {
    const field = object.fields[object.partOf];
    const to = field?.type === "relation" && !field.many ? field.to : undefined;
    const parent = to?.startsWith(`${m.id}.`) ? to.slice(m.id.length + 1) : undefined;
    if (!field || !parent || !m.objects[parent] || parent === name) {
      contract(
        `${at}.partOf`,
        `${name}.partOf names "${object.partOf}": it must be a relation (one record) of ${name} to another object of this extension`,
      );
    } else if (!field.required && !field.readOnly) {
      // Read-only counts: only the host and the pack's tools set it, so a person never leaves it
      // empty (a discount's codes are made by its tool).
      contract(
        `${at}.partOf`,
        `${name}.partOf names "${object.partOf}": a child always has its parent, so the relation is required (or read-only, set by the pack's tools)`,
      );
    }
    if (object.place) {
      contract(
        `${at}.place`,
        `${name} is part of its parent (partOf): it is edited only inside it, so it suggests no place`,
      );
    }
    if (object.navigation === "settings") {
      contract(
        `${at}.navigation`,
        `${name} is part of its parent (partOf): it has no settings list of its own`,
      );
    }
  }

  // byHand.on: the relation the form is opened from.
  const form = object.byHand;
  if (form?.on !== undefined) {
    if (!oneRelations(object).has(form.on)) {
      contract(
        `${at}.byHand.on`,
        `${name}.byHand.on names "${form.on}": it must be a relation (one record) of ${name}, the record the form is opened on`,
      );
    }
    if (form.fields.includes(form.on)) {
      contract(
        `${at}.byHand.on`,
        `${name}.byHand.on is "${form.on}": the form fills it from where it is opened, so it never asks it`,
      );
    }
  }

  // The queue: what a work object opens on.
  if (object.queue) {
    const values = queueValues(m, object);
    if (values) {
      object.queue.waiting.forEach((value, i) => {
        if (!values.allowed.has(value)) {
          contract(
            `${at}.queue.waiting.${i}`,
            `${name}'s queue waits on "${value}", which is not a state of its ${values.field}`,
          );
        } else if (values.closed.has(value)) {
          contract(
            `${at}.queue.waiting.${i}`,
            `${name}'s queue waits on "${value}", which is final: nothing waits there`,
          );
        }
      });
    } else if (object.queue.field) {
      contract(
        `${at}.queue.field`,
        `${name}'s queue names "${object.queue.field}": it must be a select field of ${name}`,
      );
    }
    const order = object.queue.order?.field;
    if (order && !object.fields[order] && !ORDER_FIELDS.has(order)) {
      contract(`${at}.queue.order.field`, `"${order}" is not a field of ${name}`);
    }
  }

  switch (role) {
    case "sold": {
      if (!object.sellable && !childrenOf(m, name).some((c) => m.objects[c]?.sellable)) {
        contract(
          `${at}.role`,
          `${name} is sold: it (or a child that is partOf it) declares sellable — what is bought`,
        );
      }
      // Its editor (stage 84) is checked once the contract can declare one; until then every
      // sold object waits for it (SOLD_WAITING_FOR_EDITOR).
      break;
    }
    case "scheduled": {
      // It happens at a time, so it is drawn by week: the calendar says which field the time is.
      if (!object.calendar) {
        contract(
          `${at}.calendar`,
          `${name} is scheduled: it happens at a time, so it declares calendar, the field its time is in`,
        );
      }
      if (object.queue) {
        contract(
          `${at}.queue`,
          `${name} is scheduled: it is drawn on a week calendar with its roll, not worked as a queue`,
        );
      }
      break;
    }
    case "work": {
      if (!object.states && !object.stages && !object.queue?.field) {
        contract(
          `${at}.role`,
          `${name} is work: it declares states (or stages) that say what is waiting and what is done`,
        );
      }
      if (!object.queue) {
        contract(
          `${at}.queue`,
          `${name} is work: it declares a queue, the states that wait for someone`,
        );
      }
      break;
    }
    case "library": {
      if (!object.titleField) {
        contract(
          `${at}.titleField`,
          `${name} is a library: it is searched and listed by its title, so it declares a titleField`,
        );
      }
      break;
    }
    case "setup": {
      // A set-up object's `place` is the place its list sits under in its slice's settings (ADR
      // 1080 decision 6): it has no place in the menu to refuse. It is not worked as a queue.
      if (object.queue) {
        contract(`${at}.queue`, `${name} is set-up: it is a plain table in settings, not a queue`);
      }
      break;
    }
    case "log": {
      if (object.place) {
        contract(
          `${at}.place`,
          `${name} is a log: it shows on its parent and on the person, never as a tab of its own (U31)`,
        );
      }
      if (object.navigation === "settings") {
        contract(
          `${at}.navigation`,
          `${name} is a log: it shows on its parent and on the person, never as a settings list`,
        );
      }
      if (!shownOnAPage(m, name, object) && !LOGS_NOT_YET_SHOWN.includes(`${m.id}.${name}`)) {
        contract(
          `${at}.role`,
          `${name} is a log: a record tab or panel shows it on its parent or on the person`,
        );
      }
      if (form && form.on === undefined) {
        contract(
          `${at}.byHand.on`,
          `${name} is a log: it is made by hand only from where it shows, so its form names the relation it is opened from (byHand.on)`,
        );
      }
      break;
    }
  }

  // heldBy: a thing a person holds lives on the person (ADR 1080, amended 2026-12-02).
  if (object.heldBy !== undefined) {
    const field = object.fields[object.heldBy];
    const toPerson = field?.type === "relation" && !field.many && field.to === "person";
    if (!toPerson) {
      contract(
        `${at}.heldBy`,
        `${name}.heldBy names "${object.heldBy}": it must be a relation (one record) of ${name} to person, the person who holds it`,
      );
    }
    if (role !== undefined && role !== "log") {
      contract(
        `${at}.heldBy`,
        `${name} is held by a person: it has no screen of its own, so its role is log (it is ${role})`,
      );
    }
    if (toPerson && !shownOn(m, name, "person")) {
      contract(
        `${at}.heldBy`,
        `${name} is held by a person: a record tab or panel shows it on the person`,
      );
    }
  } else if (object.queue && role === "log") {
    contract(
      `${at}.queue`,
      `${name} is a log: nothing waits in it. Only a work object, or a thing a person holds (heldBy), declares a queue`,
    );
  }

  if (archivable(object) && object.fields[ARCHIVED_FIELD]) {
    contract(
      `${at}.fields.${ARCHIVED_FIELD}`,
      `${name} is ${role}: the host keeps its "${ARCHIVED_FIELD}" (record.archive), so it declares no field of that name`,
    );
  }

  if (object.act) checkObjectAct(m, name, object, contract);
}

/** The input names of tool `name` of `m`, or null when it has no such tool. */
function toolInputs(m: ExtensionManifest, tool: string): Set<string> | null {
  const declared = m.tools[tool];
  if (!declared) return null;
  const schema = declared.inputSchema as { properties?: Record<string, unknown> };
  return new Set(Object.keys(schema.properties ?? {}));
}

/** The states a staff caller may move a record to, and the request names (`states.requests`). */
function moveTargets(object: ObjectManifest): Set<string> {
  const targets = new Set<string>();
  for (const move of object.states?.moves ?? []) {
    if (move.by.includes("staff") || move.tools?.length) targets.add(move.to);
  }
  for (const name of Object.keys(object.states?.requests ?? {})) targets.add(name);
  return targets;
}

/** Reports problems with `objects.<name>.act` (spec 86 Part F) through `contract`. */
function checkObjectAct(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: Report,
): void {
  const act = object.act;
  if (!act) return;
  const at = `objects.${name}.act`;
  const targets = moveTargets(object);

  const checkTool = (path: string, tool: string, record: string | undefined) => {
    const inputs = toolInputs(m, tool);
    if (!inputs) {
      contract(`${path}.tool`, `"${tool}" is not one of this extension's tools`);
      return null;
    }
    if (record !== undefined) {
      if (!inputs.has(record)) contract(`${path}.record`, `"${record}" is not an input of ${tool}`);
    } else if (!inputs.has(`${name}Id`)) {
      // Left out, the record goes in the input named after the object (`shipmentId`): what the
      // admin sends. Any other name is said.
      contract(
        `${path}.record`,
        `${tool} has no "${name}Id" input: name the input that takes ${name}'s id (record)`,
      );
    }
    return inputs;
  };
  const checkMove = (path: string, move: string) => {
    if (!object.states) {
      contract(`${path}.move`, `${name} has no states: it has no move "${move}"`);
    } else if (!targets.has(move)) {
      contract(`${path}.move`, `"${move}" is not a state of ${name} a person moves a record to`);
    }
  };
  const checkWhen = (path: string, when: ActWhen | undefined) => {
    for (const [field, value] of Object.entries(when ?? {})) {
      const spec = object.fields[field];
      if (!spec) {
        contract(`${path}.when.${field}`, `"${field}" is not a field of ${name}`);
        continue;
      }
      if (spec.type === "select" && spec.options) {
        const options = new Set(spec.options.map((o) => o.value));
        for (const v of typeof value === "string" ? [value] : value) {
          if (!options.has(v)) {
            contract(`${path}.when.${field}`, `"${v}" is not one of ${field}'s options`);
          }
        }
      }
    }
  };
  const checkAction = (path: string, action: ActAction) => {
    let inputs: Set<string> | null = null;
    if ("tool" in action) {
      inputs = checkTool(path, action.tool, action.record);
      for (const input of Object.keys(action.with ?? {})) {
        if (inputs && !inputs.has(input)) {
          contract(`${path}.with.${input}`, `"${input}" is not an input of ${action.tool}`);
        }
      }
      if (action.undo) {
        if ("tool" in action.undo) checkTool(`${path}.undo`, action.undo.tool, action.undo.record);
        else checkMove(`${path}.undo`, action.undo.move);
      }
    } else {
      checkMove(path, action.move);
    }
    checkWhen(path, action.when);
    return inputs;
  };

  act.inPlace?.forEach((action, i) => {
    checkAction(`${at}.inPlace.${i}`, action);
  });
  const sheet = act.sheet;
  if (sheet) {
    const path = `${at}.sheet`;
    const inputs = checkAction(path, sheet);
    sheet.fields.forEach((field, i) => {
      if (!object.fields[field]) {
        contract(`${path}.fields.${i}`, `"${field}" is not a field of ${name}`);
        return;
      }
      const input = sheet.input?.[field] ?? field;
      if ("tool" in sheet && sheet.with && input in sheet.with) {
        contract(
          `${path}.fields.${i}`,
          `"${input}" is given by with: the sheet cannot also ask it`,
        );
      }
      if (inputs && "tool" in sheet && !inputs.has(input)) {
        contract(
          `${path}.fields.${i}`,
          `${sheet.tool} does not take "${input}": map "${field}" to one of its inputs (input)`,
        );
      }
    });
    for (const field of Object.keys(sheet.input ?? {})) {
      if (!sheet.fields.includes(field)) {
        contract(`${path}.input.${field}`, `"${field}" is not a field the sheet asks`);
      }
    }
  }
}

/**
 * The host-kept field that archives a record (spec 86 Part G): a record something uses is
 * archived rather than put in the Trash. Archived, it is hidden from pickers and from customers
 * and the public, and kept wherever it was used (an item on its orders). The reconciler adds it to
 * every `library` and `sold` object's table (no core migration); only `record.archive` and
 * `record.unarchive` set it.
 */
export const ARCHIVED_FIELD = "archivedAt";

/** Whether `object`'s records can be archived: a library's and a sold object's. */
export function archivable(object: { role?: ObjectRole | undefined }): boolean {
  const role = objectRole(object);
  return role === "library" || role === "sold";
}

/** The archived field as the reconciler adds it. */
export const ARCHIVED_FIELD_MANIFEST = {
  type: "datetime",
  label: "Archived",
  readOnly: true,
  description:
    "When it was archived: kept where it was used, hidden from pickers, customers and the " +
    "public. Set by record.archive, cleared by record.unarchive.",
} as const;

/** `m` with the fields the host keeps on its objects (`archivedAt`), as the reconciler plans it. */
export function withHostKeptFields(m: ExtensionManifest): ExtensionManifest {
  let changed = false;
  const objects = Object.fromEntries(
    Object.entries(m.objects).map(([name, object]) => {
      if (!archivable(object) || object.fields[ARCHIVED_FIELD]) return [name, object];
      changed = true;
      return [
        name,
        {
          ...object,
          fields: { ...object.fields, [ARCHIVED_FIELD]: { ...ARCHIVED_FIELD_MANIFEST } },
        },
      ];
    }),
  );
  return changed ? { ...m, objects } : m;
}
