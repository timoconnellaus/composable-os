// The list of several kinds of thing in one, newest first: a page of the side menu whose first view
// is everything it holds (ADR 2700). Each kind is its own list on the host, read a page at a time,
// and the lines are put in order here. Pure, so the order is tested without a browser.

export interface MixedLine {
  createdAt: string;
}

/** One read: the next lines of each kind that had more, and where each goes on from. */
export interface MixedPage<Line extends MixedLine> {
  /** By kind, newest first. */
  lines: Record<string, readonly Line[]>;
  /** By kind: where its next lines start. A kind with none is read to its end. */
  next: Record<string, string>;
}

/**
 * The lines there is no doubt about, newest first. A kind with more to read may have a line older
 * than the last one read of it, so nothing older than that is shown until more is read.
 */
export function mixedLines<Line extends MixedLine>(pages: readonly MixedPage<Line>[]): Line[] {
  const more = Object.keys(pages.at(-1)?.next ?? {});
  const until = more
    .map((kind) => pages.flatMap((page) => page.lines[kind] ?? []).at(-1)?.createdAt ?? "")
    .reduce((latest, at) => (at > latest ? at : latest), "");
  return pages
    .flatMap((page) => Object.values(page.lines).flat())
    .filter((line) => line.createdAt >= until)
    .sort((a, b) => (a.createdAt === b.createdAt ? 0 : a.createdAt < b.createdAt ? 1 : -1));
}
