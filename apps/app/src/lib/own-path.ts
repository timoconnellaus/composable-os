// A place to go on this site, from a value a link carried (`?redirect=`, a preview's `to`): a path
// of this origin, or `/`. The value is read as a browser reads it, so what a browser would take to
// another site is refused however it is written (`//host`, `/\host`, a tab or a line break before
// the second slash, which a browser drops).

const HERE = "http://own-path.invalid";

/** `target` as a path, query and fragment of this site; `/` for anything else. */
export function ownPath(target: string | null | undefined): string {
  if (!target?.startsWith("/")) return "/";
  try {
    const url = new URL(target, HERE);
    if (url.origin !== HERE) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}
