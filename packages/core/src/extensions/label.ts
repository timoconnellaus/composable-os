// What people read for an extension (COS-62): its manifest label, never its id. `label` is
// optional in the manifest, so one without it is "Unnamed extension", as a stage with no name is
// "Unnamed stage".

/** Shown for an extension whose manifest has no label. */
export const UNNAMED_EXTENSION = "Unnamed extension";

/** An extension's label as people read it: the manifest's, or "Unnamed extension". */
export function extensionLabel(label: string | null | undefined): string {
  return label?.trim() || UNNAMED_EXTENSION;
}
