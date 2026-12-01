// The ways a list shows an object's records (ADR 1051): a table always; a board only by a field
// its records move through (the state, the stage, or a field declaring `board: true`); a calendar
// only by the date the object declares it is about (`calendar`); a gallery only with an image
// field. Derived strictly from those declarations, never offered because a field happens to be a
// select or a date. The host refuses a saved view of a type its object does not support, and the
// check refuses a pack's.
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";

/** What an object's list may show, from its declarations. */
export interface ObjectLayouts {
  /** Fields a board groups by: the state field, the stage field, fields declaring `board`. */
  board: string[];
  /** The date a calendar lays records out by, and where each ends. */
  calendar: { date: string; end?: string } | null;
  /** Image fields a gallery shows. */
  gallery: string[];
}

/** An object's layouts from its manifest, with fields other packs add to it given by name. */
export function layoutsOf(
  object: ObjectManifest,
  added: Readonly<Record<string, { type: string; board?: boolean }>> = {},
): ObjectLayouts {
  const board: string[] = [];
  if (object.states) board.push(object.states.field);
  if (object.stages) board.push(object.stages.field);
  const fields = { ...object.fields, ...added } as Record<
    string,
    { type: string; board?: boolean }
  >;
  for (const [name, field] of Object.entries(fields)) {
    if (field.board && !board.includes(name)) board.push(name);
  }
  return {
    board,
    calendar: object.calendar
      ? { date: object.calendar.date, ...(object.calendar.end ? { end: object.calendar.end } : {}) }
      : null,
    gallery: Object.entries(fields)
      .filter(([, f]) => f.type === "image")
      .map(([name]) => name),
  };
}

/** Why a list of this type cannot show the object, or null when it can. */
export function layoutProblem(
  layouts: ObjectLayouts,
  view: { type?: string | undefined; groupBy?: string; dateField?: string; imageField?: string },
  label: string,
): string | null {
  switch (view.type ?? "table") {
    case "board":
      if (!layouts.board.length) {
        return `${label} has no state, stage or field declaring \`board\` to group a board by`;
      }
      if (view.groupBy && !layouts.board.includes(view.groupBy)) {
        return `a board of ${label} groups by ${layouts.board.join(" or ")}, not ${view.groupBy}`;
      }
      return null;
    case "calendar":
      if (!layouts.calendar)
        return `${label} declares no \`calendar\` date: it is not shown by date`;
      if (view.dateField && view.dateField !== layouts.calendar.date) {
        return `a calendar of ${label} is laid out by ${layouts.calendar.date}, not ${view.dateField}`;
      }
      return null;
    case "gallery":
      if (!layouts.gallery.length) return `${label} has no image field to show in a gallery`;
      if (view.imageField && !layouts.gallery.includes(view.imageField)) {
        return `a gallery of ${label} shows ${layouts.gallery.join(" or ")}, not ${view.imageField}`;
      }
      return null;
    default:
      return null;
  }
}

/** The layouts of `name` as this extension can see them: its own object, or a core object's added fields. */
function layoutsHere(m: ExtensionManifest, name: string): ObjectLayouts | null {
  if (name.startsWith(`${m.id}.`)) {
    const own = m.objects[name.slice(m.id.length + 1)];
    return own ? layoutsOf(own) : null;
  }
  return null;
}

/** Reports a declared object's `calendar`, a field's `board`, and views of a type their object does not support. */
export function checkLayouts(
  m: ExtensionManifest,
  contract: (path: string, message: string) => void,
): void {
  for (const [name, object] of Object.entries(m.objects)) {
    const at = `objects.${name}`;
    if (object.calendar) {
      for (const key of ["date", "end"] as const) {
        const field = object.calendar[key];
        if (field === undefined) continue;
        const type = object.fields[field]?.type;
        if (type !== "date" && type !== "datetime") {
          contract(
            `${at}.calendar.${key}`,
            `"${field}" must be a date or datetime field of ${name}`,
          );
        }
      }
    }
    for (const [fieldName, field] of Object.entries(object.fields)) {
      if (field.board && !(field.type === "select" || (field.type === "relation" && !field.many))) {
        contract(
          `${at}.fields.${fieldName}.board`,
          "A board groups by a select, or a relation to one record",
        );
      }
    }
  }
  for (const [target, fields] of Object.entries(m.fields ?? {})) {
    for (const [fieldName, field] of Object.entries(fields)) {
      if (field.board && field.type !== "select") {
        contract(`fields.${target}.${fieldName}.board`, "A board groups by a select");
      }
    }
  }
  const check = (path: string, view: Parameters<typeof layoutProblem>[1] & { object: string }) => {
    let layouts = layoutsHere(m, view.object);
    // A core object: the fields this extension adds to it may make a board (a lifecycle stage).
    if (!layouts && !view.object.includes(".")) {
      const added = Object.fromEntries(
        Object.entries(m.fields?.[view.object] ?? {}).map(([k, f]) => [`${m.id}.${k}`, f]),
      );
      if (view.type !== "board" || !Object.values(added).some((f) => f.board)) return;
      layouts = layoutsOf({ fields: {} } as unknown as ObjectManifest, added);
    }
    if (!layouts) return;
    const problem = layoutProblem(layouts, view, view.object);
    if (problem) contract(path, problem);
  };
  for (const [name, view] of Object.entries(m.views)) check(`views.${name}.type`, view);
  for (const [kind, entries] of [
    ["recordTabs", m.recordTabs],
    ["recordPanels", m.recordPanels],
  ] as const) {
    for (const [name, entry] of Object.entries(entries)) {
      check(`${kind}.${name}.view.type`, entry.view);
    }
  }
}
