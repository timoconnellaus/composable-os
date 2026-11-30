// The stored value of a select option an admin names (ADR 0246): Settings → Extensions and a
// picker's "Add" (UI rule U4) make it the same way, so one label always gets one value.

/** The value of an option labelled `label`: lower case, runs of other characters as "_". */
export function optionValue(label: string): string {
  const slug = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (slug) return slug;
  // A label with no latin letters or digits (日本) gets its code points.
  const points = Array.from(label.trim(), (c) => c.codePointAt(0)).join("_");
  return points ? `option_${points}` : "";
}

/** A typed label tidied: trimmed, inner whitespace as single spaces. */
export function optionLabel(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}
