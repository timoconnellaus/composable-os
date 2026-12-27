// A person's name is asked for in two boxes, First name and Last name, on every screen. Where the
// host keeps one name (an account's shown name, the name typed on an agreement, a parcel's), the
// two are joined here, so every screen joins them the same way.

/** Both boxes as one name: each trimmed, one space between, and only the boxes that were filled. */
export function joinName(firstName: string, lastName: string): string {
  return [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
}

/**
 * The two boxes for someone kept with one name, for them to check: every word of that name is in
 * one of them. The first and last names already known say where it divides (whatever their
 * capitals), and a middle name stays with the first; where neither fits, the first word, then the
 * rest. An email address standing in for a name is no name, so both boxes open empty.
 */
export function splitName(
  whole: string,
  known: { firstName?: string | null | undefined; lastName?: string | null | undefined } = {},
): { firstName: string; lastName: string } {
  const name = whole.trim();
  const first = known.firstName?.trim() ?? "";
  const last = known.lastName?.trim() ?? "";
  if (!name || /^\S+@\S+$/.test(name)) return { firstName: first, lastName: last };
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  if (last && same(name, last)) return { firstName: "", lastName: name };
  if (last && same(name.slice(-last.length - 1), ` ${last}`)) {
    return { firstName: name.slice(0, -last.length).trim(), lastName: name.slice(-last.length) };
  }
  if (first && same(`${name} `.slice(0, first.length + 1), `${first} `)) {
    return { firstName: name.slice(0, first.length), lastName: name.slice(first.length).trim() };
  }
  const space = name.search(/\s/);
  return space < 0
    ? { firstName: name, lastName: "" }
    : { firstName: name.slice(0, space), lastName: name.slice(space).trim() };
}

/** The one or two letters in the circle beside a name. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = [words[0], words.length > 1 ? words.at(-1) : undefined].map(
    (word) => [...(word ?? "")][0] ?? "",
  );
  return letters.join("").toLocaleUpperCase();
}
