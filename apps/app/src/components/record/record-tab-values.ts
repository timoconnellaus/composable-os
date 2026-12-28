// Which of a record page's tabs a URL's `tab` opens, for the page and for its loader.

/** A tab value from before named tabs → the id of the section it opened. */
const LEGACY_CORE: Readonly<Record<string, string>> = { tasks: "attention" };

interface TabOf {
  key: string;
  sections: readonly { kind: string; id: string }[];
}

/**
 * The tab `value` names: by its key, or for a value from before named tabs
 * (`x:memberships.personMemberships`) the tab that now holds that section. Else the first.
 */
export function tabHolding<T extends TabOf>(
  tabs: readonly T[],
  value: string | undefined,
): T | undefined {
  if (!value) return tabs[0];
  const named = tabs.find((t) => t.key === value);
  if (named) return named;
  const legacy = /^([xs]):(.+)$/.exec(value);
  const kind = legacy ? (legacy[1] === "x" ? "view" : "screen") : "core";
  const id = legacy?.[2] ?? LEGACY_CORE[value] ?? value;
  return tabs.find((t) => t.sections.some((s) => s.kind === kind && s.id === id)) ?? tabs[0];
}
