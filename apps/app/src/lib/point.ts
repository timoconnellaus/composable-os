// Pointing at something in Build's preview (stage 87 step 6, ADR 1090 decision 12 and item 29,
// Part I): the app's pages mark what can be pointed at with the names they already know (the place
// and tab, a list's object and view, a record's object and id, a field, a record tab or panel, a
// pack block, a dashboard and its widgets), never coordinates or a picture. The preview frame's bridge outlines the marked parts
// while pointing is on, and a click sends the names of the part and of the parts around it to
// Build, which shows them as a chip in the message box and sends them with the next message, in
// the turn's tail as the Assistant's page context is (ADR 0340 item 7).
//
// One shape for all three: the page marks with `pointAt`, the bridge reads with `pointedAt`, and
// Build and the builder's HTTP route check what arrives with `pointedSchema` (a message from the
// frame is data, never trusted for its shape).
import { z } from "zod";

/** What a marked part is. */
export const POINT_KINDS = [
  "page",
  "place",
  "tab",
  "list",
  "column",
  "record",
  "field",
  "record-tab",
  "panel",
  "block",
  "dashboard",
  "widget",
] as const;
export type PointKind = (typeof POINT_KINDS)[number];

const name = z.string().trim().min(1).max(200);

/** The names one marked part carries: its kind, the words it is shown by, and its ids. */
export const pointNamesSchema = z
  .object({
    kind: z.enum(POINT_KINDS),
    /** The words the person sees it by ("Projects board", "column Active"). */
    label: z.string().trim().min(1).max(120).optional(),
    place: name.optional(),
    tab: name.optional(),
    view: name.optional(),
    object: name.optional(),
    record: name.optional(),
    field: name.optional(),
    column: name.optional(),
    panel: name.optional(),
    block: name.optional(),
    dashboard: name.optional(),
    widget: name.optional(),
    path: name.optional(),
  })
  .strict();
export type PointNames = z.infer<typeof pointNamesSchema>;

/** One thing pointed at: the chip's words, and the names of it and the parts it sits in. */
export const pointedSchema = z
  .object({
    label: z.string().trim().min(1).max(160),
    /** Outermost first: the page, then the list, then the column. */
    names: z.array(pointNamesSchema).min(1).max(8),
  })
  .strict();
export type Pointed = z.infer<typeof pointedSchema>;

/** At most this many chips go with one message. */
export const MAX_POINTED = 5;

/** The attribute a pointable part carries. */
export const POINT_ATTRIBUTE = "data-point";

/**
 * Marks an element as something that can be pointed at: spread it on the element. A mark always
 * says the words the part is known by (a row its record's title, a field its label): the text a
 * part shows runs its avatar, cells and empty dashes together ("SCSample Customer———").
 */
export function pointAt(names: PointNames & { label: string }): { "data-point": string } {
  const kept = Object.fromEntries(
    Object.entries(names).filter(([, value]) => typeof value === "string" && value !== ""),
  );
  return { [POINT_ATTRIBUTE]: JSON.stringify(kept) } as { "data-point": string };
}

/** An element's own names, or null when its mark is missing or not ours. */
function namesOf(element: Element): PointNames | null {
  const raw = element.getAttribute(POINT_ATTRIBUTE);
  if (!raw) return null;
  try {
    const parsed = pointNamesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * The words a part is shown by: its label. A mark without one (not one of ours: `pointAt` always
 * gives one) is called by its kind, never by its text run together.
 */
function wordsOf(names: PointNames): string {
  return names.label ?? names.kind;
}

/**
 * What a click on `target` points at: the nearest marked part and the marked parts it sits in.
 * The chip's words are the nearest part's, after the part it sits in ("Projects board · column
 * Active"); a page alone is its own words.
 */
export function pointedAt(target: Element): Pointed | null {
  const chain: { names: PointNames }[] = [];
  let at: Element | null = target.closest(`[${POINT_ATTRIBUTE}]`);
  while (at && chain.length < 8) {
    const names = namesOf(at);
    if (names) chain.push({ names });
    at = at.parentElement?.closest(`[${POINT_ATTRIBUTE}]`) ?? null;
  }
  const [inner, outer] = chain;
  if (!inner) return null;
  const words = [outer && outer.names.kind !== "page" ? wordsOf(outer.names) : null]
    .concat(wordsOf(inner.names))
    .filter((w): w is string => Boolean(w));
  return {
    label: words.join(" · ").slice(0, 160),
    names: chain.map((c) => ({ ...c.names, label: wordsOf(c.names).slice(0, 120) })).reverse(),
  };
}

const KEYS = [
  "place",
  "tab",
  "view",
  "object",
  "record",
  "field",
  "column",
  "panel",
  "block",
  "dashboard",
  "widget",
  "path",
] as const;

/**
 * The lines the turn's tail carries for what the person pointed at, for the model: each thing's
 * words, then every name of it and the parts it sits in. The tail is data the app wrote; the
 * builder's instructions say "this" means what was pointed at.
 */
export function pointedContext(pointed: readonly Pointed[]): string {
  if (!pointed.length) return "";
  const lines = pointed.map((p, i) => {
    const names: string[] = [];
    for (const part of p.names) {
      const ids = KEYS.flatMap((key) => (part[key] ? [`${key} ${part[key]}`] : []));
      names.push(`${part.kind} "${part.label ?? ""}"${ids.length ? ` (${ids.join(", ")})` : ""}`);
    }
    return `${i + 1}. ${p.label}: ${names.join(" > ")}`;
  });
  return ["Pointed at in the preview:", ...lines].join("\n");
}
