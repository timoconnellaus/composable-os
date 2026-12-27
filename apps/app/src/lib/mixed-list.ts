// The list of several kinds of thing in one, by date: a page of the side menu whose first view is
// everything it holds (ADR 2700). Each kind is its own list on the host, read a page at a time, and
// the lines are put in order here. Pure, so the order is tested without a browser.

export interface MixedLine {
  /** The date it stands in the list by, as the host writes one. */
  at: string;
}

/** One read: the next lines of each kind that had more, and where each goes on from. */
export interface MixedPage<Line extends MixedLine> {
  /** By kind, in the list's order. */
  lines: Record<string, readonly Line[]>;
  /** By kind: where its next lines start. A kind with none is read to its end. */
  next: Record<string, string>;
}

/**
 * The lines there is no doubt about, newest first (or `oldest` first). A kind with more to read may
 * have a line just after the last one read of it, so nothing past that is shown until more is read.
 */
export function mixedLines<Line extends MixedLine>(
  pages: readonly MixedPage<Line>[],
  oldest = false,
): Line[] {
  /** Below nought where `a` comes before `b`. */
  const order = (a: string, b: string) => (a === b ? 0 : a < b === oldest ? -1 : 1);
  const ends = Object.keys(pages.at(-1)?.next ?? {}).flatMap((kind) => {
    const last = pages.flatMap((page) => page.lines[kind] ?? []).at(-1);
    return last ? [last.at] : [];
  });
  return pages
    .flatMap((page) => Object.values(page.lines).flat())
    .filter((line) => ends.every((end) => order(line.at, end) <= 0))
    .sort((a, b) => order(a.at, b.at));
}
