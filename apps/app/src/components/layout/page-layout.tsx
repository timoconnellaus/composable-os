// The app's page frame: packages/ui's PageLayout (it moved there in stage 95) with the app's
// router around it: the back link is the router's Link, and the body's scroll position is kept per
// history entry (useScrollMemory).
//
//   <PageLayout title="People" count={<PageCount value={6000} />} actions={…} toolbar={…}>
//     …scrolling content…
//   </PageLayout>
import {
  PageBack,
  PageBackMark,
  PageLayout as PageLayoutPart,
  type PageLayoutProps as PartProps,
} from "@composable-os/ui/components/page-layout";
import { Link, type LinkProps } from "@tanstack/react-router";
import { useRef } from "react";
import { useScrollMemory } from "#/lib/scroll-memory";

export type { PageWidth } from "@composable-os/ui/components/page-layout";
export { SaveBar, useScrollElement } from "@composable-os/ui/components/page-layout";

export interface PageLayoutProps extends Omit<PartProps, "back" | "bodyRef"> {
  /** A back link above the title. */
  back?: { to: LinkProps["to"]; label: string; search?: LinkProps["search"] };
  /** Scroll memory region name (positions are kept per history entry; see useScrollMemory). */
  scrollId?: string;
}

export function PageLayout({ back, scrollId = "page", ...props }: PageLayoutProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  // With scroll "none" there is no body element, and nothing is kept.
  useScrollMemory(bodyRef, scrollId);
  return (
    <PageLayoutPart
      {...props}
      bodyRef={bodyRef}
      back={
        back && (
          <PageBack asChild>
            <Link to={back.to} search={back.search}>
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
