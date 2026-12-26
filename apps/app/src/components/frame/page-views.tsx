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
import { type MySidePage, type MySideTab, viewsOf } from "#/lib/side";
import { MenuLink } from "./menu-link.tsx";

interface Count {
  count: number;
  capped?: boolean;
}

/** How many each of a page's views has, by its key: only those that need it. */
function useViewCounts(page: MySidePage): ReadonlyMap<string, Count> {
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
  const out = new Map<string, Count>();
  for (const [i, { tab }] of lists.entries()) {
    const data = counts[i]?.data;
    if (data) out.set(tab.key, data);
  }
  if (duplicatesTab && duplicates.data)
    out.set(duplicatesTab.key, { count: duplicates.data.total });
  if (proofsTab && proofs.data) out.set(proofsTab.key, { count: proofs.data.items.length });
  return out;
}

export function PageViews({ page, open }: { page: MySidePage; open: MySideTab }) {
  const counts = useViewCounts(page);
  const row = useRef<HTMLElement>(null);
  // On a phone the open one is scrolled to, as the row of pages does.
  // biome-ignore lint/correctness/useExhaustiveDependencies: when another opens
  useEffect(() => {
    const at = row.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (row.current && at) row.current.scrollLeft = at.offsetLeft - 16;
  }, [open.key]);
  const views = viewsOf(page, open, (tab) => counts.get(tab.key)?.count);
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
                current={tab.key === open.key}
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
