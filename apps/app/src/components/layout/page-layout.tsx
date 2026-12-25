// The app's page frame: packages/ui's PageLayout (it moved there in stage 95) with the app's
// router around it: the back link is the router's Link, and the body's scroll position is kept per
// history entry (useScrollMemory).
//
//   <PageLayout title="People" count={<PageCount value={6000} />} actions={…} toolbar={…}>
//     …scrolling content…
//   </PageLayout>
//
// The page's width is its route's: `staticData: { pageWidth: "wide" | "standard" | "narrow" }`
// on the route (docs/screen-standards.md, "Page widths"; ADR 1316), written once, so every state
// of the page and its loading page (PagePending) have the one width and a title never jumps. A
// route under `_app` without one fails `pnpm lint` (scripts/check-page-widths.mjs), and this
// frame refuses to draw.

import type { PageWidth } from "@composable-os/ui/components/page-layout";
import {
  PageBack,
  PageBackMark,
  PageLayout as PageLayoutPart,
  type PageLayoutProps as PartProps,
} from "@composable-os/ui/components/page-layout";
import { Link, type LinkProps, useMatches } from "@tanstack/react-router";
import { useRef } from "react";
import { useScrollMemory } from "#/lib/scroll-memory";

export { SaveBar, useScrollElement } from "@composable-os/ui/components/page-layout";
export type { PageWidth };

/** The width the page's route declares (`staticData.pageWidth`), or undefined when it has none. */
export function useRoutePageWidth(): PageWidth | undefined {
  return useMatches({ select: (matches) => matches.at(-1)?.staticData.pageWidth });
}

export interface PageLayoutProps extends Omit<PartProps, "back" | "bodyRef" | "width"> {
  /**
   * Only for a page whose width its route cannot know: a pack's screen, whose width is the
   * screen's own (its pack's manifest). Every other page's width is its route's `pageWidth`.
   */
  width?: PageWidth;
  /** A back link above the title. */
  back?: {
    to: LinkProps["to"];
    label: string;
    search?: LinkProps["search"];
    params?: LinkProps["params"];
  };
  /** Scroll memory region name (positions are kept per history entry; see useScrollMemory). */
  scrollId?: string;
}

export function PageLayout({ back, scrollId = "page", width, ...props }: PageLayoutProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const routeWidth = useRoutePageWidth();
  const pageWidth = width ?? routeWidth;
  if (!pageWidth) {
    throw new Error(
      "This page's route declares no width: add staticData: { pageWidth } to it (wide, standard or narrow; docs/screen-standards.md, Page widths)",
    );
  }
  // With scroll "none" there is no body element, and nothing is kept.
  useScrollMemory(bodyRef, scrollId);
  return (
    <PageLayoutPart
      {...props}
      width={pageWidth}
      bodyRef={bodyRef}
      back={
        back && (
          <PageBack asChild>
            <Link to={back.to} search={back.search} params={back.params}>
              <PageBackMark />
              {back.label}
            </Link>
          </PageBack>
        )
      }
    />
  );
}

// The live total next to a page title is packages/ui's (it moved there in stage 95).
export { PageCount } from "@composable-os/ui/components/page-header";
