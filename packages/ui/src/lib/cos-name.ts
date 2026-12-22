// Element names (ADR 1331, stage 105): every element that means something carries
// `data-cos="kind:key"`, written from the metadata it draws (an object, a field, an operation, a
// menu place, a pack's block), so a review comment and an end-to-end spec say what it is about.
// The shared parts pass `data-cos` through to their root element untouched; the metadata screens
// write theirs with `named`. A name is written by hand (`part:`) only where no metadata gives one.
//
// The shared part and its variant are not names: they are read from `data-slot` and
// `data-variant`, which the parts already write.

/** What a named element is. */
export const COS_KINDS = [
  "screen",
  "form",
  "dialog",
  "list",
  "record",
  "field",
  "action",
  "row",
  "block",
  "part",
] as const;
export type CosKind = (typeof COS_KINDS)[number];

/** A name: `kind:key` (`field:bookings.series.staffMember`). */
export type CosName = `${CosKind}:${string}`;

/** The attribute a named element carries. */
export const COS_ATTRIBUTE = "data-cos";

/** How a chain of names is written out, screen first. */
export const CHAIN_SEPARATOR = " › ";

/** The name of the `kind` element for `key`; the key is the metadata's own (`bookings.series`). */
export function cosName(kind: CosKind, key: string): CosName {
  if (!key) throw new Error(`An element name needs a key (${kind}:)`);
  return `${kind}:${key}`;
}

/** Spread on an element to name it: `<div {...named("list", object)}>`. */
export function named(kind: CosKind, key: string): { "data-cos": CosName } {
  return { [COS_ATTRIBUTE]: cosName(kind, key) } as { "data-cos": CosName };
}

/** A name's kind and key, or null when it is not one. */
export function parseCosName(name: string): { kind: CosKind; key: string } | null {
  const at = name.indexOf(":");
  if (at < 1 || at === name.length - 1) return null;
  const kind = name.slice(0, at);
  if (!(COS_KINDS as readonly string[]).includes(kind)) return null;
  return { kind: kind as CosKind, key: name.slice(at + 1) };
}

/** As much of a DOM element as `nameChain` reads (so it can be tested without a DOM). */
export interface NamedNode {
  getAttribute(name: string): string | null;
  readonly parentElement: NamedNode | null;
}

/**
 * The names of an element and of the named elements around it, the screen first and the element's
 * own (when it has one) last: `["screen:classes/weeklyClasses", "dialog:bookings.series.new",
 * "field:bookings.series.staffMember"]`. Values that are not names are skipped.
 *
 * A dialog, a sheet or a menu is drawn in a portal, outside the page, so its ancestors hold no
 * screen: give the page's `screen` (`screenName(document)`) and it leads a chain that has none.
 */
export function nameChain(element: NamedNode | null, screen?: CosName | null): CosName[] {
  const chain: CosName[] = [];
  for (let node = element; node; node = node.parentElement) {
    const value = node.getAttribute(COS_ATTRIBUTE);
    if (value && parseCosName(value)) chain.push(value as CosName);
  }
  chain.reverse();
  if (screen && !chain[0]?.startsWith("screen:")) chain.unshift(screen);
  return chain;
}

/** The name of the screen on the page (the slice shell writes it on the page's region), if any. */
export function screenName(root: {
  querySelector(selector: string): NamedNode | null;
}): CosName | null {
  const value = root.querySelector(`[${COS_ATTRIBUTE}^="screen:"]`)?.getAttribute(COS_ATTRIBUTE);
  return value && parseCosName(value) ? (value as CosName) : null;
}

/** A chain written out: `screen:… › dialog:… › field:…`. */
export function formatChain(chain: readonly string[]): string {
  return chain.join(CHAIN_SEPARATOR);
}
