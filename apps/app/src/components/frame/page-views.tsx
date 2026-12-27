// The views of a page of the one side menu (ADR 2700, point 14): a button for each under the page's
// name, a link to the address that shows it. One there only while there are any is asked for its
// number, and so is one that says how many.
import {
  PageView,
  PageViewCount,
  PageViewGroup,
  PageViews as PageViewsPart,
} from "@composable-os/ui/components/side-shell";
import { named } from "@composable-os/ui/lib/cos-name";
import { useQueries } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { countQueryOptions } from "#/lib/count";
import { useOp } from "#/lib/query";
import { isView, type MySidePage, type MySideTab, type SideLocation, viewsOf } from "#/lib/side";
import { MenuLink } from "./menu-link.tsx";

interface Count {
  /** How many its button says. */
  count: number;
  capped?: boolean;
  /** Whether there are any at all, where the button's number is not the whole of it. */
  any?: boolean;
}

/** Read and refused, or not answered, and nothing to go by: said until an answer comes. */
const failedRead = (read: { data: unknown; errorUpdateCount: number } | undefined) =>
  Boolean(read && !read.data && read.errorUpdateCount > 0);

/** How many each of a page's views has, by its key: only those that need it; null, not readable. */
function useViewCounts(page: MySidePage): ReadonlyMap<string, Count | null> {
  const asked = page.tabs.filter((tab) => tab.view?.count || tab.view?.shown === "any");
  const lists = asked.flatMap((tab) => (tab.view?.reads ? [{ tab, reads: tab.view.reads }] : []));
  const counts = useQueries({
    queries: lists.map(({ reads }) => countQueryOptions(reads.object, reads.filter ?? undefined)),
  });
  const core = (id: string) => asked.find((tab) => tab.parts[0]?.ref === id);
  const duplicatesTab = core("duplicates");
  const proofsTab = core("proofs");
  const duplicates = useOp(
    "duplicate.count",
    {},
    { enabled: Boolean(duplicatesTab), staleTime: 60_000 },
  );
  const proofs = useOp("proof.toCheck", {}, { enabled: Boolean(proofsTab), staleTime: 60_000 });
  const out = new Map<string, Count | null>();
  const put = (tab: MySideTab | undefined, count: Count | undefined, failed = false) => {
    if (tab && (count || failed)) out.set(tab.key, count ?? null);
  };
  for (const [i, { tab }] of lists.entries()) put(tab, counts[i]?.data, failedRead(counts[i]));
  // Duplicates opens on people, so that is the number; there may be organisations alone.
  const pairs = duplicates.data;
  put(
    duplicatesTab,
    pairs && { count: pairs.person, any: pairs.total > 0 },
    failedRead(duplicates),
  );
  put(proofsTab, proofs.data && { count: proofs.data.items.length }, failedRead(proofs));
  return out;
}

export function PageViews({
  page,
  open,
  at,
}: {
  page: MySidePage;
  open: MySideTab;
  at: SideLocation;
}) {
  const counts = useViewCounts(page);
  const row = useRef<HTMLElement>(null);
  const views = viewsOf(page, open, (tab) => {
    const known = counts.get(tab.key);
    return known && known.count + (known.any ? 1 : 0);
  });
  // On a phone the open one is brought into view, as the row of pages does.
  // biome-ignore lint/correctness/useExhaustiveDependencies: when another opens, or one joins them
  useEffect(() => {
    row.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [open.key, views.length]);
  if (!views.length) return null;
  return (
    <PageViewsPart ref={row} aria-label="Show" {...named("part", "page-views")}>
      <PageViewGroup>
        {views.map((tab) => {
          const count = tab.view?.count ? counts.get(tab.key) : undefined;
          return (
            <PageView key={tab.key} asChild>
              <MenuLink
                route={tab.parts[0]?.route ?? "/"}
                current={tab.key === open.key && isView(tab, at)}
                {...named("part", `view-${tab.key}`)}
              >
                {tab.label}
                {count && count.count > 0 && (
                  <PageViewCount>
                    {count.count.toLocaleString()}
                    {count.capped ? "+" : ""}
                  </PageViewCount>
                )}
              </MenuLink>
            </PageView>
          );
        })}
      </PageViewGroup>
    </PageViewsPart>
  );
}
