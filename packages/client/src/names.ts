// A person's name is asked for in two boxes, First name and Last name, on every screen. Where the
// host keeps one name (an account's shown name, the name typed on an agreement, a parcel's), the
// two are joined here, so every screen joins them the same way.

/** Both boxes as one name: each trimmed, one space between, and only the boxes that were filled. */
export function joinName(firstName: string, lastName: string): string {
  return [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
}

/**
 * The two boxes for someone kept with one name, for them to check: the first word, then the rest.
 * When one of the two is already known, the other is what is left of the whole name.
 */
export function splitName(
  whole: string,
  known: { firstName?: string | null | undefined; lastName?: string | null | undefined } = {},
): { firstName: string; lastName: string } {
  const name = whole.trim();
  const first = known.firstName?.trim() ?? "";
  const last = known.lastName?.trim() ?? "";
  if (first && last) return { firstName: first, lastName: last };
  if (first) {
    return {
      firstName: first,
      lastName: name.startsWith(`${first} `) ? name.slice(first.length).trim() : "",
    };
  }
  if (last) {
    return {
      firstName: name.endsWith(` ${last}`) ? name.slice(0, -last.length).trim() : "",
      lastName: last,
    };
  }
  const space = name.search(/\s/);
  return space < 0
    ? { firstName: name, lastName: "" }
    : { firstName: name.slice(0, space), lastName: name.slice(space).trim() };
}
