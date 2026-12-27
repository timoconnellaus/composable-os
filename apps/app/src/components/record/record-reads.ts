// What a record's page reads as it opens (docs/ui-rules.md U54): its tabs, the sections of the tab
// that is open, and the packs' screens in its header. Another tab's packs are read when it opens.
// The page's own route adds the record and its side column.
import type { QueryClient } from "@tanstack/react-query";
import { type PageRead, read, readList } from "#/lib/page-reads";
import { isBuiltScreen, type MyScreen, prepareScreen, readMyScreens } from "../screens/screens.tsx";
import { recordTasksInput, timelineQueryOptions } from "./adapters.ts";
import { tabHolding } from "./record-tab-values.ts";

interface Reader {
  user: { id: string };
  isAdmin: boolean;
  packRole: { name: string } | null;
}

export function recordReads(
  reader: Reader,
  object: string,
  id: string,
  tab: string | undefined,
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
    await Promise.all([
      ...views.headers.map((item) => prepare(screenOf(item))),
      ...(open?.sections ?? []).map((section) =>
        section.kind === "screen"
          ? prepare(screenOf(section))
          : section.kind === "core" && coreSection(client, object, id, section.id),
      ),
    ]);
  };
}

/** Core's own sections that wait for a read; the rest come with the record or wait for their own. */
function coreSection(client: QueryClient, object: string, id: string, section: string) {
  if (section === "timeline") return readList(timelineQueryOptions(object, id))(client);
  if (section === "attention") return read("task.list", recordTasksInput(id))(client);
  return undefined;
}
