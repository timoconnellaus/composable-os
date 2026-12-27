// What a record's page reads as it opens (docs/ui-rules.md U54): its tabs, the sections of the tab
// that is open, the packs' screens in its header and their panels beside it. Another tab's packs are
// read when it opens. The page's own route adds the record, its side column, and what the sections
// only it has read (`sections`, by the id its page gives them).
//
// "Similar records" is not fetched ahead: it searches the whole index, and is the last card of the
// side column, so it moves nothing when it comes.
import { createElement } from "react";
import { type PageRead, read, readDrawn, readList } from "#/lib/page-reads";
import type { RecordSummaryCard } from "../ai/summary.tsx";
import { isBuiltScreen, type MyScreen, prepareScreen, readMyScreens } from "../screens/screens.tsx";
import { recordTasksInput, timelineQueryOptions } from "./adapters.ts";
import { tabHolding } from "./record-tab-values.ts";
import { type RecordView, RecordViewBody } from "./record-views.tsx";

interface Reader {
  user: { id: string };
  isAdmin: boolean;
  /** Whether this host has AI: without it a page has no summary. */
  ai: boolean;
  packRole: { name: string } | null;
}

export function recordReads(
  reader: Reader,
  object: string,
  id: string,
  tab: string | undefined,
  sections: Readonly<Record<string, PageRead>> = {},
): PageRead {
  return async (client) => {
    const [views, mine] = await Promise.all([
      read("view.recordViews", { object }, { staleTime: 60_000 })(client),
      readMyScreens(client, reader.user.id),
    ]);
    const screenOf = ({ pack, key }: { pack: string; key: string }) =>
      mine.screens.find((s) => s.pack === pack && s.key === key && isBuiltScreen(pack, key));
    const prepare = (screen: MyScreen | undefined) =>
      screen &&
      prepareScreen(client, screen, { reader, words: mine.words, recordId: id, ahead: false });
    // As the page draws them: a tab with nothing this person may open is no tab.
    const tabs = views.pageTabs.filter((t) =>
      t.sections.some((s) => s.kind !== "screen" || screenOf(s)),
    );
    const open = tabHolding(tabs, tab);
    const table = (view: RecordView, compact?: boolean) =>
      readDrawn(() =>
        createElement(RecordViewBody, { view, recordId: id, ...(compact ? { compact } : {}) }),
      )(client);
    await Promise.all([
      read("approval.pendingForRecord", { object, ids: [id] })(client),
      read(
        "automation.list",
        { manualFor: object },
        { staleTime: 60_000 },
      )(client).catch(() => undefined),
      ...views.headers.map((item) => prepare(screenOf(item))),
      ...views.panels.filter((view) => view.spec && !view.tab).map((view) => table(view, true)),
      ...(open?.sections ?? []).map((section) => {
        if (section.kind === "screen") return prepare(screenOf(section));
        if (section.kind === "view") return table(section.view);
        return Promise.all([
          coreSection(reader, object, id, section.id)?.(client),
          sections[section.id]?.(client),
        ]);
      }),
    ]);
  };
}

/** Whose pages the host gives a summary section. */
type Summarised = Parameters<typeof RecordSummaryCard>[0]["object"];

/** What core's own sections read; the rest come with the record or wait for their own. */
function coreSection(
  reader: Reader,
  object: string,
  id: string,
  section: string,
): PageRead | undefined {
  if (section === "timeline") return readList(timelineQueryOptions(object, id));
  if (section === "attention") return read("task.list", recordTasksInput(id));
  if (section === "summary" && reader.ai)
    return read(
      "summary.get",
      { subject: { kind: "record", object: object as Summarised, id } },
      { staleTime: 30_000 },
    );
  return undefined;
}
